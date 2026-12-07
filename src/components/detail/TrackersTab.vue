<script setup lang="ts">
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import Textarea from 'primevue/textarea'
import { useTorrentActions } from '@/composables/useTorrentActions'
import { trackerHost } from '@/lib/filters'
import { formatDate } from '@/lib/format'
import { formatTrackerList, parseTrackerList } from '@/lib/trackerList'
import type { Torrent, TrackerStat } from '@/lib/types'
import { usePrefsStore } from '@/stores/prefs'

const props = defineProps<{ torrent: Torrent }>()

const prefs = usePrefsStore()
const { setTorrent } = useTorrentActions()

const tiers = computed(() => {
    const byTier = new Map<number, TrackerStat[]>()
    for (const t of props.torrent.tracker_stats ?? []) {
        byTier.set(t.tier, [...(byTier.get(t.tier) ?? []), t])
    }
    return [...byTier.entries()].sort((a, b) => a[0] - b[0])
})

const time = (sec: number) => (sec > 0 ? formatDate(sec, prefs.prefs.notation24h) : '')
const count = (n: number) => (n < 0 ? '—' : String(n))
const lastAnnounce = (t: TrackerStat) =>
    [t.last_announce_result, time(t.last_announce_time)].filter(Boolean).join(' · ') || '—'
const nextAnnounce = (t: TrackerStat) => time(t.next_announce_time) || '—'

// While editing, the text is a local copy; polling replaces the torrent but never this ref.
const editing = ref(false)
const text = ref('')

function startEdit() {
    text.value = props.torrent.tracker_list ?? ''
    editing.value = true
}

function save() {
    const tracker_list = formatTrackerList(parseTrackerList(text.value))
    setTorrent.mutate({ ids: [props.torrent.id], args: { tracker_list } })
    editing.value = false
}
</script>

<template>
    <div v-if="editing" class="edit">
        <Textarea
            v-model="text"
            rows="10"
            auto-resize
            fluid
            aria-label="Tracker list"
            placeholder="One announce URL per line. A blank line starts a new tier."
        />
        <div class="actions">
            <Button
                label="Cancel"
                severity="secondary"
                size="small"
                data-testid="cancel-trackers"
                @click="editing = false"
            />
            <Button label="Save" size="small" data-testid="save-trackers" @click="save" />
        </div>
    </div>
    <template v-else>
        <div class="actions">
            <Button
                label="Edit trackers"
                icon="pi pi-pencil"
                severity="secondary"
                size="small"
                data-testid="edit-trackers"
                @click="startEdit"
            />
        </div>
        <p v-if="!tiers.length" class="empty">No trackers.</p>
        <section v-for="[tier, rows] in tiers" :key="tier" class="tier">
            <h3>Tier {{ tier + 1 }}</h3>
            <table>
                <thead>
                    <tr>
                        <th>Host</th>
                        <th>Last announce</th>
                        <th>Next announce</th>
                        <th class="num">Seeders</th>
                        <th class="num">Leechers</th>
                        <th class="num">Downloads</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="t in rows" :key="t.id">
                        <td class="host">{{ trackerHost(t.announce) || t.host }}</td>
                        <td>{{ lastAnnounce(t) }}</td>
                        <td>{{ nextAnnounce(t) }}</td>
                        <td class="num">{{ count(t.seeder_count) }}</td>
                        <td class="num">{{ count(t.leecher_count) }}</td>
                        <td class="num">{{ count(t.download_count) }}</td>
                    </tr>
                </tbody>
            </table>
        </section>
    </template>
</template>

<style scoped lang="scss">
.actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
}

.edit .actions {
    margin: 0.5rem 0 0;
}

.empty {
    padding: 1rem 0;
    text-align: center;
    color: var(--app-text-dim);
    font-size: 0.85rem;
}

.tier {
    overflow-x: auto;
    margin-bottom: 1rem;

    h3 {
        margin: 0 0 0.25rem;
        font-size: 0.85rem;
        color: var(--app-text-dim);
    }
}

table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.85rem;
}

th,
td {
    padding: 0.25rem 0.5rem;
    text-align: left;
}

.num {
    text-align: right;
    white-space: nowrap;
}

.host {
    overflow-wrap: anywhere;
}
</style>
