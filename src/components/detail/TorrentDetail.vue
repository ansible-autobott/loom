<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import ProgressBar from '@/components/torrents/ProgressBar.vue'
import TorrentCell from '@/components/torrents/TorrentCell.vue'
import { useTorrentDetail } from '@/composables/useTorrentDetail'
import { useTorrentList } from '@/composables/useTorrentList'
import { errorMessage } from '@/lib/errors'
import type { TorrentId } from '@/lib/types'
import FilesTab from './FilesTab.vue'
import GeneralTab from './GeneralTab.vue'
import PeersTab from './PeersTab.vue'
import TrackersTab from './TrackersTab.vue'

// One torrent's detail: a header and the tabs. The header (name, progress, status, speeds) is the
// list row's, which the list poll always carries (BASE_LIST_FIELDS), so it is there at once and
// follows a change of id at once; the tabs read the detail query.
const props = defineProps<{ id: TorrentId }>()

const { torrents } = useTorrentList()
const row = computed(() => torrents.value.find((t) => t.id === props.id))
const { torrent, error, isLoading, isSuccess } = useTorrentDetail(toRef(props, 'id'))

// The open tab is kept while the torrent changes, though the tabs give way to the spinner while a
// new torrent loads. Each tab's body is keyed by the id, so its own state (an open edit) is the
// torrent's and goes with it.
const tab = ref<string | number>('general')

const heading = ref<HTMLElement | null>(null)

defineExpose({ focusHeading: () => heading.value?.focus() })
</script>

<template>
    <div class="torrent-detail">
        <header class="head">
            <div class="title">
                <h2 ref="heading" class="name" tabindex="-1">{{ row?.name ?? 'Torrent' }}</h2>
                <slot name="actions" />
            </div>
            <!-- The bar beside the speeds, as a phone's card has them, in the table's colours. -->
            <div v-if="row" class="line">
                <ProgressBar class="progress" :torrent="row" />
                <span class="figures">
                    <span class="figure">
                        <i class="pi pi-arrow-down" role="img" aria-label="Download speed" />
                        <TorrentCell :torrent="row" column="download-speed" />
                    </span>
                    <span class="figure">
                        <i class="pi pi-arrow-up" role="img" aria-label="Upload speed" />
                        <TorrentCell :torrent="row" column="upload-speed" />
                    </span>
                </span>
            </div>
        </header>

        <div class="body">
            <p v-if="!torrent && error" class="state error" role="alert">
                {{ errorMessage(error) }}
            </p>
            <div v-else-if="isLoading" class="state" role="status">
                <i class="pi pi-spin pi-spinner" aria-hidden="true" />
                <span>Loading…</span>
            </div>
            <p v-else-if="!torrent && isSuccess" class="state">This torrent no longer exists.</p>
            <Tabs v-else-if="torrent" v-model:value="tab" lazy>
                <TabList>
                    <Tab value="general">General</Tab>
                    <Tab value="files">Files</Tab>
                    <Tab value="peers">Peers</Tab>
                    <Tab value="trackers">Trackers</Tab>
                </TabList>
                <TabPanels>
                    <TabPanel value="general"><GeneralTab :key="id" :torrent="torrent" /></TabPanel>
                    <TabPanel value="files"><FilesTab :key="id" :torrent="torrent" /></TabPanel>
                    <TabPanel value="peers"><PeersTab :key="id" :torrent="torrent" /></TabPanel>
                    <TabPanel value="trackers">
                        <TrackersTab :key="id" :torrent="torrent" />
                    </TabPanel>
                </TabPanels>
            </Tabs>
        </div>
    </div>
</template>

<style scoped lang="scss">
/* A column its holder bounds: the header stays, the body scrolls. */
.torrent-detail {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
}

.head {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 1rem 1rem 0.75rem;
}

.title {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
}

.name {
    flex: 1;
    min-width: 0;
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    overflow-wrap: anywhere;
    outline: none;

    /* The heading takes focus when the panel opens by keyboard or the menu:
       the app's focus ring. */
    &:focus-visible {
        box-shadow: 0 0 0 3px var(--app-focus-ring);
    }
}

.line {
    display: flex;
    align-items: flex-end;
    gap: 0.75rem;
    min-width: 0;
}

.progress {
    flex: 1;
}

.figures {
    display: flex;
    gap: 0.6rem;
    flex-shrink: 0;
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}

.figure {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;

    .pi {
        font-size: 0.6rem;
        color: var(--app-dim-text);
    }
}

.body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 0 1rem 1rem;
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
