<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import Checkbox from 'primevue/checkbox'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import ToggleSwitch from 'primevue/toggleswitch'
import { useTorrentActions } from '@/composables/useTorrentActions'
import { formatBytes, formatDate, formatPercent, formatRatio } from '@/lib/format'
import type { Torrent, TorrentSetArgs } from '@/lib/types'
import { usePrefsStore } from '@/stores/prefs'

const props = defineProps<{ torrent: Torrent }>()

const { setTorrent } = useTorrentActions()
const prefs = usePrefsStore()

const MODES = [
    { label: 'Global', value: 0 },
    { label: 'Custom', value: 1 },
    { label: 'Unlimited', value: 2 }
]
const CUSTOM = 1

type NumberKey =
    'download_limit' | 'upload_limit' | 'peer_limit' | 'seed_ratio_limit' | 'seed_idle_limit'
interface Rule {
    min: number
    integer: boolean
}
const RULES: Record<NumberKey, Rule> = {
    download_limit: { min: 0, integer: true },
    upload_limit: { min: 0, integer: true },
    peer_limit: { min: 1, integer: true },
    seed_ratio_limit: { min: 0, integer: false },
    seed_idle_limit: { min: 0, integer: true }
}

// What the user is typing, by field. A field with a draft ignores the server value, so a poll
// cannot overwrite it; blur commits the draft and drops it.
const drafts = reactive<Partial<Record<NumberKey, string>>>({})

// A written value the daemon has not confirmed yet, by field. It is shown in place of the server
// value, so the control does not jump back to the old value while the write and the refetch run.
// It is cleared when the server catches up or the write settles (an error restores the server).
type SavedKey = keyof TorrentSetArgs & keyof Torrent
const pending = reactive<Partial<Record<SavedKey, unknown>>>({})

const current = <K extends SavedKey>(key: K) =>
    (key in pending ? pending[key] : props.torrent[key]) as Torrent[K]

watch(
    () => props.torrent,
    (torrent) => {
        for (const key of Object.keys(pending) as SavedKey[]) {
            if (torrent[key] === pending[key]) delete pending[key]
        }
    }
)

// The latest write of each field. Writes may overlap, and each one clears only its own entry:
// an earlier write settling must not drop a later value.
const writes: Partial<Record<SavedKey, number>> = {}
let nextToken = 0

function saveIfChanged<K extends SavedKey>(key: K, value: NonNullable<Torrent[K]>) {
    if (value === current(key)) return
    const token = ++nextToken
    writes[key] = token
    pending[key] = value
    setTorrent
        .mutateAsync({ ids: [props.torrent.id], args: { [key]: value } })
        // The hook already toasts the error; this only keeps the rejection from being unhandled.
        .catch(() => {})
        // mutateAsync settles after the hook's onSettled, which awaits the invalidation of
        // ['torrents']. That key is a prefix of this torrent's detail key, so the detail has been
        // refetched by then and the server value is what the control returns to.
        .finally(() => {
            if (writes[key] !== token) return
            delete writes[key]
            delete pending[key]
        })
}

const shown = (key: NumberKey) => drafts[key] ?? String(current(key) ?? '')

function commit(key: NumberKey) {
    const draft = drafts[key]
    delete drafts[key]
    if (draft === undefined || draft.trim() === '') return
    const value = Number(draft)
    const { min, integer } = RULES[key]
    if (!Number.isFinite(value) || value < min || (integer && !Number.isInteger(value))) return
    saveIfChanged(key, value)
}

const t = computed(() => props.torrent)
const date = (unix: number | undefined) => formatDate(unix ?? 0, prefs.prefs.notation24h) || '—'
const size = (bytes: number | undefined) => (bytes === undefined ? '—' : formatBytes(bytes))
const hasError = computed(() => (t.value.error ?? 0) !== 0)
</script>

