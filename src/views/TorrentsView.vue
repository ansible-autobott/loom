<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AddButton from '@/components/topbar/AddButton.vue'
import SettingsLink from '@/components/topbar/SettingsLink.vue'
import SpeedReadout from '@/components/topbar/SpeedReadout.vue'
import TorrentSearch from '@/components/topbar/TorrentSearch.vue'
import LabelFilters from '@/components/rail/LabelFilters.vue'
import PriorityFilters from '@/components/rail/PriorityFilters.vue'
import RailStats from '@/components/rail/RailStats.vue'
import StatusFilters from '@/components/rail/StatusFilters.vue'
import TrackerFilters from '@/components/rail/TrackerFilters.vue'
import TorrentDetailPanel from '@/components/detail/TorrentDetailPanel.vue'
import AddDialog from '@/components/dialogs/AddDialog.vue'
import LabelsDialog from '@/components/dialogs/LabelsDialog.vue'
import LocationDialog from '@/components/dialogs/LocationDialog.vue'
import RemoveDialog from '@/components/dialogs/RemoveDialog.vue'
import SortControl from '@/components/torrents/SortControl.vue'
import TorrentContextMenu from '@/components/torrents/TorrentContextMenu.vue'
import TorrentDropzone from '@/components/torrents/TorrentDropzone.vue'
import TorrentTable from '@/components/torrents/TorrentTable.vue'
import { useBreakpoints } from '@/composables/useBreakpoints'
import { useConnection } from '@/composables/useConnection'
import { useSpeedHistory } from '@/composables/useSpeedHistory'
import { useTorrentList } from '@/composables/useTorrentList'
import { errorMessage } from '@/lib/errors'
import { countBy, filterTorrents } from '@/lib/filters'
import type { TorrentId } from '@/lib/types'
import { useListViewStore } from '@/stores/listView'

// The torrent list: the table, its controls in the top bar and its filters in the rail. The table
// sorts what it is given, so it gets the filtered list as it is. Once a list has loaded, a failed
// poll needs nothing here (the shell shows the connection banner); before that, the view says why.
const { torrents, loaded, sessionGeneration } = useTorrentList()
// The settled error, steady while a retry runs: no swap between the spinner and the message.
const { error: loadError } = useConnection()
const listView = useListViewStore()
const { isMobile } = useBreakpoints()
// Recorded here, not in the graph: the phone drawer unmounts the rail when it closes.
useSpeedHistory()

const shown = computed(() => filterTorrents(torrents.value, listView.filters))
// Over the whole list, so each filter's count holds whatever else is filtered.
const counts = computed(() => countBy(torrents.value))

// Which dialog is open, and what it acts on.
type DialogName = 'add' | 'remove' | 'labels' | 'location'
const openDialog = ref<DialogName | null>(null)
const addFiles = ref<File[]>([])

function openAdd() {
    addFiles.value = []
    openDialog.value = 'add'
}

function openAddWith(files: File[]) {
    addFiles.value = files
    openDialog.value = 'add'
}

const menu = ref<InstanceType<typeof TorrentContextMenu> | null>(null)
// Every action takes the selected torrents of the filtered list, never a hidden one.
const selectedTorrents = computed(() => {
    const ids = new Set(listView.selectedIds(shown.value))
    return shown.value.filter((t) => ids.has(t.id))
})
const selectedIds = computed(() => selectedTorrents.value.map((t) => t.id))

function closeDialog() {
    openDialog.value = null
}

// The detail panel's torrent, null while it is closed. It is no dialog: Remove, Labels and
// Location open over it.
const detailId = ref<TorrentId | null>(null)
const panel = ref<InstanceType<typeof TorrentDetailPanel> | null>(null)
// The last element focused in the list, which focus goes back to when the panel closes, and the
// list it is in.
let listFocus: HTMLElement | null = null
let list: HTMLElement | null = null

function onListFocus(e: FocusEvent) {
    listFocus = e.target instanceof HTMLElement ? e.target : null
    list = e.currentTarget instanceof HTMLElement ? e.currentTarget : null
}

// Where focus goes back to: the element it came from, or, once that is gone (a header cell the
// phone's layout drops), the table's grid, which holds the focus for its rows.
function listReturn(): HTMLElement | null {
    if (listFocus?.isConnected) return listFocus
    return list?.querySelector<HTMLElement>('[role="grid"]') ?? null
}

// Opened by keyboard or the menu (whose focus goes as it closes), focus moves to the panel's
// heading; opened by a click, it stays in the table.
async function openDetail(id: TorrentId, via: 'keyboard' | 'pointer') {
    detailId.value = id
    if (via === 'pointer') return
    await nextTick()
    panel.value?.focusHeading()
}

// Focus in the panel goes back to the list on close, and so does focus the panel took with it: a
// phone's sheet has slid out, its focused element gone, before it reports its close. A closed panel
// has nothing to close and takes no focus anywhere.
function closeDetail() {
    if (detailId.value === null) return
    const active = document.activeElement
    const inPanel = active?.closest('.detail-panel') != null
    const lost = active === null || active === document.body
    if (inPanel || lost) listReturn()?.focus()
    stopFollowing()
    detailId.value = null
}

// The panel follows the selection: one selected row is the torrent to show; with none or several
// it keeps its own. A filter that hides the row leaves none selected.
const soleSelectedId = computed(() =>
    selectedIds.value.length === 1 ? selectedIds.value[0] : null
)

// It follows once the selection has rested this long (LOOM-140): the panel fetches its torrent, and
// an arrow key held down the list selects row after row. A click waits the same, as the watch
// cannot tell the two apart. A panel closed during the pause stays closed when it ends.
const DETAIL_FOLLOW_MS = 150
let followTimer: ReturnType<typeof setTimeout> | undefined

