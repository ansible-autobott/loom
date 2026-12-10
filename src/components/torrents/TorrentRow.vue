<script setup lang="ts">
import { computed } from 'vue'
import ProgressBar from './ProgressBar.vue'
import TorrentStackedCell from './TorrentStackedCell.vue'
import { cellClass, cellText } from '@/lib/cells'
import type { ColumnDef, ColumnId } from '@/lib/columns'
import { matchesStatus } from '@/lib/torrentStatus'
import type { Torrent } from '@/lib/types'

// One row of the torrent grid, its cells plain tds. Every prop is a primitive or a reference the
// grid keeps stable, so when the virtual window moves, Vue finds a kept row's props unchanged and
// skips it: only the rows that come into view render.
const props = defineProps<{
    torrent: Torrent
    // The enabled columns in display order (only id and align are read).
    columns: readonly Pick<ColumnDef, 'id' | 'align'>[]
    // The row's place in the sorted list.
    index: number
    selected: boolean
    // The keyboard cursor's row.
    cursor?: boolean
    // The phone's layout: one cell holding the card.
    stacked?: boolean
    // The prefs notation24h and switchSpeedColors.
    h24: boolean
    swap: boolean
}>()

// The header is row 1 of the grid; the phone's layout has none.
const rowIndex = computed(() => props.index + (props.stacked ? 1 : 2))
const stopped = computed(() => matchesStatus(props.torrent, 'stopped'))

// The columns drawn as elements, not text (the template's first branches).
const DRAWN = new Set<ColumnId>(['progress', 'labels', 'private'])

// Each text cell's text and classes, by the rules of lib/cells. A cell drawn as an element uses
// neither, and skips the work: this runs for every row that comes into view.
const cells = computed(() =>
    props.columns.map((col) => {
        const right = col.align === 'right'
        if (DRAWN.has(col.id)) return { id: col.id, right, text: '', classes: [] }
        return {
            id: col.id,
            right,
            text: cellText(props.torrent, col.id, props.h24),
            classes: cellClass(props.torrent, col.id, props.swap)
        }
    })
)
</script>

<template>
    <tr
        :id="`torrent-row-${torrent.id}`"
        role="row"
        class="tt-row"
        :class="{ 'is-selected': selected, 'is-stopped': stopped, 'is-cursor': cursor }"
        :data-row-id="torrent.id"
        :aria-rowindex="rowIndex"
        :aria-selected="selected"
    >
        <td v-if="stacked" role="gridcell">
            <TorrentStackedCell :torrent="torrent" />
        </td>
        <template v-else>
            <td
                v-for="cell in cells"
                :key="cell.id"
                role="gridcell"
                :class="{ 'align-right': cell.right }"
            >
                <ProgressBar v-if="cell.id === 'progress'" :torrent="torrent" compact />
                <span v-else-if="cell.id === 'labels'" class="cell-labels">
                    <span v-for="label in torrent.labels ?? []" :key="label" class="cell-chip">{{
                        label
                    }}</span>
                </span>
                <span v-else-if="cell.id === 'private'" class="cell-private">
                    <i
                        v-if="torrent.is_private"
                        class="pi pi-lock"
                        role="img"
                        aria-label="Private"
                    />
                </span>
                <span v-else class="cell-text" :class="cell.classes" :title="cell.text">{{
                    cell.text
                }}</span>
            </td>
        </template>
    </tr>
</template>
