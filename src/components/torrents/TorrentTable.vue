<script setup lang="ts">
import { computed, watch } from 'vue'
import TorrentGrid from './TorrentGrid.vue'
import { useBreakpoints } from '@/composables/useBreakpoints'
import { sortTorrents } from '@/lib/filters'
import type { Torrent, TorrentId } from '@/lib/types'
import { useListViewStore } from '@/stores/listView'
import { usePrefsStore } from '@/stores/prefs'

// The torrent list as a table: the torrents in the prefs' order, drawn by TorrentGrid, which
// handles the header, the selection and the keys.
const props = defineProps<{ torrents: Torrent[] }>()
// `via` tells the view what opened the torrent: Enter moves focus to its detail, a click leaves
// focus in the table.
const emit = defineEmits<{
    open: [id: TorrentId, via: 'keyboard' | 'pointer']
    context: [event: MouseEvent | TouchEvent]
}>()

const prefsStore = usePrefsStore()
const listView = useListViewStore()
const { isMobile } = useBreakpoints()

const rows = computed(() =>
    sortTorrents(props.torrents, prefsStore.prefs.sortColumn, prefsStore.prefs.sortDirection)
)

// A torrent that has left the list leaves the selection too.
watch(
    () => props.torrents,
    (list) => listView.pruneSelection(list.map((t) => t.id)),
    { immediate: true }
)
</script>

<template>
    <div class="torrent-table" :class="{ stacked: isMobile }">
        <TorrentGrid
            :rows="rows"
            @open="(id, via) => emit('open', id, via)"
            @context="emit('context', $event)"
        />
    </div>
</template>

<style lang="scss">
@use '@/assets/torrent-table';
</style>
