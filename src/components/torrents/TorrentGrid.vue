<script setup lang="ts">
import { computed, nextTick, ref, watch, type ComponentPublicInstance } from 'vue'
import { useVirtualizer } from '@tanstack/vue-virtual'
import TorrentRow from './TorrentRow.vue'
import TorrentTableHeader from './TorrentTableHeader.vue'
import { useBreakpoints } from '@/composables/useBreakpoints'
import { useColumnResize } from '@/composables/useColumnResize'
import { useLongPress } from '@/composables/useLongPress'
import { ROW_HEIGHT, ROW_HEIGHT_STACKED, fillerColumn, tableMinWidth } from '@/lib/columnLayout'
import { COLUMNS, type ColumnId } from '@/lib/columns'
import { clickSelect, keySelect, type SelectionState } from '@/lib/rowSelection'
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

// Rows drawn beyond each edge of the view, so a fast scroll finds them already there. The grid
// hears a scroll one frame after the offset moves, so for that frame the new position shows the
// old rows: a scroll faster than the overscan per frame shows a white band (LOOM-116). A browser
// trace at 10 rows (320 px) measured no band up to 320 px per frame, then 39 px at 384, 167 px at
// 512 and 679 px at 1024, at a median 7.8 ms (p90 9.6 ms) per window change. 20 rows (640 px)
// cover twice that speed; a scrollbar thumb drag, about 68 px of rows per px, can still outrun it.
const OVERSCAN = 20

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

const selectionState = (): SelectionState => ({
    selection: listView.selection,
    anchorId: anchorId.value,
    cursorId: cursorId.value
})

function applySelection(next: SelectionState) {
    listView.select([...next.selection])
    anchorId.value = next.anchorId
    cursorId.value = next.cursorId
}

// A poll that removes the cursor's row moves the cursor to the row now in its place (the last row
// when it was last), selecting nothing; no row, no cursor.
watch(
    () => props.rows,
    (rows, old) => {
        const id = cursorId.value
        if (id === null || rows.some((t) => t.id === id)) return
        const at = old.findIndex((t) => t.id === id)
        cursorId.value = rows.length ? rows[Math.min(Math.max(at, 0), rows.length - 1)].id : null
    }
)

// The row events reach the grid, not each row: a row's listeners would be props of its own.
function rowIdOf(e: Event): TorrentId | undefined {
    const row = (e.target as Element | null)?.closest<HTMLElement>('[data-row-id]')
    return row ? Number(row.dataset.rowId) : undefined
}

// A tap toggles its row, as a Ctrl+click does. The pointer that came down holds only until its
// press ends: the click that ends it (even one the long press swallows) takes it, a cancel (a touch
// that scrolls) drops it. So a click no pointer came down for, a key's or a screen reader's, is no
// tap. `tap` is the click under way's, set in its capture phase.
let pointerType = ''
let tap = false

function onClickCapture(e: MouseEvent) {
    tap = pointerType === 'touch'
    pointerType = ''
    press.onClickCapture(e)
}

function onPointercancel() {
    pointerType = ''
}

// The menu key has opened the grid's menu (onKeydown), and its own contextmenu event, which some
// systems send after the key, aimed at the grid, is still to come. A pointer coming down or another
// key ends the wait, so a right-click on the grid's empty area keeps the browser's menu.
let menuKeyPressed = false

function onPointerdown(e: PointerEvent) {
    pointerType = e.pointerType
    menuKeyPressed = false
}

