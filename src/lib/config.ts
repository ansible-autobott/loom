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
    sortColumn: ColumnId
    sortDirection: 'asc' | 'desc'
    showDiskUsage: boolean
    pollIntervalMs: number
    peerCountryLookup: boolean
}

const DEFAULT_WIDTH = 100
const DEFAULT_ON: [ColumnId, number][] = [
    ['name', 600],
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
// always holds all columns exactly once.
export function completeColumns(listed: ColumnPref[]): ColumnPref[] {
    const seen = new Set<ColumnId>()
    const out = listed.filter((c) => !seen.has(c.id) && seen.add(c.id))
    for (const c of COLUMNS) {
        if (!seen.has(c.id)) out.push({ id: c.id, width: DEFAULT_WIDTH, enabled: false })
    }
    return out
}

export const BUILTIN_DEFAULTS: UiPrefs = {
    notation24h: true,
    switchSpeedColors: false,
    wrapHeader: false,
    commonPaths: [],
    columns: completeColumns(DEFAULT_ON.map(([id, width]) => ({ id, width, enabled: true }))),
    sortColumn: 'progress',
    sortDirection: 'desc',
    showDiskUsage: true,
    pollIntervalMs: 2000,
    peerCountryLookup: false
}

const isObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v)

function parseColumns(raw: unknown): ColumnPref[] | undefined {
    if (!Array.isArray(raw)) return undefined
    const listed: ColumnPref[] = []
    for (const item of raw) {
        if (!isObject(item) || typeof item.label !== 'string') continue
        const def = columnByLabel(item.label)
        if (!def) continue
        listed.push({
            id: def.id,
            width: typeof item.width === 'number' && item.width > 0 ? item.width : DEFAULT_WIDTH,
            enabled: typeof item.enabled === 'boolean' ? item.enabled : true
        })
    }
    return completeColumns(listed)
}

export function parseConfigFile(json: unknown): Partial<UiPrefs> {
    if (!isObject(json)) return {}
    const out: Partial<UiPrefs> = {}
    const bool = <
        K extends
            | 'notation24h'
            | 'switchSpeedColors'
            | 'wrapHeader'
            | 'showDiskUsage'
            | 'peerCountryLookup'
    >(
        key: K,
        file: string
    ) => {
        if (typeof json[file] === 'boolean') out[key] = json[file] as boolean as UiPrefs[K]
    }
    bool('notation24h', 'NOTATION_24H')
    bool('switchSpeedColors', 'SWITCH_COLORS')
    bool('wrapHeader', 'WRAP_HEADER')
    bool('showDiskUsage', 'SHOW_DISK_USAGE')
    bool('peerCountryLookup', 'PEER_COUNTRY_LOOKUP')

    if (Array.isArray(json.COMMON_PATH)) {
        out.commonPaths = json.COMMON_PATH.filter((p): p is string => typeof p === 'string')
    }
    const columns = parseColumns(json.COLUMNS)
    if (columns) out.columns = columns
    if (typeof json.SORT_COLUMN === 'string') {
        const def = columnByLabel(json.SORT_COLUMN)
        if (def) out.sortColumn = def.id
    }
    if (json.SORT_DIRECTION === 'asc' || json.SORT_DIRECTION === 'desc') {
        out.sortDirection = json.SORT_DIRECTION
    }
    const poll = json.POLL_INTERVAL_MS
    if (typeof poll === 'number' && poll > 0) out.pollIntervalMs = poll
    return out
}

export async function loadServerDefaults(fetchFn: typeof fetch = fetch): Promise<Partial<UiPrefs>> {
    for (const url of ['./config.json', './config.json.defaults']) {
        try {
            const res = await fetchFn(url)
            if (!res.ok) continue
            return parseConfigFile(JSON.parse(await res.text()))
        } catch {
            // Invalid JSON or network failure: the file is unusable, so use no defaults.
            return {}
        }
    }
    return {}
}
