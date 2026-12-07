<script setup lang="ts">
import { computed, watch } from 'vue'
import DataTable, {
    type DataTableColumnReorderEvent,
    type DataTableColumnResizeEndEvent,
    type DataTableRowClickEvent,
    type DataTableRowContextMenuEvent,
    type DataTableSortEvent
} from 'primevue/datatable'
import Column from 'primevue/column'
import TorrentCell from './TorrentCell.vue'
import TorrentStackedCell from './TorrentStackedCell.vue'
import { useBreakpoints } from '@/composables/useBreakpoints'
import { useLongPress } from '@/composables/useLongPress'
import { COLUMNS, type ColumnId } from '@/lib/columns'
import type { ColumnPref } from '@/lib/config'
import { sortTorrents } from '@/lib/filters'
import type { Torrent, TorrentId } from '@/lib/types'
import { useListViewStore } from '@/stores/listView'
import { usePrefsStore } from '@/stores/prefs'

const props = defineProps<{ torrents: Torrent[] }>()
const emit = defineEmits<{
    open: [id: TorrentId]
    context: [event: MouseEvent | TouchEvent]
}>()

const prefsStore = usePrefsStore()
const prefs = computed(() => prefsStore.prefs)
const listView = useListViewStore()
const { isMobile } = useBreakpoints()

const DEFS = new Map(COLUMNS.map((c) => [c.id, c]))

const columns = computed(() =>
    prefs.value.columns
        .filter((c) => c.enabled && DEFS.has(c.id))
        .map((c) => ({ ...DEFS.get(c.id)!, width: c.width }))
)

const tableStyle = computed(() => ({
    tableLayout: 'fixed',
    width: isMobile.value ? '100%' : `${columns.value.reduce((sum, c) => sum + c.width, 0)}px`,
    minWidth: '100%'
}))

// After a drag the DataTable keeps a column order of its own, which would outrank a later change
// of the prefs order: a new order (or layout) mounts a new table.
const tableKey = computed(() =>
    isMobile.value ? 'stacked' : columns.value.map((c) => c.id).join(',')
)

// Sorted here, and `lazy` keeps the DataTable from sorting again with rules of its own.
const rows = computed(() =>
    sortTorrents(props.torrents, prefs.value.sortColumn, prefs.value.sortDirection)
)
const sortOrder = computed(() => (prefs.value.sortDirection === 'asc' ? 1 : -1))

