import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { getSessionStats } from '@/lib/api'
import { usePrefsStore } from '@/stores/prefs'
import { queryKeys } from './queryKeys'

export function useSessionStats() {
    const store = usePrefsStore()
    return useQuery({
        queryKey: queryKeys.stats,
        queryFn: () => getSessionStats(),
        refetchInterval: computed(() => store.prefs.pollIntervalMs)
    })
}
