<script setup lang="ts">
import ProgressBar from './ProgressBar.vue'
import TorrentCell from './TorrentCell.vue'
import { formatEta } from '@/lib/format'
import type { Torrent } from '@/lib/types'

// A phone's row, drawn as a card: the name over the progress, the speeds and the ETA.
defineProps<{ torrent: Torrent }>()

// An unknown ETA (or none, once done) leaves no empty clock behind.
const hasEta = (t: Torrent) => formatEta(t.eta ?? -1) !== ''
</script>

<template>
    <div class="stacked">
        <div class="stacked-name">
            <TorrentCell :torrent="torrent" column="name" />
        </div>
        <div class="stacked-line">
            <ProgressBar class="stacked-progress" :torrent="torrent" />
            <span class="stacked-figures">
                <span class="stacked-figure">
                    <i class="pi pi-arrow-down" role="img" aria-label="Download speed" />
                    <TorrentCell :torrent="torrent" column="download-speed" />
                </span>
                <span class="stacked-figure">
                    <i class="pi pi-arrow-up" role="img" aria-label="Upload speed" />
                    <TorrentCell :torrent="torrent" column="upload-speed" />
                </span>
                <span v-if="hasEta(torrent)" class="stacked-figure">
                    <i class="pi pi-clock" role="img" aria-label="ETA" />
                    <TorrentCell :torrent="torrent" column="eta" />
                </span>
            </span>
        </div>
    </div>
</template>

<style scoped lang="scss">
@use '@/assets/list-row' as lr;

.stacked {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 0.35rem;
    min-width: 0;
}

.stacked-name {
    display: flex;
    min-width: 0;
}

.stacked-line {
    display: flex;
    align-items: flex-end;
    gap: 0.75rem;
    min-width: 0;
}

.stacked-progress {
    flex: 1;
}

.stacked-figures {
    display: flex;
    gap: 0.6rem;
    flex-shrink: 0;
}

// The figures and the bar's percent a step under the name's size: at the full size the figures
// would squeeze the bar on a narrow phone, and its status would be cut short.
.stacked-figures,
.stacked-progress :deep(.torrent-progress-percent) {
    font-size: lr.$text-size-compact;
}

.stacked-figure {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;

    .pi {
        font-size: 0.6rem;
        color: var(--app-dim-text);
    }
}
</style>
