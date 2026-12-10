import { describe, it, expect } from 'vitest'
import { cellClass, cellText } from '../cells'
import type { ColumnId } from '../columns'
import { formatDate } from '../format'
import { TorrentStatus, type Torrent, type TrackerStat } from '../types'

const T: Torrent = {
    id: 7,
    name: 'Some.Linux.iso',
    status: TorrentStatus.Download,
    percent_done: 0.425,
    rate_download: 1_500_000,
    rate_upload: 0,
    eta: 3700,
    size_when_done: 2_500_000_000,
    downloaded_ever: 1_000_000_000,
    uploaded_ever: 0,
    peers_connected: 12,
    peers_sending_to_us: 5,
    peers_getting_from_us: 2,
    added_date: 1_700_000_000,
    date_created: 1_600_000_000,
    activity_date: 1_710_000_000,
    upload_ratio: 1.5,
    labels: ['linux', 'iso'],
    is_private: true,
    hash_string: 'abc123',
    download_dir: '/data/iso',
    comment: 'Fresh build',
    error_string: 'Tracker gone',
    queue_position: 4,
    trackers: [
        {
            announce: 'https://tracker.example.org/announce',
            id: 0,
            scrape: '',
            sitename: '',
            tier: 0
        },
        { announce: 'udp://tracker.example.org:6969', id: 1, scrape: '', sitename: '', tier: 1 },
        { announce: 'http://other.net/a', id: 2, scrape: '', sitename: '', tier: 2 }
    ],
    tracker_stats: [
        { seeder_count: 40, leecher_count: -1 },
        { seeder_count: 7, leecher_count: 3 }
    ] as TrackerStat[]
}

// A torrent with only its id: every column falls back to its empty or zero text.
const BARE: Torrent = { id: 1 }

describe('cellText', () => {
    const cases: [ColumnId, string, string][] = [
        ['name', 'Some.Linux.iso', ''],
        ['eta', '1h 1m', ''],
        ['download-speed', '1.5 MB/s', '0 kB/s'],
        ['upload-speed', '0 kB/s', '0 kB/s'],
        ['size', '2.50 GB', '0 B'],
        ['downloaded', '1.00 GB', '0 B'],
        ['uploaded', '0 B', '0 B'],
        ['downloading-from', '5 of 12', '0 of 0'],
        ['seeding-to', '2 of 12', '0 of 0'],
        ['base-path', '/data/iso', ''],
        ['comment', 'Fresh build', ''],
        ['error', 'Tracker gone', ''],
        ['hash', 'abc123', ''],
        ['queue', '4', ''],
        ['ratio', '1.50', '—'],
        ['status', 'Downloading', ''],
        ['trackers', 'example.org, other.net', ''],
        ['seeders', '40', '0'],
        ['leechers', '3', '0'],
        ['percent', '42.5%', '0.0%']
    ]
    it.each(cases)('%s reads %j, and %j with no data', (column, full, bare) => {
        expect(cellText(T, column, true)).toBe(full)
        expect(cellText(BARE, column, true)).toBe(bare)
    })

    const dates: [ColumnId, number | undefined][] = [
        ['added', T.added_date],
        ['created', T.date_created],
        ['done', T.done_date],
        ['activity', T.activity_date]
    ]
    it.each(dates)('%s follows the 24-hour pref', (column, seconds) => {
        expect(cellText(T, column, true)).toBe(formatDate(seconds ?? 0, true))
        expect(cellText(T, column, false)).toBe(formatDate(seconds ?? 0, false))
    })

    it.each<ColumnId>(['added', 'created', 'done', 'activity'])('leaves an unset %s empty', (c) => {
        expect(cellText(BARE, c, true)).toBe('')
    })

    it('lists each tracker host once, skipping an announce with no host', () => {
        const trackers = [
            { announce: 'not a url', id: 0, scrape: '', sitename: '', tier: 0 },
            { announce: 'udp://tracker.example.com:80', id: 1, scrape: '', sitename: '', tier: 0 },
            { announce: 'https://example.com/x', id: 2, scrape: '', sitename: '', tier: 0 }
        ]
        expect(cellText({ id: 1, trackers }, 'trackers', true)).toBe('example.com')
    })

    // These columns are drawn as components, not text.
    it.each<ColumnId>(['progress', 'labels', 'private'])('%s has no text', (column) => {
        expect(cellText(T, column, true)).toBe('')
    })
})

describe('cellClass', () => {
    const moving: Torrent = { ...T, rate_download: 10, rate_upload: 20 }
    const still: Torrent = { ...T, rate_download: 0, rate_upload: 0 }

    const speeds: [ColumnId, boolean, string[]][] = [
        ['download-speed', false, ['cell-data', 'speed-down']],
        ['download-speed', true, ['cell-data', 'speed-up']],
        ['upload-speed', false, ['cell-data', 'speed-up']],
        ['upload-speed', true, ['cell-data', 'speed-down']]
    ]
    it.each(speeds)('colours a moving %s (swap %s) as %j', (column, swap, classes) => {
        expect(cellClass(moving, column, swap)).toEqual(classes)
    })

    it.each<ColumnId>(['download-speed', 'upload-speed'])(
        'does not colour a still %s',
        (column) => {
            expect(cellClass(still, column, false)).toEqual(['cell-data'])
            expect(cellClass(BARE, column, true)).toEqual(['cell-data'])
        }
    )

    it('marks the name', () => {
        expect(cellClass(T, 'name', false)).toEqual(['cell-name'])
    })

    // The dates, the hash and every right-aligned figure use digits of one width.
    it.each<ColumnId>([
        'added',
        'created',
        'done',
        'activity',
        'hash',
        'eta',
        'size',
        'downloaded',
        'uploaded',
        'downloading-from',
        'seeding-to',
        'queue',
        'ratio',
        'leechers',
        'seeders',
        'percent'
    ])('draws %s as data', (column) => {
        expect(cellClass(T, column, false)).toEqual(['cell-data'])
    })

    it.each<ColumnId>(['status', 'trackers', 'base-path', 'comment', 'error'])(
        'draws %s as plain text',
        (column) => {
            expect(cellClass(T, column, false)).toEqual([])
        }
    )
})