// On a phone a tap opens the torrent; its layout selects nothing.
function onClick(e: MouseEvent) {
    const id = rowIdOf(e)
    if (id === undefined) return
    if (isMobile.value) {
        emit('open', id, 'pointer')
        return
    }
    applySelection(
        clickSelect(
            selectionState(),
            id,
            { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey, touch: tap },
            props.rows.map((t) => t.id)
        )
    )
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

// Outside the rows, the browser's own menu, but for the menu key's event, which has opened the
// grid's.
function onContextmenu(e: MouseEvent) {
    const fromMenuKey = menuKeyPressed
    menuKeyPressed = false
    if (fromMenuKey && e.target === scroller.value) {
        e.preventDefault()
        return
    }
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

// The keyboard (LOOM-140), on the desktop layout: the keys select the rows (lib/rowSelection), so
// the cursor row and the selection are one. Focus stays on the grid, not on a row, which a scroll
// would unmount; aria-activedescendant names the cursor row, only while it is drawn, as an id must
// name an element in the document.
const activeDescendant = computed(() => {
    const id = cursorId.value
    return !isMobile.value && id !== null && items.value.some((item) => item.key === id)
        ? `torrent-row-${id}`
        : undefined
})

// The cursor's row, when it is among the rows.
const cursorRow = () => (props.rows.some((t) => t.id === cursorId.value) ? cursorId.value : null)

// The grid taking the focus starts the cursor at the first selected row, in display order, else at
// the first row. It selects nothing and scrolls nowhere: a click that focuses the grid would jump
// the view.
function onFocus() {
    if (isMobile.value || cursorRow() !== null) return
    const first = props.rows.find((t) => listView.selection.has(t.id)) ?? props.rows[0]
    cursorId.value = first?.id ?? null
}

// A page is the rows fully in view less one, so the row a page leaves stays in view.
const pageSize = () =>
    Math.floor(((scroller.value?.clientHeight ?? 0) - headerHeight.value) / rowHeight.value) - 1

// Brings a row into view, below the sticky header, if it is not.
function scrollToRow(id: TorrentId) {
    virtualizer.value.scrollToIndex(
        props.rows.findIndex((t) => t.id === id),
        { align: 'auto' }
    )
}

// The menu key opens the menu as a right-click on the cursor row would, placed under the row at the
// grid's left edge (TorrentContextMenu takes its position from the event). The row is brought into
// view first, and drawn.
async function openMenuAt(id: TorrentId) {
    scrollToRow(id)
    await nextTick()
    const grid = scroller.value
    const row = grid?.querySelector(`[data-row-id="${id}"]`)
    if (!grid || !row) return
    const clientX = grid.getBoundingClientRect().left
    const clientY = row.getBoundingClientRect().bottom
    openContext(id, new MouseEvent('contextmenu', { clientX, clientY }))
}

// The key keySelect is told. Ctrl+A goes by the key's place, as the DataTable's did, so it works on
// any layout; no other printable key is the grid's.
function keyOf(e: KeyboardEvent): string | null {
    if (e.code === 'KeyA') return 'a'
    return e.key.length === 1 && e.key !== ' ' ? null : e.key
}

// Only a key on the grid itself: a header cell has its own keys (Enter and Space sort), and Ctrl+A
// selects rows only from the rows' grid, as before. The default action is kept only from the keys
// the grid handles: Left and Right scroll a wide grid sideways; Escape, Tab, Delete and Alt's keys
// reach the view and the browser.
function onKeydown(e: KeyboardEvent) {
    menuKeyPressed = false
    if (e.target !== scroller.value || isMobile.value || e.altKey) return
    const cursor = cursorRow()
    if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
        if (cursor === null) return
        e.preventDefault()
        menuKeyPressed = true
        void openMenuAt(cursor)
        return
    }
    const ids = props.rows.map((t) => t.id)
    // Enter opens the cursor row as a click would select it, alone.
    if (e.key === 'Enter') {
        if (cursor === null) return
        e.preventDefault()
        applySelection(clickSelect(selectionState(), cursor, {}, ids))
        emit('open', cursor, 'keyboard')
        return
    }
    const key = keyOf(e)
    const state = selectionState()
    const next =
        key === null
            ? null
            : keySelect(
                  state,
                  key,
                  { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey },
                  { ids, pageSize: pageSize() }
              )
    if (!next) return
    e.preventDefault()
    if (next === state) return
    applySelection(next)
    // Ctrl+A keeps the view where it is.
    if (key !== 'a' && next.cursorId !== null) scrollToRow(next.cursorId)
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
        :aria-activedescendant="activeDescendant"
        :style="{ '--row-height': `${rowHeight}px` }"
        @focus="onFocus"
        @keydown="onKeydown"
        @pointerdown="onPointerdown"
        @pointercancel="onPointercancel"
        @click="onClick"
        @dblclick="onDblclick"
        @contextmenu="onContextmenu"
        @touchstart.passive="onTouchstart"
        @touchmove.passive="press.onTouchmove"
        @touchend="press.onTouchend"
        @touchcancel="press.onTouchend"
        @click.capture="onClickCapture"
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
