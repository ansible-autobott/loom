<script setup lang="ts">
import { computed, toRef } from 'vue'
import Dialog from 'primevue/dialog'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import ProgressBar from '@/components/torrents/ProgressBar.vue'
import { useBackButtonClose } from '@/composables/useBackButtonClose'
import { useBreakpoints } from '@/composables/useBreakpoints'
import { useTorrentDetail } from '@/composables/useTorrentDetail'
import { errorMessage } from '@/lib/errors'
import type { TorrentId } from '@/lib/types'
import FilesTab from './FilesTab.vue'
import GeneralTab from './GeneralTab.vue'
import PeersTab from './PeersTab.vue'
import TrackersTab from './TrackersTab.vue'

const props = defineProps<{ id: TorrentId | null }>()
const emit = defineEmits<{ close: [] }>()

const { torrent, error, isLoading, isSuccess } = useTorrentDetail(toRef(props, 'id'))
const { isMobile } = useBreakpoints()

// The dialog is mounted only while open, so it is open for as long as it exists.
useBackButtonClose(
    computed(() => true),
    () => emit('close'),
    isMobile
)
</script>

<template>
    <Dialog
        visible
        modal
        close-on-escape
        class="loom-dialog"
        :style="{ width: '48rem' }"
        :breakpoints="{ '768px': '100vw' }"
        @update:visible="emit('close')"
    >
        <template #header>
            <div v-if="torrent" class="head">
                <h2 class="name">{{ torrent.name }}</h2>
                <ProgressBar :torrent="torrent" />
            </div>
            <span v-else class="name">Torrent</span>
        </template>

        <p v-if="!torrent && error" class="state error" role="alert">{{ errorMessage(error) }}</p>
        <div v-else-if="isLoading" class="state" role="status">
            <i class="pi pi-spin pi-spinner" aria-hidden="true" />
            <span>Loading…</span>
        </div>
        <p v-else-if="!torrent && isSuccess" class="state">This torrent no longer exists.</p>
        <Tabs v-else-if="torrent" value="general" lazy>
            <TabList>
                <Tab value="general">General</Tab>
                <Tab value="files">Files</Tab>
                <Tab value="peers">Peers</Tab>
                <Tab value="trackers">Trackers</Tab>
            </TabList>
            <TabPanels>
                <TabPanel value="general"><GeneralTab :torrent="torrent" /></TabPanel>
                <TabPanel value="files"><FilesTab :torrent="torrent" /></TabPanel>
                <TabPanel value="peers"><PeersTab :torrent="torrent" /></TabPanel>
                <TabPanel value="trackers"><TrackersTab :torrent="torrent" /></TabPanel>
            </TabPanels>
        </Tabs>
    </Dialog>
</template>

<style scoped lang="scss">
.head {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-width: 0;
    flex: 1;
}

.name {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    overflow-wrap: anywhere;
}

.state {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding: 1rem 0;
    color: var(--app-text-dim);
    font-size: 0.85rem;
}

.state.error {
    color: var(--app-danger);
}
</style>
