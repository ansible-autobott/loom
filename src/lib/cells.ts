import { COLUMNS, type ColumnId } from './columns'
import { trackerHost } from './filters'
import {
    formatBytes,
    formatDate,
    formatEta,
    formatPercent,
    formatRatio,
    formatSpeed
} from './format'
import { statusLabel } from './torrentStatus'
import type { Torrent } from './types'

// The text and class of a torrent table cell. Progress, labels and private are drawn as
// components, not text, and have neither.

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
export type TextColumn = Exclude<ColumnId, 'progress' | 'labels' | 'private'>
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

// The cell's text, dates in 24-hour notation when h24 is set; '' for a column drawn as a component.
export function cellText(t: Torrent, column: ColumnId, h24: boolean): string {
    const render = TEXT[column as TextColumn]
    return render ? render(t, h24) : ''
}

// The cell's classes. Only a moving transfer is coloured; swap (switchSpeedColors) trades the two
// colours.
export function cellClass(t: Torrent, column: ColumnId, swap: boolean): string[] {
    if (column === 'download-speed' && (t.rate_download ?? 0) > 0)
        return ['cell-data', swap ? 'speed-up' : 'speed-down']
    if (column === 'upload-speed' && (t.rate_upload ?? 0) > 0)
        return ['cell-data', swap ? 'speed-down' : 'speed-up']
    if (column === 'name') return ['cell-name']
    return DATA_COLUMNS.has(column) ? ['cell-data'] : []
}
