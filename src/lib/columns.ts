import type { Torrent } from './types'

export type ColumnId =
    | 'name'
    | 'progress'
    | 'eta'
    | 'download-speed'
    | 'upload-speed'
    | 'size'
    | 'downloaded'
    | 'uploaded'
    | 'downloading-from'
    | 'seeding-to'
    | 'added'
    | 'base-path'
    | 'comment'
    | 'created'
    | 'done'
    | 'error'
    | 'hash'
    | 'labels'
    | 'private'
    | 'queue'
    | 'ratio'
    | 'status'
    | 'trackers'
    | 'leechers'
    | 'seeders'
    | 'activity'
    | 'percent'

export interface ColumnDef {
    id: ColumnId
    label: string
    fields: string[]
    sortValue: (t: Torrent) => string | number
    align?: 'left' | 'right'
}

export const BASE_LIST_FIELDS: string[] = [
    'id',
    'name',
    'status',
    'error',
    'error_string',
    'percent_done',
    'rate_download',
    'rate_upload',
    'labels',
    'trackers',
    'bandwidth_priority',
    'download_dir',
    'hash_string',
    'queue_position'
]

const num = (key: keyof Torrent) => (t: Torrent) => (t[key] as number | undefined) ?? 0
const str = (key: keyof Torrent) => (t: Torrent) =>
    ((t[key] as string | undefined) ?? '').toLowerCase()

// Trackers report negative counts when unknown; ignore those.
const maxCount = (t: Torrent, key: 'seeder_count' | 'leecher_count') =>
    Math.max(0, ...(t.tracker_stats ?? []).map((s) => s[key] ?? 0))

const def = (
    id: ColumnId,
    label: string,
    fields: string[],
    sortValue: ColumnDef['sortValue'],
    align?: 'right'
): ColumnDef => ({ id, label, fields, sortValue, ...(align ? { align } : {}) })

export const COLUMNS: ColumnDef[] = [
    def('name', 'Name', ['name'], str('name')),
    def('progress', 'Progress', ['percent_done', 'status'], num('percent_done')),
    def(
        'eta',
        'ETA',
        ['eta'],
        (t) => {
            const eta = t.eta ?? 0
            return eta < 0 ? Number.MAX_SAFE_INTEGER : eta
        },
        'right'
    ),
    def('download-speed', 'Download Speed', ['rate_download'], num('rate_download'), 'right'),
    def('upload-speed', 'Upload Speed', ['rate_upload'], num('rate_upload'), 'right'),
    def('size', 'File Size', ['size_when_done'], num('size_when_done'), 'right'),
    def('downloaded', 'Downloaded', ['downloaded_ever'], num('downloaded_ever'), 'right'),
    def('uploaded', 'Uploaded', ['uploaded_ever'], num('uploaded_ever'), 'right'),
    def(
        'downloading-from',
        'Downloading from',
        ['peers_sending_to_us', 'peers_connected'],
        num('peers_sending_to_us'),
        'right'
    ),
    def(
        'seeding-to',
        'Seeding to',
        ['peers_getting_from_us', 'peers_connected'],
        num('peers_getting_from_us'),
        'right'
    ),
    def('added', 'Added', ['added_date'], num('added_date')),
    def('base-path', 'Base Path', ['download_dir'], str('download_dir')),
    def('comment', 'Comment', ['comment'], str('comment')),
    def('created', 'Creation Date', ['date_created'], num('date_created')),
    def('done', 'Done', ['done_date'], num('done_date')),
    def('error', 'Error', ['error_string'], str('error_string')),
    def('hash', 'Hash', ['hash_string'], str('hash_string')),
    def('labels', 'Labels', ['labels'], (t) => [...(t.labels ?? [])].sort().join(',')),
    def('private', 'Private', ['is_private'], (t) => (t.is_private ? 1 : 0)),
    def('queue', 'Queue Position', ['queue_position'], num('queue_position'), 'right'),
    def(
        'ratio',
        'Ratio',
        ['upload_ratio'],
        (t) => {
            const r = t.upload_ratio ?? 0
            return r < 0 ? -1 : r
        },
        'right'
    ),
    def('status', 'Status', ['status', 'error'], num('status')),
    def('trackers', 'Trackers', ['trackers'], (t) => {
        const first = t.trackers?.[0]
        return first ? first.sitename || first.announce || '' : ''
    }),
    def(
        'leechers',
        'Total Leechers',
        ['tracker_stats'],
        (t) => maxCount(t, 'leecher_count'),
        'right'
    ),
    def('seeders', 'Total Seeders', ['tracker_stats'], (t) => maxCount(t, 'seeder_count'), 'right'),
    def('activity', 'Activity', ['activity_date'], num('activity_date')),
    def('percent', 'Percent Complete', ['percent_done'], num('percent_done'), 'right')
]

// The columns whose table header shows a PrimeIcons icon in place of its label (LOOM-114). The
// label stays the column's name everywhere else: the header's tooltip, its accessible name, the
// settings and the config file.
export const HEADER_ICONS: Partial<Record<ColumnId, string>> = {
    'downloading-from': 'pi-cloud-download',
    'seeding-to': 'pi-cloud-upload',
    private: 'pi-lock',
    seeders: 'pi-user-plus',
    leechers: 'pi-user-minus',
    error: 'pi-exclamation-triangle',
    queue: 'pi-sort-numeric-down'
}

export function listFields(enabled: ColumnId[]): string[] {
    const fields = new Set(BASE_LIST_FIELDS)
    for (const c of COLUMNS) if (enabled.includes(c.id)) c.fields.forEach((f) => fields.add(f))
    return [...fields].sort()
}

export function columnByLabel(label: string): ColumnDef | undefined {
    return COLUMNS.find((c) => c.label === label)
}
