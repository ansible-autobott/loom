<script setup lang="ts">
import { computed, nextTick, ref, toRaw, watch } from 'vue'
import type {
    DataTableColumnReorderEvent,
    DataTableColumnResizeEndEvent,
    DataTableRowClickEvent,
    DataTableRowContextMenuEvent,
    DataTableSortEvent
} from 'primevue/datatable'
import Column from 'primevue/column'
import Tooltip from 'primevue/tooltip'
// PrimeVue's DataTable, with its column-resize listeners removed after a drag.
import DataTable from './PatchedDataTable'
import TorrentCell from './TorrentCell.vue'
import TorrentStackedCell from './TorrentStackedCell.vue'
import { useBreakpoints } from '@/composables/useBreakpoints'
import { useLongPress } from '@/composables/useLongPress'
import { COLUMNS, HEADER_ICONS, type ColumnId } from '@/lib/columns'
import { COLUMN_WIDTH_MAX, COLUMN_WIDTH_MIN, type ColumnPref } from '@/lib/config'
import { sortTorrents } from '@/lib/filters'
import { matchesStatus } from '@/lib/torrentStatus'
import type { Torrent, TorrentId } from '@/lib/types'
import { useListViewStore } from '@/stores/listView'
import { usePrefsStore } from '@/stores/prefs'

const props = defineProps<{ torrents: Torrent[] }>()
// `via` tells the view what opened the torrent: Enter moves focus to its detail, a click leaves
// focus in the table.
const emit = defineEmits<{
    open: [id: TorrentId, via: 'keyboard' | 'pointer']
    context: [event: MouseEvent | TouchEvent]
}>()

const vTooltip = Tooltip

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

// The table fills its box. The stored widths are minimums: every column but one is drawn at its
// own, and that one takes the spare width. It is Name (always enabled) until a Name drag turns
// nameFills off; then it is the last enabled column, whichever that is now. A box narrower than
// their sum scrolls sideways.
const filler = computed<ColumnId>(() =>
    prefs.value.nameFills ? 'name' : columns.value[columns.value.length - 1].id
)

const tableStyle = computed(() => ({
    tableLayout: 'fixed',
    width: '100%',
    minWidth: isMobile.value ? undefined : `${columns.value.reduce((sum, c) => sum + c.width, 0)}px`
}))

// With no width of its own, the filler is the column a fixed-layout table stretches.
const columnStyle = (col: { id: ColumnId; width: number }) =>
    col.id === filler.value ? undefined : { width: `${col.width}px` }

// A new order, new widths, a new filler, a new layout or a resize mount a new table. After a drag
// the DataTable keeps a column order of its own, which would outrank a later change of the prefs
// order. After a resize it keeps the widths it drew during the drag (inline on the table, and in a
// style element of its own), which would outrank the stored ones; both go with the old table. A
// resize may store no new width (a stretched column, a column at its limit, a drag back to where
// it began), so each one counts in the key.
const resizes = ref(0)
const tableKey = computed(() =>
    isMobile.value
        ? 'stacked'
        : `${resizes.value}|${filler.value}|${columns.value.map((c) => `${c.id}:${c.width}`).join(',')}`
)

const root = ref<HTMLElement>()
const scroller = () => root.value?.querySelector<HTMLElement>('.p-virtualscroller')
const headerCell = (column: string) =>
    root.value?.querySelector<HTMLElement>(`thead th[data-column="${column}"]`)

// The column whose header cell has focus: a resize or reorder starts with a mousedown on it.
function focusedColumn() {
    const active = document.activeElement
    if (!active || !root.value?.contains(active)) return undefined
    return active.closest<HTMLElement>('thead th[data-column]')?.dataset.column
}