function stopFollowing() {
    clearTimeout(followTimer)
}

watch(soleSelectedId, (id) => {
    stopFollowing()
    if (id === null || detailId.value === null) return
    followTimer = setTimeout(() => {
        if (detailId.value !== null) detailId.value = id
    }, DETAIL_FOLLOW_MS)
})

// A torrent the daemon no longer has closes its panel; one the filters hide does not.
const detailGone = computed(
    () => detailId.value !== null && !torrents.value.some((t) => t.id === detailId.value)
)
watch(detailGone, (gone) => {
    if (gone) closeDetail()
})

// After a daemon restart the ids may name other torrents: nothing chosen by id may stay chosen.
// Add acts on no torrent, so it stays open.
watch(sessionGeneration, () => {
    listView.clearSelection()
    closeDetail()
    if (openDialog.value !== 'add') openDialog.value = null
})

// A form field takes its own keys.
const FIELD = 'input, textarea, select, [contenteditable]'

// Delete removes the selection, unless the key belongs to a field, a dialog or the panel.
function onDelete(e: KeyboardEvent) {
    if (e.key !== 'Delete' || openDialog.value !== null) return
    const target = e.target
    if (target instanceof Element && target.closest(`${FIELD}, .p-dialog, .detail-panel`)) return
    if (selectedIds.value.length === 0) return
    openDialog.value = 'remove'
}

// Escape clears the selection and closes the panel, unless a field, a dialog, a sheet (which closes
// itself), the menu or a component has handled it. It listens on the window, so it works wherever
// focus is. The table's grid leaves Escape alone.
function onEscape(e: KeyboardEvent) {
    if (e.key !== 'Escape' || openDialog.value !== null || e.defaultPrevented) return
    const target = e.target instanceof Element ? e.target : null
    if (target?.closest(`${FIELD}, .p-dialog, .p-drawer, .p-contextmenu`)) return
    listView.clearSelection()
    closeDetail()
}

onMounted(() => {
    window.addEventListener('keydown', onDelete)
    window.addEventListener('keydown', onEscape)
})
onBeforeUnmount(() => {
    window.removeEventListener('keydown', onDelete)
    window.removeEventListener('keydown', onEscape)
    stopFollowing()
})
</script>

<template>
    <Teleport to="#topbar-left" defer>
        <AddButton @add="openAdd" />
    </Teleport>
    <Teleport to="#topbar-center" defer>
        <TorrentSearch :compact="isMobile" />
    </Teleport>
    <Teleport to="#topbar-right" defer>
        <SpeedReadout :speeds="!isMobile" />
        <SettingsLink />
    </Teleport>
    <Teleport to="#rail" defer>
        <RailStats />
        <div v-if="isMobile" class="rail-phone-controls">
            <SortControl />
        </div>
        <StatusFilters :counts="counts.status" />
        <PriorityFilters :counts="counts" />
        <LabelFilters :counts="counts" />
        <TrackerFilters :counts="counts" />
    </Teleport>

    <div class="torrents-view">
        <h1 class="visually-hidden">Torrents</h1>
        <div v-if="!loaded && loadError" class="torrents-state torrents-error" role="alert">
            <i class="pi pi-exclamation-triangle" aria-hidden="true" />
            <span>{{ errorMessage(loadError) }} Retrying…</span>
        </div>
        <div v-else-if="!loaded" class="torrents-state torrents-loading" role="status">
            <i class="pi pi-spin pi-spinner" aria-hidden="true" />
            <span>Loading torrents…</span>
        </div>
        <div v-else class="torrents-body">
            <TorrentDropzone @drop="openAddWith" @focusin="onListFocus">
                <TorrentTable
                    :torrents="shown"
                    @open="openDetail"
                    @context="(e) => menu?.show(e)"
                />
            </TorrentDropzone>
            <TorrentDetailPanel
                v-if="detailId !== null"
                :id="detailId"
                ref="panel"
                @close="closeDetail"
            />
        </div>
        <TorrentContextMenu
            ref="menu"
            :torrents="shown"
            @remove="openDialog = 'remove'"
            @labels="openDialog = 'labels'"
            @location="openDialog = 'location'"
            @details="(id) => openDetail(id, 'keyboard')"
        />
        <AddDialog v-if="openDialog === 'add'" :files="addFiles" @close="closeDialog" />
        <RemoveDialog v-if="openDialog === 'remove'" :ids="selectedIds" @close="closeDialog" />
        <LabelsDialog
            v-if="openDialog === 'labels'"
            :selected="selectedTorrents"
            :all="torrents"
            @close="closeDialog"
        />
        <LocationDialog
            v-if="openDialog === 'location'"
            :selected="selectedTorrents"
            :all="torrents"
            @close="closeDialog"
        />
    </div>
</template>

<style scoped lang="scss">
@use '@/assets/rail';

// What a phone's bar has no room for. It sits under the stats panel and scrolls with the
// filters; the sheet runs edge to edge, so it keeps the rail rows' inset.
.rail-phone-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    padding: 0.75rem rail.$row-inset;
}

// A bounded column the table fills: its grid scrolls itself, drawing only the rows in view.
.torrents-view {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
}

// The table beside the detail panel, which narrows it.
.torrents-body {
    display: flex;
    flex: 1;
    min-height: 0;
}

// The loading and error text sit on the background (.main-content), not the surface: the secondary
// text there is 6.39:1 light, 8.18:1 dark; the danger text 4.69:1 light, 6.11:1 dark.
.torrents-state {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding: 1rem;
    color: var(--app-text-secondary);
    text-align: center;
    font-size: 0.85rem;
}

.torrents-error {
    color: var(--app-danger-text);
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