function onSort(e: DataTableSortEvent) {
    const column = e.sortField as ColumnId
    if (column === prefs.value.sortColumn) {
        prefsStore.set('sortDirection', prefs.value.sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
        // Ascending first, as the DataTable's own indicator turns to (defaultSortOrder).
        prefsStore.set('sortColumn', column)
        prefsStore.set('sortDirection', 'asc')
    }
}

// The store holds ids; the DataTable matches row objects by dataKey, so a row a poll replaced
// with a new object stays selected.
const selectedRows = computed(() => rows.value.filter((t) => listView.selection.has(t.id)))

function onSelection(value: Torrent[] | Torrent | null | undefined) {
    const list = Array.isArray(value) ? value : value ? [value] : []
    listView.select(list.map((t) => t.id))
}

watch(
    () => props.torrents,
    (list) => listView.pruneSelection(list.map((t) => t.id)),
    { immediate: true }
)

function onReorder(e: DataTableColumnReorderEvent) {
    const order = columns.value.map((c) => c.id)
    const [moved] = order.splice(e.dragIndex, 1)
    order.splice(e.dropIndex, 0, moved)
    // The enabled columns take their new order; a hidden column keeps its slot.
    const byId = new Map(prefs.value.columns.map((c) => [c.id, c]))
    let next = 0
    prefsStore.set(
        'columns',
        prefs.value.columns.map((c): ColumnPref => (c.enabled ? byId.get(order[next++])! : c))
    )
}

// By now the DataTable has drawn the column at its new width.
function onResizeEnd(e: DataTableColumnResizeEndEvent) {
    const id = e.element.dataset.column
    const width = Math.round(e.element.offsetWidth)
    if (!id || width <= 0) return
    prefsStore.set(
        'columns',
        prefs.value.columns.map((c) => (c.id === id ? { ...c, width } : c))
    )
}

function onRowClick(e: DataTableRowClickEvent) {
    const event = e.originalEvent
    // The DataTable reports Enter on a focused row as a click of it.
    const enter = event instanceof KeyboardEvent && event.key === 'Enter'
    if (isMobile.value || enter) emit('open', (e.data as Torrent).id)
}

// The menu acts on the selection: a row outside it becomes the selection first.
function openContext(id: TorrentId, event: MouseEvent | TouchEvent) {
    if (!listView.selection.has(id)) listView.select([id])
    emit('context', event)
}

function onRowContext(e: DataTableRowContextMenuEvent) {
    openContext((e.data as Torrent).id, e.originalEvent as MouseEvent)
}

// data-p-index is the row's index in `rows`, virtual scrolling or not.
const press = useLongPress((event) => {
    const row = (event.target as Element | null)?.closest<HTMLElement>('tr[data-p-index]')
    const torrent = row ? rows.value[Number(row.dataset.pIndex)] : undefined
    if (torrent) openContext(torrent.id, event)
})

// The DataTable's own Ctrl+A takes only the rows the virtual scroller has drawn.
function onKeydown(e: KeyboardEvent) {
    if (isMobile.value || e.code !== 'KeyA' || !(e.ctrlKey || e.metaKey)) return
    if (!(e.target as Element).closest('tr[data-p-index]')) return
    listView.select(rows.value.map((t) => t.id))
}
</script>

<template>
    <div
        class="torrent-table"
        :class="{ 'wrap-header': prefs.wrapHeader, stacked: isMobile }"
        @keydown="onKeydown"
        @touchstart.passive="press.onTouchstart"
        @touchmove.passive="press.onTouchmove"
        @touchend="press.onTouchend"
        @touchcancel="press.onTouchend"
        @click.capture="press.onClickCapture"
        @contextmenu.capture="press.onContextmenuCapture"
    >
        <DataTable
            :key="tableKey"
            :value="rows"
            data-key="id"
            :selection="selectedRows"
            :selection-mode="isMobile ? undefined : 'multiple'"
            meta-key-selection
            scrollable
            scroll-height="flex"
            :virtual-scroller-options="{ itemSize: isMobile ? 64 : 44 }"
            lazy
            :sort-field="prefs.sortColumn"
            :sort-order="sortOrder"
            :removable-sort="false"
            :resizable-columns="!isMobile"
            column-resize-mode="expand"
            :reorderable-columns="!isMobile"
            :show-headers="!isMobile"
            :table-style="tableStyle"
            @update:selection="onSelection"
            @sort="onSort"
            @column-reorder="onReorder"
            @column-resize-end="onResizeEnd"
            @row-click="onRowClick"
            @row-dblclick="emit('open', $event.data.id)"
            @row-contextmenu="onRowContext"
        >
            <Column v-if="isMobile" column-key="stacked">
                <template #body="{ data }">
                    <TorrentStackedCell :torrent="data" />
                </template>
            </Column>
            <template v-else>
                <Column
                    v-for="col in columns"
                    :key="col.id"
                    :column-key="col.id"
                    :sort-field="col.id"
                    sortable
                    :header="col.label"
                    :style="{ width: `${col.width}px` }"
                    :class="{ 'align-right': col.align === 'right' }"
                    :pt="{ headerCell: { 'data-column': col.id } }"
                >
                    <template #body="{ data }">
                        <TorrentCell :torrent="data" :column="col.id" />
                    </template>
                </Column>
            </template>
        </DataTable>
    </div>
</template>

<style lang="scss">
@use '@/assets/torrent-table';
</style>