// A new table starts at the top left, with focus on the page. What the old one had is read before
// it goes (a `pre` watcher runs before the render). The same column header gets focus once the new
// table has rendered, without scrolling to it; the scroll position is set once the new table has
// drawn and sized its scroller, a frame later. Between the layouts the rows differ in height, so
// there is no position to keep, and the phone layout has no headers.
watch(
    tableKey,
    async (key, old) => {
        if (key === 'stacked' || old === 'stacked') return
        const column = focusedColumn()
        const before = scroller()
        const scroll = before && { top: before.scrollTop, left: before.scrollLeft }
        await nextTick()
        if (column) headerCell(column)?.focus({ preventScroll: true })
        if (!scroll) return
        requestAnimationFrame(() => {
            const after = scroller()
            if (!after) return
            after.scrollTop = scroll.top
            after.scrollLeft = scroll.left
        })
    },
    { flush: 'pre' }
)

// Sorted here, and `lazy` keeps the DataTable from sorting again with rules of its own.
const rows = computed(() =>
    sortTorrents(props.torrents, prefs.value.sortColumn, prefs.value.sortDirection)
)
const sortOrder = computed(() => (prefs.value.sortDirection === 'asc' ? 1 : -1))

// A stopped torrent's row is greyed out (assets/_torrent-table.scss).
const rowClass = (t: Torrent) => ({ 'row-stopped': matchesStatus(t, 'stopped') })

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
// with a new object stays selected. The store replaces the Set on every change, so one read of it
// is the only dependency needed, not one per row.
const selectedRows = computed(() => {
    const selection = listView.selection
    if (selection.size === 0) return []
    const ids = toRaw(selection)
    return rows.value.filter((t) => ids.has(t.id))
})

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

// Only the dragged column is stored. The others may be drawn wider than stored (the filler with
// the spare width in it), and storing that would raise their minimums.
// A drag of the filling Name (LOOM-97) stores the width it is drawn at, either way, and turns
// nameFills off, so Name stays where it was dropped and the last column takes the spare width. A
// click on the resizer reports a drag of 0 and changes nothing, so it cannot lock the spare width
// into Name. Nor does a widening drag of a Name drawn wider than COLUMN_WIDTH_MAX (LOOM-104): it
// would store that widest width and shrink Name, so Name keeps filling. Narrowed there, it stores
// COLUMN_WIDTH_MAX. A filling Name moved last has no column to hand the spare width to: it is the
// stretched last column, and keeps filling.
// Any other column, widened, stores its stored width plus the drag, which is its drawn width. A
// stretched last column is not widened (LOOM-77): its stored width plus the drag would draw it no
// wider, and its drawn width would lock the spare into its minimum; Settings sets a width wider
// than the window. Narrowed, a column stores what is drawn, unless a stretched column is still
// drawn wider than stored.
// The width drawn before the drag is the one drawn now less the drag, rounded to whole pixels by
// offsetWidth: a column is stretched when that is more than a pixel wider than stored.
function onResizeEnd(e: DataTableColumnResizeEndEvent) {
    resizes.value++
    const id = e.element.dataset.column
    const stored = prefs.value.columns.find((c) => c.id === id)
    if (!stored) return
    const drawn = Math.round(e.element.offsetWidth)
    const last = columns.value[columns.value.length - 1].id
    let width: number
    if (id === 'name' && prefs.value.nameFills && last !== 'name') {
        if (e.delta === 0) return
        if (e.delta > 0 && drawn > COLUMN_WIDTH_MAX) return
        prefsStore.set('nameFills', false)
        width = drawn
    } else {
        const stretched = e.element.offsetWidth - e.delta > stored.width + 1
        if (e.delta > 0 && stretched) return
        width = e.delta > 0 ? stored.width + Math.round(e.delta) : Math.min(stored.width, drawn)
    }
    const next = Math.min(COLUMN_WIDTH_MAX, Math.max(COLUMN_WIDTH_MIN, width))
    prefsStore.set(
        'columns',
        prefs.value.columns.map((c) => (c === stored ? { ...c, width: next } : c))
    )
}

function onRowClick(e: DataTableRowClickEvent) {
    const event = e.originalEvent
    // The DataTable reports Enter on a focused row as a click of it.
    const enter = event instanceof KeyboardEvent && event.key === 'Enter'
    if (isMobile.value || enter)
        emit('open', (e.data as Torrent).id, enter ? 'keyboard' : 'pointer')
}

// The menu acts on the selection: a row outside it becomes the selection first.
function openContext(id: TorrentId, event: MouseEvent | TouchEvent) {
    if (!listView.selection.has(id)) listView.select([id])
    emit('context', event)
}

