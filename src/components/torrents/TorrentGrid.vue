<script setup lang="ts">
import { computed, ref, watch, type ComponentPublicInstance } from 'vue'
import { useVirtualizer } from '@tanstack/vue-virtual'
import TorrentRow from './TorrentRow.vue'
import TorrentTableHeader from './TorrentTableHeader.vue'
import { useBreakpoints } from '@/composables/useBreakpoints'
import { useColumnResize } from '@/composables/useColumnResize'
import { useLongPress } from '@/composables/useLongPress'
import { ROW_HEIGHT, ROW_HEIGHT_STACKED, fillerColumn, tableMinWidth } from '@/lib/columnLayout'
import { COLUMNS, type ColumnId } from '@/lib/columns'
import { clickSelect } from '@/lib/rowSelection'
import type { Torrent, TorrentId } from '@/lib/types'
import { useListViewStore } from '@/stores/listView'
import { usePrefsStore } from '@/stores/prefs'

// The torrent table's grid: a scroll container holding a fixed-layout table whose body draws only
// the rows in view, plus a few either side. Spacer rows above and below stand in for the rest, so
// the rows stay in normal flow and a kept row's props do not change when the window moves.
// `rows` come sorted.
const props = defineProps<{ rows: Torrent[] }>()
// `via` tells the view what opened the torrent: Enter moves focus to its detail, a click leaves
// focus in the grid.
const emit = defineEmits<{
    open: [id: TorrentId, via: 'keyboard' | 'pointer']
    context: [event: MouseEvent | TouchEvent]
}>()

// Rows drawn beyond each edge of the view, so a fast scroll finds them already there.
const OVERSCAN = 10

const prefsStore = usePrefsStore()
const prefs = computed(() => prefsStore.prefs)
const listView = useListViewStore()
const { isMobile } = useBreakpoints()

const DEFS = new Map(COLUMNS.map((c) => [c.id, c]))

// The enabled columns in display order, each at its stored width. One array per prefs change:
// every row gets the same reference.
const columns = computed(() =>
    prefs.value.columns
        .filter((c) => c.enabled && DEFS.has(c.id))
        .map((c) => ({ ...DEFS.get(c.id)!, width: c.width }))
)

// A column whose edge is dragged is drawn at its live width until the release stores a width
// (LOOM-143). Only the colgroup and the table's minimum width read it, not `columns`: the rows
// stay as they are during the drag.
const resize = useColumnResize(() => columns.value)
const live = computed(() => resize.live.value ?? undefined)

// The table fills its box, one column taking the spare width (lib/columnLayout). A box narrower
// than the stored widths scrolls sideways. A dragged Name fills no more: the release stops it
// filling (resizedWidth), so the last column shows where the spare width goes.
const filler = computed<ColumnId>(() =>
    fillerColumn(prefs.value.nameFills && live.value?.id !== 'name', columns.value)
)

const tableStyle = computed(() => ({
    tableLayout: 'fixed' as const,
    width: '100%',
    minWidth: isMobile.value ? undefined : `${tableMinWidth(columns.value, live.value)}px`
}))

// With no width of its own, the filler is the column a fixed-layout table stretches.
const colStyle = (col: { id: ColumnId; width: number }) =>
    col.id === filler.value
        ? undefined
        : { width: `${col.id === live.value?.id ? live.value.width : col.width}px` }

// The one source of the row height: the virtualizer places rows by it, and the stylesheet draws
// them at it through --row-height.
const rowHeight = computed(() => (isMobile.value ? ROW_HEIGHT_STACKED : ROW_HEIGHT))

const scroller = ref<HTMLElement>()
const head = ref<ComponentPublicInstance>()

// The header's height, in px, as drawn: a wrapped header grows. The rows start below it, and a
// row scrolled into view stops below the sticky header, not under it. 0 on the phone, which has
// no header.
const headerHeight = ref(0)

watch(
    () => head.value?.$el as Element | undefined,
    (el, _, onCleanup) => {
        if (!el) {
            headerHeight.value = 0
            return
        }
        const observer = new ResizeObserver(([entry]) => {
            headerHeight.value = entry.contentRect.height
        })
        observer.observe(el)
        onCleanup(() => observer.disconnect())
    },
    { flush: 'post' }
)

// New options for each new list, whose keys follow the rows' order, which every poll may change,
// and for each new header height.
const virtualizer = useVirtualizer(
    computed(() => {
        const rows = props.rows
        const size = rowHeight.value
        const header = headerHeight.value
        return {
            count: rows.length,
            getScrollElement: () => scroller.value ?? null,
            estimateSize: () => size,
            getItemKey: (index: number) => rows[index].id,
            // Until the scroller is mounted and measured: at most a window's height.
            initialRect: { width: 0, height: window.innerHeight },
            overscan: OVERSCAN,
            paddingStart: header,
            scrollPaddingStart: header
        }
    })
)

// The virtualizer caches row placements by count and keys, not by estimateSize. New options build a
// new getItemKey, which already places the rows again; measure() makes a switch between the
// desktop and the phone's layout do so whatever the options look like, and drops any size cached.
// The phone's layout has no header: a drag its switch cuts short ends there, storing nothing.
watch(isMobile, () => {
    resize.cancel()
    virtualizer.value.measure()
})

