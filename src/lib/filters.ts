import { COLUMNS, type ColumnId } from './columns'
import { STATUS_FILTERS, matchesStatus, type StatusFilter } from './torrentStatus'
import type { Priority, Torrent } from './types'

// Stands for the "Unlabeled" rail entry; no real label can contain a NUL.
export const UNLABELED = '\u0000unlabeled'

// Stands for the "All" rail entry of a list whose real keys are free text.
export const ALL_KEY = '\u0000all'

export interface ListFilters {
    status: StatusFilter
    priority: Priority | null
    label: string | null
    tracker: string | null
    search: string
}

export const defaultFilters = (): ListFilters => ({
    status: 'all',
    priority: null,
    label: null,
    tracker: null,
    search: ''
})

// Only one leading label is dropped, so "tracker.www.x.org" keeps its "www." part.
export function trackerHost(announce: string): string {
    try {
        return new URL(announce).hostname.replace(/^(?:www\.|tracker\.)/, '')
    } catch {
        return ''
    }
}

export const normalizeSearch = (s: string): string => s.toLowerCase().replace(/[\s[\]._\-·]/g, '')

const hostsOf = (t: Torrent): Set<string> => {
    const hosts = new Set<string>()
    for (const tr of t.trackers ?? []) {
        const h = trackerHost(tr.announce)
        if (h !== '') hosts.add(h)
    }
    return hosts
}

const priorityOf = (t: Torrent): Priority => t.bandwidth_priority ?? 0

export function filterTorrents(list: Torrent[], f: ListFilters): Torrent[] {
    const query = normalizeSearch(f.search)
    return list.filter((t) => {
        if (!matchesStatus(t, f.status)) return false
        if (f.priority !== null && priorityOf(t) !== f.priority) return false
        if (f.label !== null) {
            const labels = t.labels ?? []
            if (f.label === UNLABELED ? labels.length > 0 : !labels.includes(f.label)) return false
        }
        if (f.tracker !== null && !hostsOf(t).has(f.tracker)) return false
        return query === '' || normalizeSearch(t.name ?? '').includes(query)
    })
}

export interface Counts {
    status: Record<StatusFilter, number>
    priority: Record<Priority, number>
    labels: [string, number][]
    unlabeled: number
    trackers: [string, number][]
}

const byCountThenName = (a: [string, number], b: [string, number]) =>
    b[1] - a[1] || a[0].localeCompare(b[0])

export function countBy(list: Torrent[]): Counts {
    const status = Object.fromEntries(STATUS_FILTERS.map((s) => [s, 0])) as Record<
        StatusFilter,
        number
    >
    const priority: Record<Priority, number> = { [-1]: 0, 0: 0, 1: 0 }
    const labels = new Map<string, number>()
    const trackers = new Map<string, number>()
    let unlabeled = 0

    for (const t of list) {
        for (const s of STATUS_FILTERS) if (matchesStatus(t, s)) status[s]++
        priority[priorityOf(t)]++
        const own = new Set(t.labels ?? [])
        if (own.size === 0) unlabeled++
        for (const l of own) labels.set(l, (labels.get(l) ?? 0) + 1)
        for (const h of hostsOf(t)) trackers.set(h, (trackers.get(h) ?? 0) + 1)
    }

    return {
        status,
        priority,
        labels: [...labels].sort(byCountThenName),
        unlabeled,
        trackers: [...trackers].sort(byCountThenName)
    }
}

const cmp = (a: string | number, b: string | number) =>
    typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b))

export function sortTorrents(list: Torrent[], column: ColumnId, dir: 'asc' | 'desc'): Torrent[] {
    const col = COLUMNS.find((c) => c.id === column)
    if (!col) return [...list]
    const sign = dir === 'asc' ? 1 : -1
    // Ties always fall back to name ascending, so equal rows do not flip with the direction.
    return [...list].sort(
        (a, b) =>
            sign * cmp(col.sortValue(a), col.sortValue(b)) ||
            (a.name ?? '').toLowerCase().localeCompare((b.name ?? '').toLowerCase())
    )
}
