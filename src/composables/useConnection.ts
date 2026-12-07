import { computed, onScopeDispose, shallowRef } from 'vue'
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
            if (query.queryHash === listHash) error.value = query.state.error
        })
    )
    return {
        lost: computed(() => failures.value >= LOST_AFTER),
        unsupported: computed(() =>
            error.value instanceof UnsupportedVersionError ? error.value : null
        )
    }
}
