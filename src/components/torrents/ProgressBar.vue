<script setup lang="ts">
import { computed } from 'vue'
import { formatPercent } from '@/lib/format'
import { matchesStatus, statusLabel } from '@/lib/torrentStatus'
import type { Torrent } from '@/lib/types'

// compact: the bar alone, its tone telling the status; the percent and the status move to a
// tooltip and to the bar's aria-valuetext.
const props = defineProps<{ torrent: Torrent; compact?: boolean }>()

// First match wins: an error colours the bar whatever the torrent was doing.
const TONES = ['error', 'checking', 'seeding', 'downloading'] as const

const tone = computed(() => TONES.find((s) => matchesStatus(props.torrent, s)) ?? 'stopped')
const fraction = computed(() => Math.min(1, Math.max(0, props.torrent.percent_done ?? 0)))
const summary = computed(() =>
    props.compact ? `${formatPercent(fraction.value)}, ${statusLabel(props.torrent)}` : undefined
)
</script>

<template>
    <div class="torrent-progress" :class="[`tone-${tone}`, { compact }]" :title="summary">
        <div v-if="!compact" class="torrent-progress-text">
            <span class="torrent-progress-percent">{{ formatPercent(fraction) }}</span>
            <span class="torrent-progress-status">{{ statusLabel(torrent) }}</span>
        </div>
        <div
            class="torrent-progress-track"
            role="progressbar"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="Math.round(fraction * 100)"
            :aria-valuetext="summary"
            :style="{ '--fill': `${fraction * 100}%` }"
        >
            <div class="torrent-progress-fill" :style="{ width: `${fraction * 100}%` }" />
        </div>
    </div>
</template>

<style scoped lang="scss">
@use '@/assets/list-row' as lr;

// Each tone has a bar colour (--tone) and a text colour (--tone-text) for the status, which is
// small and needs 4.5:1 on the row (the --app-*-text tokens in assets/main.scss). A stopped,
// unselected table row overrides the status label's colour (.torrent-progress-status), not
// --tone-text or the bar's --tone, to its pale stopped colour on purpose (_torrent-table.scss).
.torrent-progress {
    --tone: var(--app-accent);
    --tone-text: var(--app-accent-text);
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    min-width: 0;
}

// The 4px bar is too thin to hover: the wrapper, which carries the tooltip, fills the cell, the
// bar centred in it. The padding keeps a hit area should the cell's height not resolve.
.compact {
    justify-content: center;
    height: 100%;
    padding-block: 0.6rem;
}

.tone-seeding {
    --tone: var(--app-success);
    --tone-text: var(--app-success);
}

// The bar is a graphic and needs 3:1 against what is next to it. In the dim text it is, light /
// dark: 3.74 / 4.43 on its track, 4.88 / 5.43 on a row, 4.62 / 4.67 on a hovered row, and
// 4.88 / 6.15 on a selected row's track.
.tone-stopped {
    --tone: var(--app-dim-text);
    --tone-text: var(--app-dim-text);
}

.tone-checking {
    --tone: var(--app-fav);
    --tone-text: var(--app-fav-text);
}

.tone-error {
    --tone: var(--app-danger);
    --tone-text: var(--app-danger-text);
}

.torrent-progress-text {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    line-height: 1;
}

// At the desktop rows' text size (lr.$text-size) in the rows and the detail header; the phone's
// stacked rows set it to lr.$text-size-compact (TorrentStackedCell).
.torrent-progress-percent {
    @include lr.data;
    font-size: lr.$text-size;
    color: var(--app-text-primary);
}

.torrent-progress-status {
    @include lr.clip;
    font-size: 0.7rem;
    color: var(--tone-text);
}

// The track is drawn only to the right of the fill (--fill), never under it: under the fill's
// anti-aliased rounded ends it would show as a fringe. A selected row draws it solid all the same,
// under the fill too, in the on-accent colour, and frames it in that colour
// (assets/_torrent-table.scss). There the fringe does no harm: it is in the on-accent colour, the
// frame's own, which it touches. It shows at the fill's rounded left end, and at its squared right
// end only at 100%, where the track's clip rounds that end too.
.torrent-progress-track {
    --track: var(--app-border);
    height: 4px;
    border-radius: 2px;
    background: linear-gradient(to right, transparent var(--fill), var(--track) var(--fill));
    overflow: hidden;
}

.torrent-progress-fill {
    height: 100%;
    background: var(--tone);
    border-radius: inherit;
}
</style>
