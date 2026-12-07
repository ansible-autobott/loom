<script setup lang="ts">
import { computed, ref, shallowRef, watch, type ShallowRef } from 'vue'
import Checkbox from 'primevue/checkbox'
import Column from 'primevue/column'
import Select from 'primevue/select'
import TreeTable from 'primevue/treetable'
import type { TreeNode } from 'primevue/treenode'
import { useBreakpoints } from '@/composables/useBreakpoints'
import { useTorrentActions } from '@/composables/useTorrentActions'
import { buildFileTree, priorityArgs, wantedArgs, type FileNode } from '@/lib/fileTree'
import { formatBytes, formatPercent } from '@/lib/format'
import type { Priority, Torrent, TorrentSetArgs } from '@/lib/types'

const props = defineProps<{ torrent: Torrent }>()

const { setTorrent } = useTorrentActions()
const { isMobile } = useBreakpoints()

const PRIORITIES = [
    { label: 'High', value: 1 },
    { label: 'Normal', value: 0 },
    { label: 'Low', value: -1 }
]

// Rebuilt only when the polled files change, not per row.
const tree = computed(() => {
    const { files, file_stats: stats } = props.torrent
    return files?.length && stats?.length ? buildFileTree(files, stats) : []
})

// Requested values the daemon has not confirmed yet, by node key. A folder edit sets an entry on
// the folder and every descendant so the whole subtree shows the change at once. `token` tells
// overlapping writes to the same node apart, so a settled write never clears a newer request.
interface Pending<T> {
    value: T
    token: number
}
type PendingMap<T> = Record<string, Pending<T>>
const pendingWanted = shallowRef<PendingMap<boolean>>({})
const pendingPriority = shallowRef<PendingMap<Priority>>({})
let nextToken = 0

interface Row {
    node: FileNode
    wanted: FileNode['wanted']
    priority: FileNode['priority']
}
// The extra row at the end of a folder whose children are only partly shown.
interface MoreRow {
    folderKey: string
    hidden: number
}

// Each folder shows its first PAGE children; "Show more" raises its limit by PAGE. Every row mounts
// a Checkbox and a Select, so a folder with thousands of files must not render them all.
const PAGE = 200
const limits = ref<Record<string, number>>({})
const limitOf = (key: string) => limits.value[key] ?? PAGE
const showMore = (folderKey: string) => {
    limits.value = { ...limits.value, [folderKey]: limitOf(folderKey) + PAGE }
}

// Converted rows by key, kept between rebuilds: a row is recreated only when what it displays
// changed, so a poll that moves a few progress values does not diff every visible row.
let rowCache = new Map<string, TreeNode>()

const sameChildren = (a: TreeNode[] | undefined, b: TreeNode[] | undefined) =>
    a === b || (!!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]))

const rows = computed<TreeNode[]>(() => {
    const w = pendingWanted.value
    const p = pendingPriority.value
    const lim = limits.value
    const next = new Map<string, TreeNode>()
    const reuse = (key: string, data: object, children: TreeNode[] | undefined, same: boolean) => {
        const old = rowCache.get(key)
        const row =
            old && same && sameChildren(old.children, children) ? old : { key, data, children }
        next.set(key, row)
        return row
    }
    const convert = (node: FileNode): TreeNode => {
        const pw = w[node.key]
        const wanted = pw ? (pw.value ? 'all' : 'none') : node.wanted
        const priority = p[node.key]?.value ?? node.priority
        let children: TreeNode[] | undefined
        if (node.children) {
            const limit = lim[node.key] ?? PAGE
            children = node.children.slice(0, limit).map(convert)
            const hidden = node.children.length - limit
            if (hidden > 0) {
                const key = `${node.key}\u0000more`
                const old = rowCache.get(key)
                const same = !!old && (old.data as MoreRow).hidden === hidden
                children.push(
                    reuse(key, { folderKey: node.key, hidden } as MoreRow, undefined, same)
                )
            }
        }
        const old = rowCache.get(node.key)?.data as Row | undefined
        const same =
            !!old &&
            old.wanted === wanted &&
            old.priority === priority &&
            old.node.name === node.name &&
            old.node.size === node.size &&
            old.node.done === node.done &&
            old.node.indices.length === node.indices.length
        return reuse(node.key, { node, wanted, priority } as Row, children, same)
    }
    const result = tree.value.map(convert)
    rowCache = next
    return result
})

// The single top folder starts open; after that the user owns the state, polling never touches it.
const expandedKeys = ref<Record<string, boolean>>({})
let expandedInitialised = false
watch(
    tree,
    (nodes) => {
        if (expandedInitialised || !nodes.length) return
        expandedInitialised = true
        if (nodes.length === 1 && nodes[0].children) expandedKeys.value = { [nodes[0].key]: true }
    },
    { immediate: true }
)

function flatten(nodes: FileNode[], out: Map<string, FileNode> = new Map()) {
    for (const node of nodes) {
        out.set(node.key, node)
        if (node.children) flatten(node.children, out)
    }
    return out
}

