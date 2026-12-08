import { describe, it, expect, vi } from 'vitest'
import { BUILTIN_DEFAULTS, loadServerDefaults, parseConfigFile, sanitizePrefs } from '../config'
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

describe('sanitizePrefs', () => {
    // The table has no other way to show which torrent a row is.
    it('keeps the Name column on, from the config file and from local prefs', () => {
        const fromFile = parseConfigFile({ COLUMNS: [{ label: 'Name', enabled: false }] })
        expect(fromFile.columns!.find((c) => c.id === 'name')!.enabled).toBe(true)

        const local = sanitizePrefs({
            columns: [{ id: 'name', width: 300, enabled: false }]
        })
        expect(local.columns!.find((c) => c.id === 'name')).toEqual({
            id: 'name',
            width: 300,
            enabled: true
        })
        // Listed nowhere, it is appended enabled too.
        const unlisted = sanitizePrefs({ columns: [{ id: 'ratio', width: 80, enabled: true }] })
        expect(unlisted.columns!.find((c) => c.id === 'name')!.enabled).toBe(true)
    })

    it('clamps the poll interval to 500 ms - 60 s', () => {
        expect(sanitizePrefs({ pollIntervalMs: 1 }).pollIntervalMs).toBe(500)
        expect(sanitizePrefs({ pollIntervalMs: 3000 }).pollIntervalMs).toBe(3000)
        expect(sanitizePrefs({ pollIntervalMs: 3_600_000 }).pollIntervalMs).toBe(60_000)
        expect(parseConfigFile({ POLL_INTERVAL_MS: 1 }).pollIntervalMs).toBe(500)
    })

    it('clamps column widths to 40 - 1000 px', () => {
        const { columns } = sanitizePrefs({
            columns: [
                { id: 'name', width: 5000, enabled: true },
                { id: 'ratio', width: 1, enabled: true },
                { id: 'eta', width: 120, enabled: true }
            ]
        })
        expect(columns!.slice(0, 3).map((c) => c.width)).toEqual([1000, 40, 120])
        const fromFile = parseConfigFile({ COLUMNS: [{ label: 'Ratio', width: 2 }] })
        expect(fromFile.columns![0].width).toBe(40)
    })

    // A Name drag turns the fill off; without the key a reload would turn it back on.
    it('keeps a boolean nameFills and drops any other value', () => {
        expect(sanitizePrefs({ nameFills: false })).toEqual({ nameFills: false })
        expect(sanitizePrefs({ nameFills: true })).toEqual({ nameFills: true })
        expect(sanitizePrefs({ nameFills: 'no' })).toEqual({})
        expect(sanitizePrefs({ wrapHeader: true })).not.toHaveProperty('nameFills')
    })
})

describe('BUILTIN_DEFAULTS', () => {
    it('lists ten enabled columns first and all 27 once', () => {
        const c = BUILTIN_DEFAULTS.columns
        expect(c).toHaveLength(COLUMNS.length)
        expect(c.filter((x) => x.enabled)).toHaveLength(10)
        expect(c.slice(0, 2).map((x) => x.width)).toEqual([150, 300])
        expect(BUILTIN_DEFAULTS.sortColumn).toBe('progress')
        expect(BUILTIN_DEFAULTS.sortDirection).toBe('desc')
    })

    it('lets Name fill the spare width', () => {
        expect(BUILTIN_DEFAULTS.nameFills).toBe(true)
    })

    // 1250 px fit a 1536 px window (1920 at 125%) beside the rail; Name takes any spare width.
    it('adds the enabled default widths up to 1250 px', () => {
        const enabled = BUILTIN_DEFAULTS.columns.filter((x) => x.enabled)
        expect(enabled.reduce((sum, x) => sum + x.width, 0)).toBe(1250)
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
