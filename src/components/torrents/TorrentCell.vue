<script setup lang="ts">
import { computed } from 'vue'
import ProgressBar from './ProgressBar.vue'
import { cellClass, cellText } from '@/lib/cells'
import type { ColumnId } from '@/lib/columns'
import type { Torrent } from '@/lib/types'
import { usePrefsStore } from '@/stores/prefs'

const props = defineProps<{ torrent: Torrent; column: ColumnId }>()

const prefs = usePrefsStore()

// The text and class rules live in lib/cells.
const text = computed(() => cellText(props.torrent, props.column, prefs.prefs.notation24h))
const textClass = computed(() =>
    cellClass(props.torrent, props.column, prefs.prefs.switchSpeedColors)
)
</script>

<template>
    <ProgressBar v-if="column === 'progress'" :torrent="torrent" compact />
    <span v-else-if="column === 'labels'" class="cell-labels">
        <span v-for="label in torrent.labels ?? []" :key="label" class="cell-chip">{{
            label
        }}</span>
    </span>
    <span v-else-if="column === 'private'" class="cell-private">
        <i v-if="torrent.is_private" class="pi pi-lock" role="img" aria-label="Private" />
    </span>
    <span v-else class="cell-text" :class="textClass" :title="text">{{ text }}</span>
</template>
