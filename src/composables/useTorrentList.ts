import { computed, readonly, ref, type Ref } from 'vue'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/vue-query'
import { getTorrents, sessionGeneration } from '@/lib/api'
import { listFields } from '@/lib/columns'
import { mergeTorrents } from '@/lib/torrentMerge'
import type { UiPrefs } from '@/lib/config'
import type { Torrent } from '@/lib/types'
import { usePrefsStore } from '@/stores/prefs'
import { queryKeys } from './queryKeys'

// Transmission's recently_active and removed cover the last 60 s only. After a longer gap since
// the last successful poll (hidden tab, suspend, a long poll interval) a delta would leave removed
// and settled torrents stale, so the fetch is full. The margin covers clock and request time.
const MAX_DELTA_GAP_MS = 45_000

// What the delta protocol remembers between polls. It describes one cache, so it is kept per
// QueryClient: a test's fresh client starts clean, and nothing leaks between clients.
interface ListState {
    // Joined field list of the last full fetch.
    fields: string
    // The next fetch must ask for every torrent.
    full: boolean
    // When the last successful fetch was sent (ms since epoch).
    lastSuccessAt: number
    // Consecutive failed fetches, read by useConnection.
    failures: Ref<number>
    // The client's session generation the list was last fetched in. A new one means a restart,
    // which may have renumbered the torrents: the ids held anywhere name other torrents now.
    generation: Ref<number>
}

const states = new WeakMap<QueryClient, ListState>()

function stateFor(qc: QueryClient): ListState {
    let state = states.get(qc)
    if (!state) {
        state = {
            fields: '',
            full: false,
            lastSuccessAt: 0,
            failures: ref(0),
            generation: ref(sessionGeneration())
        }
        states.set(qc, state)
    }
    return state
}

async function fetchList(qc: QueryClient, fields: string[]): Promise<Torrent[]> {
    const state = stateFor(qc)
    const key = fields.join(',')
    const cached = qc.getQueryData<Torrent[]>(queryKeys.torrents)
    const sentAt = Date.now()
    let generation = sessionGeneration()
    const full =
        state.full ||
        key !== state.fields ||
        generation !== state.generation.value ||
        sentAt - state.lastSuccessAt > MAX_DELTA_GAP_MS
    // Taken before the await, so a full refresh requested while this fetch runs is kept.
    state.full = false
    try {
        let list: Torrent[]
        if (!cached || full) {
            list = (await getTorrents(fields)).torrents
            state.fields = key
        } else {
            const { torrents, removed } = await getTorrents(fields, 'recently_active')
            // An id the cache never saw means a torrent was added elsewhere or the daemon restarted
            // and renumbered them. Deltas cannot drop the stale ids, so the next poll is full.
            const known = new Set(cached.map((t) => t.id))
            if (torrents.some((t) => !known.has(t.id))) state.full = true
            list = mergeTorrents(cached, torrents, removed ?? [])
        }
        // The daemon restarted while this fetch ran (its handshake, or another call's, met a new
        // session). A delta from it would merge into rows of other torrents: fetch everything now.
        // Once only: a session that changes on every call must not loop here.
        if (sessionGeneration() !== generation) {
            generation = sessionGeneration()
            list = (await getTorrents(fields)).torrents
            state.fields = key
        }
        state.generation.value = generation
        state.failures.value = 0
        state.lastSuccessAt = sentAt
        return list
    } catch (err) {
        state.failures.value++
        // Deltas may have been missed while the daemon was unreachable: start over after it.
        state.full = true
        throw err
    }
}

// The enabled columns' fields, and the sort column's: the phone Filters sheet and the Settings
// default sort can pick a hidden column.
export function torrentListFields(prefs: UiPrefs): string[] {
    return listFields([
        ...prefs.columns.filter((c) => c.enabled).map((c) => c.id),
        prefs.sortColumn
    ])
}

/**
 * The list query's shared options. Only useServerPolling adds a refetchInterval; every other
 * observer reads. The fields are read on every run instead of being part of the key, so turning a
 * column on keeps the list on screen; useServerPolling then refetches it in full.
 */
export function torrentListQueryOptions(qc: QueryClient, store: ReturnType<typeof usePrefsStore>) {
    return {
        queryKey: queryKeys.torrents,
        queryFn: () => fetchList(qc, torrentListFields(store.prefs)),
        // The next poll is the retry.
        retry: 0
    }
}

export function useTorrentList() {
    const qc = useQueryClient()
    const query = useQuery({
        ...torrentListQueryOptions(qc, usePrefsStore()),
        // A reader: it fetches only when there is no data yet; useServerPolling polls.
        refetchInterval: false,
        staleTime: Infinity
    })
    return {
        torrents: computed<Torrent[]>(() => query.data.value ?? []),
        // A list has arrived. Unlike !isLoading, it stays false from a failed first load through
        // its retry.
        loaded: computed(() => query.data.value !== undefined),
        error: query.error,
        // Changes when a daemon restart has been seen and the list refetched for it.
        sessionGeneration: readonly(stateFor(qc).generation)
    }
}

// For mutations that add or remove torrents: a delta would not report every change.
export function requestFullTorrentRefresh(qc: QueryClient): void {
    stateFor(qc).full = true
    void qc.invalidateQueries({ queryKey: queryKeys.torrents })
}

export function torrentListFailures(qc: QueryClient): Readonly<Ref<number>> {
    return stateFor(qc).failures
}
