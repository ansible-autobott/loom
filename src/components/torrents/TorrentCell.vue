<script setup lang="ts">
import { computed } from 'vue'
import { cellClass, cellText, type TextColumn } from '@/lib/cells'
import type { Torrent } from '@/lib/types'
import { usePrefsStore } from '@/stores/prefs'

// One column of a torrent as text, outside the grid's rows (TorrentStackedCell, TorrentDetail),
// by the rules of lib/cells. The columns drawn as elements (progress, labels, private) are
// TorrentRow's.
const props = defineProps<{ torrent: Torrent; column: TextColumn }>()

const prefs = usePrefsStore()

const text = computed(() => cellText(props.torrent, props.column, prefs.prefs.notation24h))
const textClass = computed(() =>
    cellClass(props.torrent, props.column, prefs.prefs.switchSpeedColors)
)
</script>

<template>
    <span class="cell-text" :class="textClass" :title="text">{{ text }}</span>
</template>
