<script setup lang="ts">
import { computed, ref } from 'vue'
import ContextMenu from 'primevue/contextmenu'
import type { MenuItem } from 'primevue/menuitem'
import { useTorrentActions } from '@/composables/useTorrentActions'
import type { Priority, Torrent, TorrentId } from '@/lib/types'
import { useListViewStore } from '@/stores/listView'

// `torrents` is the list the table shows; every action takes the selected ones of it.
const props = defineProps<{ torrents: Torrent[] }>()
const emit = defineEmits<{
    remove: []
    labels: []
    location: []
    details: [id: TorrentId]
}>()

const listView = useListViewStore()
const actions = useTorrentActions()
const menu = ref<InstanceType<typeof ContextMenu> | null>(null)

const selected = computed(() => {
    const ids = new Set(listView.selectedIds(props.torrents))
    return props.torrents.filter((t) => ids.has(t.id))
})
const ids = () => selected.value.map((t) => t.id)

// A level is checked only when every selected torrent has it; none set counts as Normal.
const sharedPriority = computed<Priority | null>(() => {
    const levels = new Set(selected.value.map((t) => t.bandwidth_priority ?? 0))
    return levels.size === 1 ? [...levels][0] : null
})

const priorities: [string, Priority][] = [
    ['High', 1],
    ['Normal', 0],
    ['Low', -1]
]
const moves = [
    ['Top', 'top'],
    ['Up', 'up'],
    ['Down', 'down'],
    ['Bottom', 'bottom']
] as const

const model = computed<MenuItem[]>(() => [
    { label: 'Start', command: () => actions.start.mutate(ids()) },
    { label: 'Start now', command: () => actions.startNow.mutate(ids()) },
    { label: 'Stop', command: () => actions.stop.mutate(ids()) },
    { label: 'Remove…', command: () => emit('remove') },
    { label: 'Verify local data', command: () => actions.verify.mutate(ids()) },
    { label: 'Reannounce', command: () => actions.reannounce.mutate(ids()) },
    { label: 'Copy magnet link', command: () => actions.copyMagnet.mutate(ids()) },
    { label: 'Set labels…', command: () => emit('labels') },
    { label: 'Set location…', command: () => emit('location') },
    {
        label: 'Priority',
        items: priorities.map(([label, priority]) => ({
            label,
            icon: sharedPriority.value === priority ? 'pi pi-check' : 'pi pi-fw',
            command: () => actions.setPriority.mutate({ ids: ids(), priority })
        }))
    },
    {
        label: 'Queue',
        items: moves.map(([label, direction]) => ({
            label,
            command: () => actions.queueMove.mutate({ ids: ids(), direction })
        }))
    },
    {
        label: 'Details',
        visible: selected.value.length === 1,
        command: () => emit('details', selected.value[0].id)
    }
])

// A touch event has no page position; the menu opens where the finger is.
function show(event: MouseEvent | TouchEvent) {
    if ('pageX' in event) {
        menu.value?.show(event)
        return
    }
    const touch = event.changedTouches[0] ?? event.touches[0]
    menu.value?.show({
        pageX: touch?.pageX ?? 0,
        pageY: touch?.pageY ?? 0,
        stopPropagation: () => event.stopPropagation(),
        preventDefault: () => event.preventDefault()
    } as unknown as Event)
}

defineExpose({ show })
</script>

<template>
    <ContextMenu ref="menu" :model="model" />
</template>
