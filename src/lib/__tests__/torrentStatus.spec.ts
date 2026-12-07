import { describe, it, expect } from 'vitest'
import { STATUS_FILTERS, matchesStatus, statusLabel } from '../torrentStatus'
import type { StatusFilter } from '../torrentStatus'
import type { Torrent, TorrentStatus } from '../types'

describe('matchesStatus', () => {
    it('lists filters in order', () => {
        expect(STATUS_FILTERS).toEqual([
            'all',
            'active',
            'downloading',
            'complete',
            'stopped',
            'checking',
            'seeding',
            'error'
        ])
    })

    const cases: [StatusFilter, Torrent, Torrent][] = [
        ['all', { id: 1 }, { id: 1, status: 0 }],
        ['active', { id: 1, rate_download: 1 }, { id: 1, rate_download: 0, rate_upload: 0 }],
        ['active', { id: 1, rate_upload: 1 }, { id: 1, status: 6 }],
        ['active', { id: 1, status: 2 }, { id: 1, status: 1 }],
        ['downloading', { id: 1, status: 3 }, { id: 1, status: 6 }],
        ['downloading', { id: 1, status: 4 }, { id: 1, status: 0 }],
        ['complete', { id: 1, percent_done: 1 }, { id: 1, percent_done: 0.5 }],
        ['stopped', { id: 1, status: 0 }, { id: 1, status: 4 }],
        ['checking', { id: 1, status: 1 }, { id: 1, status: 4 }],
        ['checking', { id: 1, status: 2 }, { id: 1, status: 6 }],
        ['seeding', { id: 1, status: 5 }, { id: 1, status: 4 }],
        ['seeding', { id: 1, status: 6 }, { id: 1, status: 0 }],
        ['error', { id: 1, error: 3 }, { id: 1, error: 0 }]
    ]
    it.each(cases)('%s matches / does not match', (f, yes, no) => {
        expect(matchesStatus(yes, f)).toBe(true)
        if (f !== 'all') expect(matchesStatus(no, f)).toBe(false)
    })

    it('error is false when error is unset', () => {
        expect(matchesStatus({ id: 1 }, 'error')).toBe(false)
    })
})

describe('statusLabel', () => {
    it('labels each status', () => {
        const labels = [
            'Stopped',
            'Queued to verify',
            'Verifying',
            'Queued',
            'Downloading',
            'Queued to seed',
            'Seeding'
        ]
        labels.forEach((l, i) => expect(statusLabel({ id: 1, status: i })).toBe(l))
    })
    it('labels unknown status numbers', () => {
        expect(statusLabel({ id: 1, status: 99 as TorrentStatus })).toBe('Unknown')
    })
    it('prefers the error string', () => {
        expect(statusLabel({ id: 1, status: 0, error: 2, error_string: 'x' })).toBe('Error: x')
    })
})
