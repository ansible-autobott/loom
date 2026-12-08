<script setup lang="ts">
import { computed } from 'vue'
import ProgressBar from './ProgressBar.vue'
import { COLUMNS, type ColumnId } from '@/lib/columns'
import { trackerHost } from '@/lib/filters'
import {
    formatBytes,
    formatDate,
    formatEta,
    formatPercent,
    formatRatio,
    formatSpeed
} from '@/lib/format'
import { statusLabel } from '@/lib/torrentStatus'
import type { Torrent } from '@/lib/types'
import { usePrefsStore } from '@/stores/prefs'

const props = defineProps<{ torrent: Torrent; column: ColumnId }>()

const prefs = usePrefsStore()

const peers = (some?: number, connected?: number) => `${some ?? 0} of ${connected ?? 0}`
const DEFS = new Map(COLUMNS.map((c) => [c.id, c]))
const seeders = DEFS.get('seeders')!.sortValue
const leechers = DEFS.get('leechers')!.sortValue

function trackers(t: Torrent): string {
    const hosts = new Set((t.trackers ?? []).map((tr) => trackerHost(tr.announce)))
    hosts.delete('')
    return [...hosts].join(', ')
}

// Every column drawn as text; the type keeps it complete as columns are added.
type TextColumn = Exclude<ColumnId, 'progress' | 'labels' | 'private'>
const TEXT: Record<TextColumn, (t: Torrent, h24: boolean) => string> = {
    name: (t) => t.name ?? '',
    eta: (t) => formatEta(t.eta ?? -1),
    'download-speed': (t) => formatSpeed(t.rate_download ?? 0),
    'upload-speed': (t) => formatSpeed(t.rate_upload ?? 0),
    size: (t) => formatBytes(t.size_when_done ?? 0),
    downloaded: (t) => formatBytes(t.downloaded_ever ?? 0),
    uploaded: (t) => formatBytes(t.uploaded_ever ?? 0),
    'downloading-from': (t) => peers(t.peers_sending_to_us, t.peers_connected),
    'seeding-to': (t) => peers(t.peers_getting_from_us, t.peers_connected),
    added: (t, h24) => formatDate(t.added_date ?? 0, h24),
    created: (t, h24) => formatDate(t.date_created ?? 0, h24),
    done: (t, h24) => formatDate(t.done_date ?? 0, h24),
    activity: (t, h24) => formatDate(t.activity_date ?? 0, h24),
    'base-path': (t) => t.download_dir ?? '',
    comment: (t) => t.comment ?? '',
    error: (t) => t.error_string ?? '',
    hash: (t) => t.hash_string ?? '',
    queue: (t) => String(t.queue_position ?? ''),
    ratio: (t) => formatRatio(t.upload_ratio ?? -1),
    status: (t) => statusLabel(t),
    trackers,
    leechers: (t) => String(leechers(t)),
    seeders: (t) => String(seeders(t)),
    percent: (t) => formatPercent(t.percent_done ?? 0)
}

// Drawn as data, digits of one width: the dates, the hash and every right-aligned figure.
const DATA_COLUMNS = new Set<ColumnId>([
    'added',
    'created',
    'done',
    'activity',
    'hash',
    ...COLUMNS.filter((c) => c.align === 'right').map((c) => c.id)
])

const text = computed(() => {
    const render = TEXT[props.column as TextColumn]
    return render ? render(props.torrent, prefs.prefs.notation24h) : ''
})

// Only a moving transfer is coloured; switchSpeedColors trades the two colours.
const textClass = computed(() => {
    const { column, torrent } = props
    const swap = prefs.prefs.switchSpeedColors
    if (column === 'download-speed' && (torrent.rate_download ?? 0) > 0)
        return ['cell-data', swap ? 'speed-up' : 'speed-down']
    if (column === 'upload-speed' && (torrent.rate_upload ?? 0) > 0)
        return ['cell-data', swap ? 'speed-down' : 'speed-up']
    if (column === 'name') return ['cell-name']
    return DATA_COLUMNS.has(column) ? ['cell-data'] : []
})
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
