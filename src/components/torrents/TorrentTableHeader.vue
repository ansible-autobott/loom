<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import Tooltip from 'primevue/tooltip'
import { useDraggable, type DraggableEvent } from 'vue-draggable-plus'
import { reorderColumns } from '@/lib/columnLayout'
import { HEADER_ICONS, type ColumnDef, type ColumnId } from '@/lib/columns'
import { usePrefsStore } from '@/stores/prefs'

// The torrent grid's header row: one column header per enabled column, each a tab stop that sorts
// its column on a click, Enter or Space, and is dragged to a new place. The sort and the order
// live in the prefs. Every header holds the handle its column's right edge is dragged by (LOOM-143);
// the grid runs that drag. The last one's line shows only under the pointer or while dragged: at
// rest it would read as a divider after the last column.
defineProps<{
    // The enabled columns in display order (only id, label and align are read).
    columns: readonly Pick<ColumnDef, 'id' | 'label' | 'align'>[]
    // The column whose edge is being dragged.
    resizing?: ColumnId | null
}>()

const emit = defineEmits<{
    resizeStart: [id: ColumnId, event: PointerEvent]
}>()

const vTooltip = Tooltip

const prefsStore = usePrefsStore()
const prefs = computed(() => prefsStore.prefs)

const isSorted = (id: ColumnId) => id === prefs.value.sortColumn

// Said aloud on every header: the sorted one's direction, `none` on the rest.
function ariaSort(id: ColumnId) {
    if (!isSorted(id)) return 'none'
    return prefs.value.sortDirection === 'asc' ? 'ascending' : 'descending'
}

const sortIcon = computed(() =>
    prefs.value.sortDirection === 'asc' ? 'pi-sort-amount-up-alt' : 'pi-sort-amount-down'
)

// The sorted column flips its direction; another column starts ascending.
function sort(id: ColumnId) {
    if (isSorted(id)) {
        prefsStore.set('sortDirection', prefs.value.sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
        prefsStore.set('sortColumn', id)
        prefsStore.set('sortDirection', 'asc')
    }
}

// A drag can end in a click on a header: where SortableJS emulates the drag with pointer events (a
// touch screen), the release clicks the header it ends on. That click is the drop's, not a sort:
// clicks are ignored from the drag's start until the drop's events are done (as ColumnsEditor's).
let dragging = false

function onClick(id: ColumnId) {
    if (!dragging) sort(id)
}

// SortableJS drags the header cells, not by a resize handle (filtered, its press left to the
// resize). On a touch screen a drag waits for a long press, so a swipe on the header still scrolls
// the grid sideways. On a drop SortableJS has already moved the cell's node; it goes back where Vue
// put it, before the node that followed it when picked, so Vue, which owns the cells, draws the
// new order from the saved prefs (lib/columnLayout: a hidden column keeps its slot). Vue's move of
// the node drops its focus, which the moved header gets back. A drop in place fires no update.
const row = ref<HTMLElement>()
let followerOfDragged: Node | null = null
useDraggable(row, {
    filter: '.tt-resizer',
    preventOnFilter: false,
    delay: 500,
    delayOnTouchOnly: true,
    onChoose: (event: DraggableEvent) => {
        followerOfDragged = event.item.nextSibling
    },
    onStart: () => {
        dragging = true
    },
    // The click that ends a drag comes in the same task as the drop, before this timer.
    onEnd: () => {
        setTimeout(() => {
            dragging = false
        })
    },
    // SortableJS reports both indexes on an update. Vue keeps the cell's node, keyed by column.
    onUpdate: async ({ from, item, oldIndex, newIndex }: DraggableEvent) => {
        from.insertBefore(item, followerOfDragged)
        prefsStore.set('columns', reorderColumns(prefs.value.columns, oldIndex!, newIndex!))
        await nextTick()
        item.focus({ preventScroll: true })
    }
})
</script>

<template>
    <!-- The grid's table is presentational, so the row and its cells name their roles. -->
    <thead class="tt-head" :class="{ 'wrap-header': prefs.wrapHeader }">
        <tr ref="row" role="row" aria-rowindex="1">
            <th
                v-for="(col, i) in columns"
                :key="col.id"
                role="columnheader"
                tabindex="0"
                :data-column="col.id"
                :aria-sort="ariaSort(col.id)"
                :class="{
                    'is-sorted': isSorted(col.id),
                    'is-icon': !!HEADER_ICONS[col.id],
                    'align-right': col.align === 'right'
                }"
                @click="onClick(col.id)"
                @keydown.enter.prevent="sort(col.id)"
                @keydown.space.prevent="sort(col.id)"
            >
                <span class="tt-header-content">
                    <!-- An icon column (LOOM-114) shows its icon, with its label in a tooltip. The
                         title stays, hidden but for screen readers (assets/_torrent-table.scss),
                         so the header keeps its name. -->
                    <i
                        v-if="HEADER_ICONS[col.id]"
                        v-tooltip.top="col.label"
                        class="pi tt-header-icon"
                        :class="HEADER_ICONS[col.id]"
                        aria-hidden="true"
                    />
                    <span class="tt-title">{{ col.label }}</span>
                    <!-- Only the sorted column draws an icon, its direction; aria-sort says it
                         aloud. -->
                    <i
                        v-if="isSorted(col.id)"
                        class="pi tt-sort-icon"
                        :class="sortIcon"
                        aria-hidden="true"
                    />
                </span>
                <!-- A pointer's handle only, hidden from assistive technology: no keyboard resize,
                     as before the grid. The click that ends a drag does not reach the header, which
                     would sort. -->
                <span
                    class="tt-resizer"
                    :class="{
                        'is-resizing': resizing === col.id,
                        'is-last': i === columns.length - 1
                    }"
                    aria-hidden="true"
                    @pointerdown="emit('resizeStart', col.id, $event)"
                    @click.stop
                >
                    <span class="tt-resizer-line" />
                </span>
            </th>
        </tr>
    </thead>
</template>
