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

const rows = computed<TreeNode[]>(() => {
    const w = pendingWanted.value
    const p = pendingPriority.value
    const convert = (node: FileNode): TreeNode => {
        const pw = w[node.key]
        const data: Row = {
            node,
            wanted: pw ? (pw.value ? 'all' : 'none') : node.wanted,
            priority: p[node.key]?.value ?? node.priority
        }
        return { key: node.key, data, children: node.children?.map(convert) }
    }
    return tree.value.map(convert)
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
const progress = (n: FileNode) => formatPercent(n.size > 0 ? n.done / n.size : 0)
</script>

<template>
    <p v-if="!tree.length" class="empty">No files.</p>
    <TreeTable v-else v-model:expanded-keys="expandedKeys" :value="rows" size="small" class="files">
        <Column field="name" header="Name" expander>
            <template #body="{ node }">
                <span class="name">{{ rowOf(node).node.name }}</span>
            </template>
        </Column>
        <Column v-if="!isMobile" header="Size" class="num">
            <template #body="{ node }">{{ formatBytes(rowOf(node).node.size) }}</template>
        </Column>
        <Column header="Done" class="num">
            <template #body="{ node }">{{ progress(rowOf(node).node) }}</template>
        </Column>
        <Column header="Get">
            <template #body="{ node }">
                <Checkbox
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

.num {
    white-space: nowrap;
}
</style>
