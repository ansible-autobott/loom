<script setup lang="ts">
import { computed, ref } from 'vue'
import AddButton from '@/components/topbar/AddButton.vue'
import SettingsLink from '@/components/topbar/SettingsLink.vue'
import SortControl from '@/components/topbar/SortControl.vue'
import SpeedReadout from '@/components/topbar/SpeedReadout.vue'
import TorrentSearch from '@/components/topbar/TorrentSearch.vue'
import StatusFilters from '@/components/rail/StatusFilters.vue'
import TorrentTable from '@/components/torrents/TorrentTable.vue'
import { useTorrentList } from '@/composables/useTorrentList'
import { countBy, filterTorrents } from '@/lib/filters'
import type { TorrentId } from '@/lib/types'
import { useListViewStore } from '@/stores/listView'

// The torrent list: the table, its controls in the top bar and its filters in the rail. The table
// sorts what it is given, so it gets the filtered list as it is. A failed load needs nothing here:
// the shell shows the connection banner.
const { torrents, isLoading } = useTorrentList()
const listView = useListViewStore()

const shown = computed(() => filterTorrents(torrents.value, listView.filters))
// Over the whole list, so each filter's count holds whatever else is filtered.
const counts = computed(() => countBy(torrents.value))

// Which dialog is open, and what it acts on. The dialogs come in later tasks.
type DialogName = 'add' | 'remove' | 'labels' | 'location' | 'detail'
const openDialog = ref<DialogName | null>(null)
const detailId = ref<TorrentId | null>(null)
const addFiles = ref<File[]>([])

function openAdd() {
    addFiles.value = []
    openDialog.value = 'add'
}

function openDetail(id: TorrentId) {
    detailId.value = id
    openDialog.value = 'detail'
}
</script>

<template>
    <Teleport to="#topbar-left" defer>
        <AddButton @add="openAdd" />
        <SortControl />
    </Teleport>
    <Teleport to="#topbar-center" defer>
        <TorrentSearch />
    </Teleport>
    <Teleport to="#topbar-right" defer>
        <SpeedReadout />
        <SettingsLink />
    </Teleport>
    <Teleport to="#rail" defer>
        <StatusFilters :counts="counts.status" />
    </Teleport>

    <div class="torrents-view">
        <h1 class="visually-hidden">Torrents</h1>
        <div v-if="isLoading" class="torrents-loading" role="status">
            <i class="pi pi-spin pi-spinner" aria-hidden="true" />
            <span>Loading torrents…</span>
        </div>
        <TorrentTable v-else :torrents="shown" @open="openDetail" />
    </div>
</template>

<style scoped lang="scss">
// A bounded column the table fills: its DataTable scrolls itself (scrollHeight="flex").
.torrents-view {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
}

.torrents-loading {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    color: var(--app-text-dim);
    font-size: 0.85rem;
}

.visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
}
</style>
