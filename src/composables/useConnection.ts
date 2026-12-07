import { computed, onScopeDispose, readonly, shallowRef } from 'vue'
import { hashKey, useQueryClient } from '@tanstack/vue-query'
import { UnsupportedVersionError } from '@/lib/transmission'
import { queryKeys } from './queryKeys'
import { torrentListFailures } from './useTorrentList'

const LOST_AFTER = 3
const listHash = hashKey(queryKeys.torrents)

// Reads the list query's state without observing it: another observer would start its own poll.
export function useConnection() {
    const qc = useQueryClient()
    const failures = torrentListFailures(qc)
    const error = shallowRef<unknown>(qc.getQueryState(queryKeys.torrents)?.error ?? null)
    onScopeDispose(
        qc.getQueryCache().subscribe(({ query }) => {
            // Settled fetches only: a fetch with no data yet clears the error while it runs, which
            // would blank the message on every retry.
            if (query.queryHash === listHash && query.state.fetchStatus === 'idle') {
                error.value = query.state.error
            }
        })
    )
    return {
        // Why the last list fetch failed, kept while the next one runs; null after a success.
        error: readonly(error),
        lost: computed(() => failures.value >= LOST_AFTER),
        unsupported: computed(() =>
            error.value instanceof UnsupportedVersionError ? error.value : null
        )
    }
}
