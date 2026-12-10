<script setup lang="ts">
import { computed, ref, watch, type ComponentPublicInstance } from 'vue'
import { useVirtualizer } from '@tanstack/vue-virtual'
import TorrentRow from './TorrentRow.vue'
import TorrentTableHeader from './TorrentTableHeader.vue'
import { useBreakpoints } from '@/composables/useBreakpoints'
import { ROW_HEIGHT, ROW_HEIGHT_STACKED, fillerColumn, tableMinWidth } from '@/lib/columnLayout'
import { COLUMNS, type ColumnId } from '@/lib/columns'
import type { Torrent } from '@/lib/types'
import { useListViewStore } from '@/stores/listView'
import { usePrefsStore } from '@/stores/prefs'

// The torrent table's grid: a scroll container holding a fixed-layout table whose body draws only
// the rows in view, plus a few either side. Spacer rows above and below stand in for the rest, so
// the rows stay in normal flow and a kept row's props do not change when the window moves.
// `rows` come sorted.
const props = defineProps<{ rows: Torrent[] }>()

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

// The table fills its box, one column taking the spare width (lib/columnLayout). A box narrower
// than the stored widths scrolls sideways.
const filler = computed<ColumnId>(() => fillerColumn(prefs.value.nameFills, columns.value))

const tableStyle = computed(() => ({
    tableLayout: 'fixed' as const,
    width: '100%',
    minWidth: isMobile.value ? undefined : `${tableMinWidth(columns.value)}px`
}))

// With no width of its own, the filler is the column a fixed-layout table stretches.
const colStyle = (col: { id: ColumnId; width: number }) =>
    col.id === filler.value ? undefined : { width: `${col.width}px` }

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
watch(isMobile, () => virtualizer.value.measure())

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
            <TorrentTableHeader v-if="!isMobile" ref="head" :columns="columns" />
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
