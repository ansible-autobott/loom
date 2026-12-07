import { computed, ref, type Ref } from 'vue'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/vue-query'
import { getTorrents } from '@/lib/api'
import { listFields } from '@/lib/columns'
import { mergeTorrents } from '@/lib/torrentMerge'
import type { Torrent } from '@/lib/types'
import { usePrefsStore } from '@/stores/prefs'
import { queryKeys } from './queryKeys'

// What the delta protocol remembers between polls. It describes one cache, so it is kept per
// QueryClient: a test's fresh client starts clean, and nothing leaks between clients.
interface ListState {
    // Joined field list of the last full fetch.
    fields: string
    // The next fetch must ask for every torrent.
    full: boolean
    // Consecutive failed fetches, read by useConnection.
    failures: Ref<number>
}

const states = new WeakMap<QueryClient, ListState>()

function stateFor(qc: QueryClient): ListState {
    let state = states.get(qc)
    if (!state) {
        state = { fields: '', full: false, failures: ref(0) }
        states.set(qc, state)
    }
    return state
}

async function fetchList(qc: QueryClient, fields: string[]): Promise<Torrent[]> {
    const state = stateFor(qc)
    const key = fields.join(',')
    const cached = qc.getQueryData<Torrent[]>(queryKeys.torrents)
    try {
        let list: Torrent[]
        if (!cached || state.full || key !== state.fields) {
            list = (await getTorrents(fields)).torrents
            state.fields = key
            state.full = false
        } else {
            const { torrents, removed } = await getTorrents(fields, 'recently_active')
            // An id the cache never saw means a torrent was added elsewhere or the daemon restarted
            // and renumbered them. Deltas cannot drop the stale ids, so the next poll is full.
            const known = new Set(cached.map((t) => t.id))
            if (torrents.some((t) => !known.has(t.id))) state.full = true
            list = mergeTorrents(cached, torrents, removed ?? [])
        }
        state.failures.value = 0
        return list
    } catch (err) {
        state.failures.value++
        // Deltas may have been missed while the daemon was unreachable: start over after it.
        state.full = true
        throw err
    }
}

export function useTorrentList() {
    const qc = useQueryClient()
    const store = usePrefsStore()
    // The fields are read on every run instead of being part of the key, so turning a column on
    // keeps the list on screen and only makes the next fetch a full one.
    const query = useQuery({
        queryKey: queryKeys.torrents,
        queryFn: () =>
            fetchList(
                qc,
                listFields(store.prefs.columns.filter((c) => c.enabled).map((c) => c.id))
            ),
        refetchInterval: computed(() => store.prefs.pollIntervalMs),
        // The next poll is the retry.
        retry: 0
    })
    return {
        torrents: computed<Torrent[]>(() => query.data.value ?? []),
        isLoading: query.isLoading,
        error: query.error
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
