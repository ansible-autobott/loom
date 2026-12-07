import { describe, it, expect, vi } from 'vitest'
import { BUILTIN_DEFAULTS, loadServerDefaults, parseConfigFile } from '../config'
import { COLUMNS } from '../columns'
import { readFileSync } from 'node:fs'

const res = (status: number, body: string) =>
    ({ ok: status >= 200 && status < 300, status, text: async () => body }) as Response

describe('parseConfigFile', () => {
    it('reads Flood keys', () =>
        expect(parseConfigFile({ NOTATION_24H: false, SORT_COLUMN: 'Ratio' })).toEqual({
            notation24h: false,
            sortColumn: 'ratio'
        }))

    it('orders and enables columns as given, keeps the rest disabled', () => {
        const { columns } = parseConfigFile({
            COLUMNS: [{ label: 'Ratio' }, { label: 'Name', width: 400 }]
        })
        expect(columns).toHaveLength(COLUMNS.length)
        expect(columns!.slice(0, 2)).toEqual([
            { id: 'ratio', width: 100, enabled: true },
            { id: 'name', width: 400, enabled: true }
        ])
        expect(columns!.slice(2).every((c) => !c.enabled && c.width === 100)).toBe(true)
        expect(new Set(columns!.map((c) => c.id)).size).toBe(COLUMNS.length)
    })

    it('honours enabled false', () => {
        const { columns } = parseConfigFile({ COLUMNS: [{ label: 'Ratio', enabled: false }] })
        expect(columns![0]).toEqual({ id: 'ratio', width: 100, enabled: false })
    })

    it('drops unknown labels and ignores DARK_MODE', () => {
        const out = parseConfigFile({
            DARK_MODE: true,
            WHATEVER: 1,
            SORT_COLUMN: 'Nope',
            COLUMNS: [{ label: 'Nope' }, { label: 'Ratio' }]
        })
        expect(out).not.toHaveProperty('sortColumn')
        expect(out).not.toHaveProperty('DARK_MODE')
        expect(out.columns![0].id).toBe('ratio')
        expect(out.columns).toHaveLength(COLUMNS.length)
    })

    it('ignores values of the wrong type', () => {
        expect(
            parseConfigFile({
                NOTATION_24H: 'yes',
                SORT_DIRECTION: 'up',
                POLL_INTERVAL_MS: -5,
                COMMON_PATH: 'x'
            })
        ).toEqual({})
    })

    it('reads the remaining keys', () => {
        expect(
            parseConfigFile({
                SWITCH_COLORS: true,
                WRAP_HEADER: true,
                COMMON_PATH: ['/a', 3],
                SORT_DIRECTION: 'asc',
                SHOW_DISK_USAGE: false,
                POLL_INTERVAL_MS: 5000,
                PEER_COUNTRY_LOOKUP: true
            })
        ).toEqual({
            switchSpeedColors: true,
            wrapHeader: true,
            commonPaths: ['/a'],
            sortDirection: 'asc',
            showDiskUsage: false,
            pollIntervalMs: 5000,
            peerCountryLookup: true
        })
    })

    it('returns {} for non-objects', () => expect(parseConfigFile(null)).toEqual({}))
})

describe('BUILTIN_DEFAULTS', () => {
    it('lists ten enabled columns first and all 27 once', () => {
        const c = BUILTIN_DEFAULTS.columns
        expect(c).toHaveLength(COLUMNS.length)
        expect(c.filter((x) => x.enabled)).toHaveLength(10)
        expect(c.slice(0, 2).map((x) => x.width)).toEqual([600, 300])
        expect(BUILTIN_DEFAULTS.sortColumn).toBe('progress')
        expect(BUILTIN_DEFAULTS.sortDirection).toBe('desc')
    })
})

describe('loadServerDefaults', () => {
    it('falls back to config.json.defaults, then to {}', async () => {
        const f = vi
            .fn()
            .mockResolvedValueOnce(res(404, ''))
            .mockResolvedValueOnce(res(200, '{"WRAP_HEADER":true}'))
        expect(await loadServerDefaults(f)).toEqual({ wrapHeader: true })
        expect(f.mock.calls.map((c) => c[0])).toEqual(['./config.json', './config.json.defaults'])
        expect(await loadServerDefaults(async () => res(404, ''))).toEqual({})
    })

    it('continues to the next file on invalid JSON, then falls back to {}', async () => {
        const f = vi
            .fn()
            .mockResolvedValueOnce(res(200, '<html>'))
            .mockResolvedValueOnce(res(200, '{"WRAP_HEADER":true}'))
        expect(await loadServerDefaults(f)).toEqual({ wrapHeader: true })
        expect(await loadServerDefaults(async () => res(200, '<html>'))).toEqual({})
    })

    it('continues to the next file when fetch throws', async () => {
        const f = vi
            .fn()
            .mockRejectedValueOnce(new Error('down'))
            .mockResolvedValueOnce(res(200, '{"WRAP_HEADER":true}'))
        expect(await loadServerDefaults(f)).toEqual({ wrapHeader: true })
        expect(
            await loadServerDefaults(async () => {
                throw new Error('down')
            })
        ).toEqual({})
    })
})

describe('public/config.json.defaults', () => {
    it('matches BUILTIN_DEFAULTS for every key it contains', () => {
        const parsed = parseConfigFile(
            JSON.parse(readFileSync('public/config.json.defaults', 'utf8'))
        )
        expect(Object.keys(parsed).length).toBeGreaterThan(0)
        for (const [k, v] of Object.entries(parsed)) {
            expect(v, k).toEqual(BUILTIN_DEFAULTS[k as keyof typeof BUILTIN_DEFAULTS])
        }
    })
})