// Drop pending entries the server data now agrees with.
watch(tree, (nodes) => {
    if (!Object.keys(pendingWanted.value).length && !Object.keys(pendingPriority.value).length) {
        return
    }
    const byKey = flatten(nodes)
    const prune = <T,>(map: PendingMap<T>, matches: (n: FileNode, v: T) => boolean) => {
        const kept: PendingMap<T> = {}
        for (const [key, entry] of Object.entries(map)) {
            const node = byKey.get(key)
            if (node && !matches(node, entry.value)) kept[key] = entry
        }
        return Object.keys(kept).length === Object.keys(map).length ? map : kept
    }
    pendingWanted.value = prune(pendingWanted.value, (n, v) => n.wanted === (v ? 'all' : 'none'))
    pendingPriority.value = prune(pendingPriority.value, (n, v) => n.priority === v)
})

function subtreeKeys(node: FileNode): string[] {
    const keys: string[] = []
    const walk = (n: FileNode) => {
        keys.push(n.key)
        n.children?.forEach(walk)
    }
    walk(node)
    return keys
}

function write<T>(node: FileNode, args: TorrentSetArgs, map: ShallowRef<PendingMap<T>>, value: T) {
    const token = ++nextToken
    const keys = subtreeKeys(node)
    const next = { ...map.value }
    for (const key of keys) next[key] = { value, token }
    map.value = next
    setTorrent
        .mutateAsync({ ids: [props.torrent.id], args })
        // The hook already toasts the error; this only keeps the rejection from being unhandled.
        .catch(() => {})
        .finally(() => {
            const left = { ...map.value }
            for (const key of keys) if (left[key]?.token === token) delete left[key]
            map.value = left
        })
}

function toggleWanted(row: Row) {
    // 'some' and 'none' become wanted, only a fully wanted node turns unwanted.
    const wanted = row.wanted !== 'all'
    write(row.node, wantedArgs(row.node, wanted), pendingWanted, wanted)
}

function setPriority(row: Row, p: Priority | null) {
    if (p === null || p === row.priority) return
    write(row.node, priorityArgs(row.node, p), pendingPriority, p)
}

const rowOf = (node: TreeNode) => node.data as Row
const moreOf = (node: TreeNode) => ('hidden' in node.data ? (node.data as MoreRow) : null)
const progress = (n: FileNode) => formatPercent(n.size > 0 ? n.done / n.size : 0)
</script>

<template>
    <p v-if="!tree.length" class="empty">No files.</p>
    <TreeTable v-else v-model:expanded-keys="expandedKeys" :value="rows" size="small" class="files">
        <Column field="name" header="Name" expander>
            <template #body="{ node }">
                <button
                    v-if="moreOf(node)"
                    type="button"
                    class="more"
                    @click="showMore(moreOf(node)!.folderKey)"
                >
                    Show {{ moreOf(node)!.hidden }} more
                </button>
                <span v-else class="name">{{ rowOf(node).node.name }}</span>
            </template>
        </Column>
        <Column v-if="!isMobile" header="Size" class="num">
            <template #body="{ node }">
                <template v-if="!moreOf(node)">{{ formatBytes(rowOf(node).node.size) }}</template>
            </template>
        </Column>
        <Column header="Done" class="num">
            <template #body="{ node }">
                <template v-if="!moreOf(node)">{{ progress(rowOf(node).node) }}</template>
            </template>
        </Column>
        <Column header="Get">
            <template #body="{ node }">
                <Checkbox
                    v-if="!moreOf(node)"
                    binary
                    :data-testid="`wanted-${node.key}`"
                    :aria-label="`Download ${rowOf(node).node.name}`"
                    :model-value="rowOf(node).wanted === 'all'"
                    :indeterminate="rowOf(node).wanted === 'some'"
                    @update:model-value="toggleWanted(rowOf(node))"
                />
            </template>
        </Column>
        <Column header="Priority">
            <template #body="{ node }">
                <Select
                    v-if="!moreOf(node)"
                    size="small"
                    placeholder="Mixed"
                    :data-testid="`priority-${node.key}`"
                    :aria-label="`Priority of ${rowOf(node).node.name}`"
                    :options="PRIORITIES"
                    option-label="label"
                    option-value="value"
                    :model-value="rowOf(node).priority === 'mixed' ? null : rowOf(node).priority"
                    @update:model-value="setPriority(rowOf(node), $event)"
                />
            </template>
        </Column>
    </TreeTable>
</template>

<style scoped lang="scss">
.empty {
    padding: 1rem 0;
    text-align: center;
    color: var(--app-text-dim);
    font-size: 0.85rem;
}

.files {
    font-size: 0.85rem;
}

.name {
    overflow-wrap: anywhere;
}

.more {
    border: 0;
    background: none;
    padding: 0;
    color: var(--app-text-dim);
    font: inherit;
    cursor: pointer;
}

.num {
    white-space: nowrap;
}
</style>
