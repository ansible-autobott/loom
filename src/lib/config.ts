import { COLUMNS, columnByLabel, type ColumnId } from './columns'

export interface ColumnPref {
    id: ColumnId
    width: number
    enabled: boolean
}

export interface UiPrefs {
    notation24h: boolean
    switchSpeedColors: boolean
    wrapHeader: boolean
    commonPaths: string[]
    columns: ColumnPref[]
    // Name takes the spare width; when false (after a Name drag) the last enabled column does.
    nameFills: boolean
    sortColumn: ColumnId
    sortDirection: 'asc' | 'desc'
    showDiskUsage: boolean
    pollIntervalMs: number
    peerCountryLookup: boolean
}

const DEFAULT_WIDTH = 100
export const COLUMN_WIDTH_MIN = 40
export const COLUMN_WIDTH_MAX = 1000
const POLL_INTERVAL_MIN = 500
const POLL_INTERVAL_MAX = 60_000
// The widths are minimums and Name takes the spare width, so a small Name lets the defaults
// (1250 px) fit a laptop window beside the rail without scrolling sideways.
const DEFAULT_ON: [ColumnId, number][] = [
    ['name', 150],
    ['progress', 300],
    ['eta', DEFAULT_WIDTH],
    ['download-speed', DEFAULT_WIDTH],
    ['upload-speed', DEFAULT_WIDTH],
    ['size', DEFAULT_WIDTH],
    ['downloaded', DEFAULT_WIDTH],
    ['uploaded', DEFAULT_WIDTH],
    ['downloading-from', DEFAULT_WIDTH],
    ['seeding-to', DEFAULT_WIDTH]
]

// Keeps the given entries first, then appends every missing column disabled, so the result
// always holds all columns exactly once. Name is always on: nothing else tells the rows apart.
export function completeColumns(listed: ColumnPref[]): ColumnPref[] {
    const seen = new Set<ColumnId>()
    const out = listed
        .filter((c) => !seen.has(c.id) && seen.add(c.id))
        .map((c) => (c.id === 'name' && !c.enabled ? { ...c, enabled: true } : c))
    for (const c of COLUMNS) {
        if (!seen.has(c.id)) {
            out.push({ id: c.id, width: DEFAULT_WIDTH, enabled: c.id === 'name' })
        }
    }
    return out
}

export const BUILTIN_DEFAULTS: UiPrefs = {
    notation24h: true,
    switchSpeedColors: false,
    wrapHeader: false,
    commonPaths: [],
    columns: completeColumns(DEFAULT_ON.map(([id, width]) => ({ id, width, enabled: true }))),
    nameFills: true,
    sortColumn: 'progress',
    sortDirection: 'desc',
    showDiskUsage: true,
    pollIntervalMs: 2000,
    peerCountryLookup: false
}

const isObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v)

const isBool = (v: unknown): v is boolean => typeof v === 'boolean'
const isPositive = (v: unknown): v is number => typeof v === 'number' && v > 0
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const KNOWN_IDS = new Set<string>(COLUMNS.map((c) => c.id))

function validColumns(v: unknown): ColumnPref[] | undefined {
    if (!Array.isArray(v)) return undefined
    const listed = v.filter(
        (c): c is ColumnPref =>
            isObject(c) && KNOWN_IDS.has(c.id as string) && isPositive(c.width) && isBool(c.enabled)
    )
    return completeColumns(
        listed.map(({ id, width, enabled }) => ({
            id,
            width: clamp(width, COLUMN_WIDTH_MIN, COLUMN_WIDTH_MAX),
            enabled
        }))
    )
}

// One validator per preference; each returns undefined for an unusable value. Shared by the
// config file and the local store so both accept exactly the same shapes.
const VALIDATORS: { [K in keyof UiPrefs]: (v: unknown) => UiPrefs[K] | undefined } = {
    notation24h: (v) => (isBool(v) ? v : undefined),
    switchSpeedColors: (v) => (isBool(v) ? v : undefined),
    wrapHeader: (v) => (isBool(v) ? v : undefined),
    showDiskUsage: (v) => (isBool(v) ? v : undefined),
    peerCountryLookup: (v) => (isBool(v) ? v : undefined),
    nameFills: (v) => (isBool(v) ? v : undefined),
    // A tiny interval would flood the daemon; a huge one looks like a frozen list.
    pollIntervalMs: (v) =>
        isPositive(v) ? clamp(v, POLL_INTERVAL_MIN, POLL_INTERVAL_MAX) : undefined,
    sortDirection: (v) => (v === 'asc' || v === 'desc' ? v : undefined),
    sortColumn: (v) => (typeof v === 'string' && KNOWN_IDS.has(v) ? (v as ColumnId) : undefined),
    commonPaths: (v) =>
        Array.isArray(v) ? v.filter((p): p is string => typeof p === 'string') : undefined,
    columns: validColumns
}

export function sanitizePrefs(raw: unknown): Partial<UiPrefs> {
    if (!isObject(raw)) return {}
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(VALIDATORS) as (keyof UiPrefs)[]) {
        if (!(key in raw)) continue
        const value = VALIDATORS[key](raw[key])
        if (value !== undefined) out[key] = value
    }
    return out as Partial<UiPrefs>
}

function columnsFromLabels(raw: unknown): unknown {
    if (!Array.isArray(raw)) return undefined
    const listed: ColumnPref[] = []
    for (const item of raw) {
        if (!isObject(item) || typeof item.label !== 'string') continue
        const def = columnByLabel(item.label)
        if (!def) continue
        listed.push({
            id: def.id,
            width: isPositive(item.width) ? item.width : DEFAULT_WIDTH,
            enabled: isBool(item.enabled) ? item.enabled : true
        })
    }
    return listed
}

export function parseConfigFile(json: unknown): Partial<UiPrefs> {
    if (!isObject(json)) return {}
    const sortDef =
        typeof json.SORT_COLUMN === 'string' ? columnByLabel(json.SORT_COLUMN) : undefined
    return sanitizePrefs({
        notation24h: json.NOTATION_24H,
        switchSpeedColors: json.SWITCH_COLORS,
        wrapHeader: json.WRAP_HEADER,
        commonPaths: json.COMMON_PATH,
        columns: columnsFromLabels(json.COLUMNS),
        sortColumn: sortDef?.id,
        sortDirection: json.SORT_DIRECTION,
        showDiskUsage: json.SHOW_DISK_USAGE,
        pollIntervalMs: json.POLL_INTERVAL_MS,
        peerCountryLookup: json.PEER_COUNTRY_LOOKUP
    })
}

export async function loadServerDefaults(fetchFn: typeof fetch = fetch): Promise<Partial<UiPrefs>> {
    for (const url of ['./config.json', './config.json.defaults']) {
        try {
            const res = await fetchFn(url)
            if (!res.ok) continue
            return parseConfigFile(JSON.parse(await res.text()))
        } catch {
            // Network failure or invalid JSON: this file is unusable, try the next one.
            continue
        }
    }
    return {}
}
