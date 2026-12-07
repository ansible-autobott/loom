import { describe, it, expect } from 'vitest'
import {
    UNLABELED,
    countBy,
    filterTorrents,
    normalizeSearch,
    sortTorrents,
    trackerHost,
    type ListFilters
} from '../filters'
import { TorrentStatus, type Torrent } from '../types'

const none: ListFilters = { status: 'all', priority: null, label: null, tracker: null, search: '' }
const tr = (announce: string) => ({ announce }) as NonNullable<Torrent['trackers']>[number]

const list: Torrent[] = [
    {
        id: 1,
        name: 'Ubuntu.24.04',
        status: TorrentStatus.Seed,
        percent_done: 1,
        labels: ['linux'],
        bandwidth_priority: 1,
        trackers: [tr('udp://tracker.example.org:1337/announce'), tr('http://example.org/a')]
    },
    {
        id: 2,
        name: 'Debian',
        status: TorrentStatus.Download,
        percent_done: 0.5,
        labels: [],
        bandwidth_priority: 0,
        trackers: [tr('http://www.other.net/announce')]
    },
    { id: 3, name: 'Arch', status: TorrentStatus.Stopped, labels: ['linux', 'iso'] }
]

describe('filterTorrents', () => {
    it('ANDs status, priority, label, tracker and search', () => {
        const ids = (f: Partial<ListFilters>) =>
            filterTorrents(list, { ...none, ...f }).map((t) => t.id)
        expect(ids({})).toEqual([1, 2, 3])
        expect(ids({ status: 'seeding' })).toEqual([1])
        expect(ids({ label: 'linux' })).toEqual([1, 3])
        expect(ids({ label: 'linux', priority: 0 })).toEqual([3])
        expect(ids({ tracker: 'example.org', search: 'ubu' })).toEqual([1])
        expect(ids({ tracker: 'example.org', status: 'stopped' })).toEqual([])
    })

    it('matches search ignoring case, spaces and [] . _ - ·', () => {
        expect(normalizeSearch('A b[c].d_e-f·G')).toBe('abcdefg')
        const r = filterTorrents(list, { ...none, search: 'ubuntu 24 04' })
        expect(r.map((t) => t.id)).toEqual([1])
    })

    it('filters Unlabeled', () => {
        const r = filterTorrents(list, { ...none, label: UNLABELED })
        expect(r.map((t) => t.id)).toEqual([2])
    })

    it('does not throw on a torrent with only an id', () => {
        const r = filterTorrents([{ id: 9 }], { ...none, search: 'x', priority: 0, tracker: 'a' })
        expect(r).toEqual([])
        expect(filterTorrents([{ id: 9 }], { ...none, priority: 0 })).toHaveLength(1)
    })
})

describe('trackerHost', () => {
    it('extracts tracker hosts', () => {
        expect(trackerHost('udp://tracker.example.org:1337/announce')).toBe('example.org')
        expect(trackerHost('http://www.other.net/a')).toBe('other.net')
        expect(trackerHost('http://www.tracker.x.org/a')).toBe('tracker.x.org')
        expect(trackerHost('nope')).toBe('')
    })
})

describe('countBy', () => {
    it('counts statuses, priorities, labels and trackers', () => {
        const c = countBy(list)
        expect(c.status.all).toBe(3)
        expect(c.status.seeding).toBe(1)
        expect(c.status.complete).toBe(1)
        expect(c.priority).toEqual({ [-1]: 0, 0: 2, 1: 1 })
        expect(c.labels).toEqual([
            ['linux', 2],
            ['iso', 1]
        ])
        expect(c.unlabeled).toBe(1)
        expect(c.trackers).toEqual([
            ['example.org', 1],
            ['other.net', 1]
        ])
    })

    it('counts without throwing when labels or trackers are missing', () => {
        const c = countBy([{ id: 1, status: 0 }])
        expect(c.status.all).toBe(1)
        expect(c.unlabeled).toBe(1)
        expect(c.labels).toEqual([])
        expect(c.trackers).toEqual([])
    })
})

describe('sortTorrents', () => {
    it('sorts by a column and direction, ties by name', () => {
        const src: Torrent[] = [
            { id: 1, name: 'b', size_when_done: 5 },
            { id: 2, name: 'a', size_when_done: 5 },
            { id: 3, name: 'c', size_when_done: 1 }
        ]
        const copy = [...src]
        expect(sortTorrents(src, 'size', 'asc').map((t) => t.id)).toEqual([3, 2, 1])
        expect(sortTorrents(src, 'size', 'desc').map((t) => t.id)).toEqual([2, 1, 3])
        expect(src).toEqual(copy)
    })
})