const items = computed(() => virtualizer.value.getVirtualItems())

// The height of the rows not drawn above and below the window.
const topSpace = computed(() => {
    const first = items.value[0]
    return first ? first.start - virtualizer.value.options.paddingStart : 0
})
const bottomSpace = computed(() => {
    const last = items.value[items.value.length - 1]
    return last ? virtualizer.value.getTotalSize() - last.end : 0
})

// A spacer's one cell spans the row; the phone's layout has a single column.
const span = computed(() => (isMobile.value ? 1 : columns.value.length))

// The header is the grid's first row; the phone's layout has none.
const rowCount = computed(() => props.rows.length + (isMobile.value ? 0 : 1))

// The selection lives in the listView store. The Shift range's anchor and the keyboard cursor are
// row ids (lib/rowSelection): a poll may sort the rows again between two clicks.
const anchorId = ref<TorrentId | null>(null)
const cursorId = ref<TorrentId | null>(null)

// The row events reach the grid, not each row: a row's listeners would be props of its own.
function rowIdOf(e: Event): TorrentId | undefined {
    const row = (e.target as Element | null)?.closest<HTMLElement>('[data-row-id]')
    return row ? Number(row.dataset.rowId) : undefined
}

// What the last pointer to come down was: a tap toggles its row, as a Ctrl+click does.
let pointerType = ''

function onPointerdown(e: PointerEvent) {
    pointerType = e.pointerType
}

// On a phone a tap opens the torrent; its layout selects nothing.
function onClick(e: MouseEvent) {
    const id = rowIdOf(e)
    if (id === undefined) return
    if (isMobile.value) {
        emit('open', id, 'pointer')
        return
    }
    const next = clickSelect(
        { selection: listView.selection, anchorId: anchorId.value, cursorId: cursorId.value },
        id,
        { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey, touch: pointerType === 'touch' },
        props.rows.map((t) => t.id)
    )
    listView.select([...next.selection])
    anchorId.value = next.anchorId
    cursorId.value = next.cursorId
}

function onDblclick(e: MouseEvent) {
    const id = rowIdOf(e)
    if (id !== undefined) emit('open', id, 'pointer')
}

// The menu acts on the selection: a row outside it becomes the selection first, as a plain click
// would make it, anchor and cursor.
function openContext(id: TorrentId, event: MouseEvent | TouchEvent) {
    if (!listView.selection.has(id)) {
        listView.select([id])
        anchorId.value = id
        cursorId.value = id
    }
    emit('context', event)
}

// Outside the rows, the browser's own menu.
function onContextmenu(e: MouseEvent) {
    const id = rowIdOf(e)
    if (id !== undefined) openContext(id, e)
}

// The torrent is taken when the finger comes down: a poll may sort or remove the rows during the
// press.
let pressedId: TorrentId | undefined

const press = useLongPress((event) => {
    const id = pressedId
    if (id !== undefined && props.rows.some((t) => t.id === id)) openContext(id, event)
})

function onTouchstart(e: TouchEvent) {
    pressedId = rowIdOf(e)
    press.onTouchstart(e)
}
</script>

<template>
    <div
        ref="scroller"
        class="tt-scroller"
        role="grid"
        tabindex="0"
        :aria-rowcount="rowCount"
        :aria-multiselectable="isMobile ? undefined : 'true'"
        :style="{ '--row-height': `${rowHeight}px` }"
        @pointerdown="onPointerdown"
        @click="onClick"
        @dblclick="onDblclick"
        @contextmenu="onContextmenu"
        @touchstart.passive="onTouchstart"
        @touchmove.passive="press.onTouchmove"
        @touchend="press.onTouchend"
        @touchcancel="press.onTouchend"
        @click.capture="press.onClickCapture"
        @contextmenu.capture="press.onContextmenuCapture"
    >
        <table class="tt-table" role="presentation" :style="tableStyle">
            <colgroup v-if="!isMobile">
                <col
                    v-for="col in columns"
                    :key="col.id"
                    :data-column="col.id"
                    :style="colStyle(col)"
                />
            </colgroup>
            <TorrentTableHeader
                v-if="!isMobile"
                ref="head"
                :columns="columns"
                :resizing="live?.id"
                @resize-start="resize.start"
            />
            <tbody>
                <tr v-if="topSpace > 0" class="tt-spacer tt-spacer-top" aria-hidden="true">
                    <td :colspan="span" :style="{ height: `${topSpace}px` }" />
                </tr>
                <TorrentRow
                    v-for="item in items"
                    :key="rows[item.index].id"
                    :torrent="rows[item.index]"
                    :columns="columns"
                    :index="item.index"
                    :selected="listView.selection.has(rows[item.index].id)"
                    :cursor="rows[item.index].id === cursorId"
                    :stacked="isMobile"
                    :h24="prefs.notation24h"
                    :swap="prefs.switchSpeedColors"
                />
                <tr v-if="bottomSpace > 0" class="tt-spacer tt-spacer-bottom" aria-hidden="true">
                    <td :colspan="span" :style="{ height: `${bottomSpace}px` }" />
                </tr>
            </tbody>
        </table>
    </div>
</template>
