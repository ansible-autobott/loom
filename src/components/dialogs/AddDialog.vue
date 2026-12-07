<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Dialog from 'primevue/dialog'
import FileUpload, { type FileUploadSelectEvent } from 'primevue/fileupload'
import Select from 'primevue/select'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import Textarea from 'primevue/textarea'
import { useToast } from 'primevue/usetoast'
import { useSession } from '@/composables/useSession'
import { useTorrentActions } from '@/composables/useTorrentActions'
import { useTorrentList } from '@/composables/useTorrentList'
import { fileToMetainfo, isTorrentFile, parseAddLines } from '@/lib/addInput'
import { countBy } from '@/lib/filters'
import { errorMessage } from '@/lib/errors'
import type { Priority } from '@/lib/types'
import { usePrefsStore } from '@/stores/prefs'
import LabelsInput from './LabelsInput.vue'
import PathInput from './PathInput.vue'

// `files` are the files the dialog opens with (from a drop); more can be chosen inside it.
const props = defineProps<{ files: File[] }>()
const emit = defineEmits<{ close: [] }>()

const { add } = useTorrentActions()
const { data: session } = useSession()
const { torrents } = useTorrentList()
const prefsStore = usePrefsStore()
const toast = useToast()

const files = ref<File[]>([...props.files])
const text = ref('')
const destination = ref('')
const labels = ref<string[]>([])
const start = ref(true)
const priority = ref<Priority>(0)

// The session may arrive after the dialog opens. It seeds the defaults once, and never over
// something the user has already changed.
let destinationEdited = false
let startEdited = false
let seeded = false
watch(
    session,
    (s) => {
        if (!s || seeded) return
        seeded = true
        if (!destinationEdited) destination.value = s.download_dir
        if (!startEdited) start.value = s.start_added_torrents
    },
    { immediate: true }
)

const markDestination = () => (destinationEdited = true)
const markStart = () => (startEdited = true)

const parsed = computed(() => parseAddLines(text.value))
const torrentFiles = computed(() => files.value.filter(isTorrentFile))
const otherFiles = computed(() => files.value.filter((f) => !isTorrentFile(f)))

const knownLabels = computed(() => countBy(torrents.value).labels.map(([l]) => l))
const pathSuggestions = computed(() => {
    const dirs = torrents.value.flatMap((t) => t.download_dir ?? [])
    return [...new Set([...prefsStore.prefs.commonPaths, ...dirs])]
})

const priorities = [
    { label: 'High', value: 1 },
    { label: 'Normal', value: 0 },
    { label: 'Low', value: -1 }
]

const canAdd = computed(
    () =>
        destination.value.trim() !== '' &&
        (parsed.value.valid.length > 0 || torrentFiles.value.length > 0)
)

function onSelect(e: FileUploadSelectEvent) {
    const have = new Set(files.value.map((f) => `${f.name}:${f.size}:${f.lastModified}`))
    const fresh = (e.files as File[]).filter(
        (f) => !have.has(`${f.name}:${f.size}:${f.lastModified}`)
    )
    files.value = [...files.value, ...fresh]
}

function removeFile(file: File) {
    files.value = files.value.filter((f) => f !== file)
}

// Each add reports its own result, so the dialog does not wait for the server.
const labelsInput = ref<InstanceType<typeof LabelsInput> | null>(null)

async function submit() {
    if (!canAdd.value) return
    labelsInput.value?.commit()
    const common = {
        download_dir: destination.value.trim(),
        labels: labels.value,
        paused: !start.value,
        bandwidth_priority: priority.value
    }
    let metainfos: string[]
    try {
        metainfos = await Promise.all(torrentFiles.value.map(fileToMetainfo))
    } catch (err) {
        toast.add({ severity: 'error', summary: errorMessage(err), life: 5000 })
        return
    }
    for (const filename of parsed.value.valid) add.mutate({ filename, ...common })
    for (const metainfo of metainfos) add.mutate({ metainfo, ...common })
    emit('close')
}
</script>

<template>
    <Dialog
        visible
        modal
        class="loom-dialog"
        header="Add torrents"
        :style="{ width: '36rem' }"
        :breakpoints="{ '768px': '100vw' }"
        @update:visible="emit('close')"
    >
        <Tabs value="file">
            <TabList>
                <Tab value="file">By file</Tab>
                <Tab value="url">By URL</Tab>
            </TabList>
            <TabPanels>
                <TabPanel value="file">
                    <FileUpload
                        mode="basic"
                        multiple
                        accept=".torrent"
                        custom-upload
                        choose-label="Choose .torrent files"
                        @select="onSelect"
                    />
                    <ul v-if="files.length" class="files">
                        <li v-for="(f, i) in files" :key="i" :class="{ bad: !isTorrentFile(f) }">
                            <span class="file-name">{{ f.name }}</span>
                            <span v-if="!isTorrentFile(f)" class="reason">Not a torrent file</span>
                            <Button
                                icon="pi pi-times"
                                severity="secondary"
                                text
                                rounded
                                size="small"
                                :aria-label="`Remove ${f.name}`"
                                @click="removeFile(f)"
                            />
                        </li>
                    </ul>
                </TabPanel>
                <TabPanel value="url">
                    <Textarea
                        v-model="text"
                        rows="5"
                        fluid
                        auto-resize
                        aria-label="Links"
                        placeholder="Magnet links, torrent URLs or info hashes, one per line"
                    />
                    <ul v-if="parsed.invalid.length" class="files">
                        <li v-for="line in parsed.invalid" :key="line" class="bad">
                            <span class="file-name">{{ line }}</span>
                            <span class="reason">Not a valid link or hash</span>
                        </li>
                    </ul>
                </TabPanel>
            </TabPanels>
        </Tabs>

        <div class="fields">
            <div class="field">
                <span>Destination</span>
                <PathInput
                    v-model="destination"
                    :suggestions="pathSuggestions"
                    @update:model-value="markDestination"
                />
            </div>
            <div class="field">
                <span>Labels</span>
                <LabelsInput ref="labelsInput" v-model="labels" :suggestions="knownLabels" />
            </div>
            <div class="field">
                <span>Bandwidth priority</span>
                <Select
                    v-model="priority"
                    :options="priorities"
                    option-label="label"
                    option-value="value"
                    fluid
                />
            </div>
            <div class="check">
                <Checkbox
                    v-model="start"
                    input-id="add-start"
                    binary
                    @update:model-value="markStart"
                />
                <label for="add-start">Start torrent</label>
            </div>
        </div>
        <template #footer>
            <Button label="Cancel" severity="secondary" text @click="emit('close')" />
            <Button label="Add" :disabled="!canAdd" @click="submit" />
        </template>
    </Dialog>
</template>

<style scoped lang="scss">
.files {
    margin: 0.75rem 0 0;
    padding: 0;
    list-style: none;
    font-size: 0.85rem;

    li {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
}

.file-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.bad {
    color: var(--p-red-500);
}

.fields {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    margin-top: 1rem;
}

.field {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    font-size: 0.85rem;
}

.check {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}
</style>
