<script setup lang="ts">
import { computed } from 'vue'
import { formatPercent } from '@/lib/format'
import { matchesStatus, statusLabel } from '@/lib/torrentStatus'
import type { Torrent } from '@/lib/types'

const props = defineProps<{ torrent: Torrent }>()

// First match wins: an error colours the bar whatever the torrent was doing.
const TONES = ['error', 'checking', 'seeding', 'downloading'] as const

const tone = computed(() => TONES.find((s) => matchesStatus(props.torrent, s)) ?? 'stopped')
const fraction = computed(() => Math.min(1, Math.max(0, props.torrent.percent_done ?? 0)))
</script>

<template>
    <div class="torrent-progress" :class="`tone-${tone}`">
        <div class="torrent-progress-text">
            <span class="torrent-progress-percent">{{ formatPercent(fraction) }}</span>
            <span class="torrent-progress-status">{{ statusLabel(torrent) }}</span>
        </div>
        <div
            class="torrent-progress-track"
            role="progressbar"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="Math.round(fraction * 100)"
        >
            <div class="torrent-progress-fill" :style="{ width: `${fraction * 100}%` }" />
        </div>
    </div>
</template>

<style scoped lang="scss">
@use '@/assets/list-row' as lr;

.torrent-progress {
    --tone: var(--app-accent);
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    min-width: 0;
}

.tone-seeding {
    --tone: var(--app-success);
}

.tone-stopped {
    --tone: var(--app-text-dim);
}

.tone-checking {
    --tone: var(--app-fav);
}

.tone-error {
    --tone: var(--app-danger);
}

.torrent-progress-text {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    line-height: 1;
}

.torrent-progress-percent {
    @include lr.data;
    color: var(--app-text-primary);
}

.torrent-progress-status {
    @include lr.clip;
    font-size: 0.7rem;
    color: var(--tone);
}

.torrent-progress-track {
    height: 4px;
    border-radius: 2px;
    background: var(--app-border);
    overflow: hidden;
}

.torrent-progress-fill {
    height: 100%;
    background: var(--tone);
    border-radius: inherit;
}
</style>