<template>
    <div class="general">
        <section>
            <h3>Torrent</h3>
            <dl>
                <dt>Name</dt>
                <dd>{{ t.name }}</dd>
                <dt>Hash</dt>
                <dd class="mono">{{ t.hash_string }}</dd>
                <dt>Size</dt>
                <dd>{{ size(t.total_size) }}</dd>
                <dt>Progress</dt>
                <dd>{{ formatPercent(t.percent_done ?? 0) }} of {{ size(t.size_when_done) }}</dd>
                <dt>Added</dt>
                <dd>{{ date(t.added_date) }}</dd>
                <dt>Completed</dt>
                <dd>{{ date(t.done_date) }}</dd>
                <dt>Created</dt>
                <dd>{{ date(t.date_created) }}</dd>
                <dt>Creator</dt>
                <dd>{{ t.creator || '—' }}</dd>
                <dt>Comment</dt>
                <dd>{{ t.comment || '—' }}</dd>
                <dt>Private</dt>
                <dd>{{ t.is_private ? 'Yes' : 'No' }}</dd>
                <template v-if="hasError">
                    <dt>Error</dt>
                    <dd class="error">{{ t.error_string }}</dd>
                </template>
            </dl>
        </section>

        <section>
            <h3>Transfer</h3>
            <dl>
                <dt>Downloaded</dt>
                <dd>{{ size(t.downloaded_ever) }}</dd>
                <dt>Uploaded</dt>
                <dd>{{ size(t.uploaded_ever) }}</dd>
                <dt>Ratio</dt>
                <dd>{{ formatRatio(t.upload_ratio ?? -1) }}</dd>
                <dt>Peers connected</dt>
                <dd>{{ t.peers_connected ?? 0 }}</dd>
                <dt>Sending to us</dt>
                <dd>{{ t.peers_sending_to_us ?? 0 }}</dd>
                <dt>Getting from us</dt>
                <dd>{{ t.peers_getting_from_us ?? 0 }}</dd>
            </dl>
        </section>

        <section>
            <h3>General</h3>
            <dl>
                <dt>Location</dt>
                <dd class="mono">{{ t.download_dir }}</dd>
                <dt>Queue position</dt>
                <dd>{{ t.queue_position ?? '—' }}</dd>
                <dt>Labels</dt>
                <dd>{{ t.labels?.length ? t.labels.join(', ') : '—' }}</dd>
            </dl>
        </section>

        <section>
            <h3>Limits</h3>
            <div class="field">
                <Checkbox
                    input-id="limit-down-on"
                    binary
                    :model-value="current('download_limited') ?? false"
                    @update:model-value="saveIfChanged('download_limited', $event)"
                />
                <label for="limit-down-on">Limit download</label>
                <InputText
                    id="limit-down"
                    type="number"
                    size="small"
                    min="0"
                    :disabled="!current('download_limited')"
                    :model-value="shown('download_limit')"
                    @update:model-value="drafts.download_limit = String($event ?? '')"
                    @blur="commit('download_limit')"
                />
                <span class="unit">kB/s</span>
            </div>
            <div class="field">
                <Checkbox
                    input-id="limit-up-on"
                    binary
                    :model-value="current('upload_limited') ?? false"
                    @update:model-value="saveIfChanged('upload_limited', $event)"
                />
                <label for="limit-up-on">Limit upload</label>
                <InputText
                    id="limit-up"
                    type="number"
                    size="small"
                    min="0"
                    :disabled="!current('upload_limited')"
                    :model-value="shown('upload_limit')"
                    @update:model-value="drafts.upload_limit = String($event ?? '')"
                    @blur="commit('upload_limit')"
                />
                <span class="unit">kB/s</span>
            </div>
            <div class="field">
                <Checkbox
                    input-id="honor-session"
                    binary
                    :model-value="current('honors_session_limits') ?? false"
                    @update:model-value="saveIfChanged('honors_session_limits', $event)"
                />
                <label for="honor-session">Honor session limits</label>
            </div>
            <div class="field">
                <label for="peer-limit">Max peers</label>
                <InputText
                    id="peer-limit"
                    type="number"
                    size="small"
                    min="1"
                    step="1"
                    :model-value="shown('peer_limit')"
                    @update:model-value="drafts.peer_limit = String($event ?? '')"
                    @blur="commit('peer_limit')"
                />
            </div>
            <div class="field">
                <label for="ratio-mode">Seed ratio</label>
                <Select
                    input-id="ratio-mode"
                    size="small"
                    :options="MODES"
                    option-label="label"
                    option-value="value"
                    :model-value="current('seed_ratio_mode') ?? 0"
                    @update:model-value="saveIfChanged('seed_ratio_mode', $event)"
                />
                <InputText
                    id="ratio-limit"
                    type="number"
                    size="small"
                    min="0"
                    step="0.1"
                    :disabled="current('seed_ratio_mode') !== CUSTOM"
                    :model-value="shown('seed_ratio_limit')"
                    @update:model-value="drafts.seed_ratio_limit = String($event ?? '')"
                    @blur="commit('seed_ratio_limit')"
                />
            </div>
            <div class="field">
                <label for="idle-mode">Seed idle</label>
                <Select
                    input-id="idle-mode"
                    size="small"
                    :options="MODES"
                    option-label="label"
                    option-value="value"
                    :model-value="current('seed_idle_mode') ?? 0"
                    @update:model-value="saveIfChanged('seed_idle_mode', $event)"
                />
                <InputText
                    id="idle-limit"
                    type="number"
                    size="small"
                    min="0"
                    step="1"
                    :disabled="current('seed_idle_mode') !== CUSTOM"
                    :model-value="shown('seed_idle_limit')"
                    @update:model-value="drafts.seed_idle_limit = String($event ?? '')"
                    @blur="commit('seed_idle_limit')"
                />
                <span class="unit">minutes</span>
            </div>
            <div class="field">
                <ToggleSwitch
                    input-id="sequential"
                    :model-value="current('sequential_download') ?? false"
                    @update:model-value="saveIfChanged('sequential_download', $event)"
                />
                <label for="sequential">Sequential download</label>
            </div>
        </section>
    </div>
</template>

<style scoped lang="scss">
.general {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
    font-size: 0.85rem;
}

h3 {
    margin: 0 0 0.5rem;
    font-size: 0.75rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--app-text-dim);
}

dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 0.3rem 1rem;
    margin: 0;
}

dt {
    color: var(--app-text-dim);
}

dd {
    margin: 0;
    min-width: 0;
    overflow-wrap: anywhere;
    color: var(--app-text-primary);
}

.mono {
    font-family: var(--app-font-mono, monospace);
}

.error {
    color: var(--app-danger);
}

.field {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.6rem;

    :deep(input[type='number']) {
        width: 7rem;
    }
}

.unit {
    color: var(--app-text-dim);
}
</style>
