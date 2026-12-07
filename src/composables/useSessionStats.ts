import { useQuery } from '@tanstack/vue-query'
import { getSessionStats } from '@/lib/api'
import { queryKeys } from './queryKeys'

// Shared by the reader below and useServerPolling, the only observer that polls.
export function sessionStatsQueryOptions() {
    return {
        queryKey: queryKeys.stats,
        queryFn: () => getSessionStats()
    }
}

export function useSessionStats() {
    return useQuery({
        ...sessionStatsQueryOptions(),
        // A reader: it fetches only when there is no data yet; useServerPolling polls.
        refetchInterval: false,
        staleTime: Infinity
    })
}