function onRowContext(e: DataTableRowContextMenuEvent) {
    openContext((e.data as Torrent).id, e.originalEvent as MouseEvent)
}

// The torrent is taken when the finger comes down (data-p-index is the row's index in `rows`,
// virtual scrolling or not): a poll may reorder or remove the rows during the press.
let pressedId: TorrentId | undefined

const press = useLongPress((event) => {
    const id = pressedId
    if (id !== undefined && props.torrents.some((t) => t.id === id)) openContext(id, event)
})

function onTouchstart(e: TouchEvent) {
    const row = (e.target as Element | null)?.closest<HTMLElement>('tr[data-p-index]')
    pressedId = row ? rows.value[Number(row.dataset.pIndex)]?.id : undefined
    press.onTouchstart(e)
}

// The DataTable's own Ctrl+A takes only the rows the virtual scroller has drawn.
function onKeydown(e: KeyboardEvent) {
    if (isMobile.value || e.code !== 'KeyA' || !(e.ctrlKey || e.metaKey)) return
    if (!(e.target as Element).closest('tr[data-p-index]')) return
    listView.select(rows.value.map((t) => t.id))
}
</script>

<template>
    <div
        ref="root"
        class="torrent-table"
        :class="{ 'wrap-header': prefs.wrapHeader, stacked: isMobile }"
        @keydown="onKeydown"
        @touchstart.passive="onTouchstart"
        @touchmove.passive="press.onTouchmove"
        @touchend="press.onTouchend"
        @touchcancel="press.onTouchend"
        @click.capture="press.onClickCapture"
        @contextmenu.capture="press.onContextmenuCapture"
    >
        <!-- itemSize (64 stacked, 32 desktop) is the row height set in assets/_torrent-table.scss:
             change both together, or the virtual scroller loses its place. -->
        <DataTable
            :key="tableKey"
            :value="rows"
            data-key="id"
            :selection="selectedRows"
            :selection-mode="isMobile ? undefined : 'multiple'"
            meta-key-selection
            scrollable
            scroll-height="flex"
            :virtual-scroller-options="{ itemSize: isMobile ? 64 : 32 }"
            lazy
            :sort-field="prefs.sortColumn"
            :sort-order="sortOrder"
            :removable-sort="false"
            :resizable-columns="!isMobile"
            column-resize-mode="expand"
            :reorderable-columns="!isMobile"
            :show-headers="!isMobile"
            :table-style="tableStyle"
            :row-class="rowClass"
            @update:selection="onSelection"
            @sort="onSort"
            @column-reorder="onReorder"
            @column-resize-end="onResizeEnd"
            @row-click="onRowClick"
            @row-dblclick="emit('open', $event.data.id, 'pointer')"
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
                    :style="columnStyle(col)"
                    :class="{ 'align-right': col.align === 'right' }"
                    :header-class="HEADER_ICONS[col.id] ? 'icon-header' : undefined"
                    :pt="{ headerCell: { 'data-column': col.id }, sort: { class: 'header-sort' } }"
                >
                    <!-- An icon column (LOOM-114) shows its icon, with its label in a tooltip. The
                         title stays in the header, hidden but for screen readers
                         (assets/_torrent-table.scss), so the header keeps its name. -->
                    <template v-if="HEADER_ICONS[col.id]" #header>
                        <i
                            v-tooltip.top="col.label"
                            class="pi header-icon"
                            :class="HEADER_ICONS[col.id]"
                            aria-hidden="true"
                        />
                    </template>
                    <!-- Only the sorted column draws an icon, its direction: PrimeVue's own draws
                         one on every sortable column. aria-sort on the header says it aloud. The
                         slot renders as a fragment, so `class` reaches the icon only when bound. -->
                    <template #sorticon="{ class: iconClass, sorted, sortOrder: order }">
                        <i
                            v-if="sorted"
                            :class="[
                                iconClass,
                                'pi',
                                order > 0 ? 'pi-sort-amount-up-alt' : 'pi-sort-amount-down'
                            ]"
                            aria-hidden="true"
                        />
                    </template>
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
