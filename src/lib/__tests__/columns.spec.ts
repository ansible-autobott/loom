import { describe, it, expect } from 'vitest'
import {
    BASE_LIST_FIELDS,
    COLUMNS,
    HEADER_ICONS,
    columnByLabel,
    listFields,
    type ColumnId
} from '../columns'
import type { Torrent } from '../types'

const col = (id: ColumnId) => COLUMNS.find((c) => c.id === id)!
const t = (p: Partial<Torrent> = {}): Torrent => ({ id: 1, ...p })

describe('columns', () => {
    it('defines all 27 columns from the spec', () => {
        expect(COLUMNS.map((c) => c.label)).toEqual([
            'Name',
            'Progress',
            'ETA',
            'Download Speed',
            'Upload Speed',
            'File Size',
            'Downloaded',
            'Uploaded',
            'Downloading from',
            'Seeding to',
            'Added',
            'Base Path',
            'Comment',
            'Creation Date',
            'Done',
            'Error',
            'Hash',
            'Labels',
            'Private',
            'Queue Position',
            'Ratio',
            'Status',
            'Trackers',
            'Total Leechers',
            'Total Seeders',
            'Activity',
            'Percent Complete'
        ])
        expect(COLUMNS.map((c) => c.id)).toEqual([
            'name',
            'progress',
            'eta',
            'download-speed',
            'upload-speed',
            'size',
            'downloaded',
            'uploaded',
            'downloading-from',
            'seeding-to',
            'added',
            'base-path',
            'comment',
            'created',
            'done',
            'error',
            'hash',
            'labels',
            'private',
            'queue',
            'ratio',
            'status',
            'trackers',
            'leechers',
            'seeders',
            'activity',
            'percent'
        ])
    })

    it('adds column fields to the base fields', () => {
        const f = listFields(['name', 'seeders'])
        expect(f).toEqual(expect.arrayContaining([...BASE_LIST_FIELDS, 'tracker_stats']))
        expect(new Set(f).size).toBe(f.length)
        expect(f).toEqual([...f].sort())
    })

    it('sorts Total Seeders by the highest tracker seeder_count, 0 without trackers', () => {
        const stats = [{ seeder_count: 3 }, { seeder_count: 9 }, { seeder_count: -1 }]
        expect(col('seeders').sortValue(t({ tracker_stats: stats as never }))).toBe(9)
        expect(col('seeders').sortValue(t())).toBe(0)
        expect(
            col('seeders').sortValue(t({ tracker_stats: [{ seeder_count: -1 }] as never }))
        ).toBe(0)
        expect(
            col('leechers').sortValue(t({ tracker_stats: [{ leecher_count: 4 }] as never }))
        ).toBe(4)
    })

    it('finds a column by its Flood label', () => {
        expect(columnByLabel('Download Speed')?.id).toBe('download-speed')
        expect(columnByLabel('nope')).toBeUndefined()
    })

    it('sorts missing fields as 0 or empty string', () => {
        for (const c of COLUMNS) expect(['number', 'string']).toContain(typeof c.sortValue(t()))
        expect(col('size').sortValue(t())).toBe(0)
        expect(col('name').sortValue(t())).toBe('')
    })

    it('sorts text columns lowercase', () => {
        expect(col('name').sortValue(t({ name: 'ABC' }))).toBe('abc')
        expect(col('error').sortValue(t({ error_string: 'Boom' }))).toBe('boom')
    })

    it('sorts unknown eta last and negative ratio as -1', () => {
        expect(col('eta').sortValue(t({ eta: -1 }))).toBe(Number.MAX_SAFE_INTEGER)
        expect(col('eta').sortValue(t({ eta: 60 }))).toBe(60)
        expect(col('ratio').sortValue(t({ upload_ratio: -2 }))).toBe(-1)
        expect(col('ratio').sortValue(t({ upload_ratio: 1.5 }))).toBe(1.5)
    })

    it('sorts labels, trackers and private', () => {
        expect(col('labels').sortValue(t({ labels: ['b', 'a'] }))).toBe('a,b')
        const tr = (o: object) => t({ trackers: [o as never] })
        expect(col('trackers').sortValue(tr({ sitename: 'x', announce: 'http://y' }))).toBe('x')
        expect(col('trackers').sortValue(tr({ announce: 'http://y' }))).toBe('http://y')
        expect(col('private').sortValue(t({ is_private: true }))).toBe(1)
        expect(col('private').sortValue(t())).toBe(0)
    })

    it('right-aligns numeric columns only', () => {
        expect(col('eta').align).toBe('right')
        expect(col('name').align).toBeUndefined()
    })

    it('maps exactly the seven icon columns to a PrimeIcons class', () => {
        expect(HEADER_ICONS).toEqual({
            'downloading-from': 'pi-cloud-download',
            'seeding-to': 'pi-cloud-upload',
            private: 'pi-lock',
            seeders: 'pi-user-plus',
            leechers: 'pi-user-minus',
            error: 'pi-exclamation-triangle',
            queue: 'pi-sort-numeric-down'
        })
        const ids = COLUMNS.map((c) => c.id)
        for (const [id, icon] of Object.entries(HEADER_ICONS)) {
            expect(ids).toContain(id)
            expect(icon).toMatch(/^pi-/)
        }
    })
})
