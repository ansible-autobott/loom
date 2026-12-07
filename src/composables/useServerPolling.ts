import { computed, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { usePrefsStore } from '@/stores/prefs'
import { useConnection } from './useConnection'
import { sessionQueryOptions } from './useSession'
import { sessionStatsQueryOptions } from './useSessionStats'
import {
    requestFullTorrentRefresh,
    torrentListFields,
    torrentListQueryOptions
} from './useTorrentList'

const SESSION_INTERVAL_MS = 30_000

/**
 * The one owner of the polls. Each observer with a refetchInterval runs its own timer, so readers
 * mounted at different times would each add requests; the shell calls this once and every other
 * component only reads (useTorrentList, useSessionStats, useSession).
 */
export function useServerPolling(): void {
    const qc = useQueryClient()
    const store = usePrefsStore()
    const { unsupported } = useConnection()
    // An unsupported daemon gets no further calls.
    const enabled = computed(() => !unsupported.value)
    const interval = computed(() => store.prefs.pollIntervalMs)

    useQuery({ ...torrentListQueryOptions(qc, store), enabled, refetchInterval: interval })
    useQuery({ ...sessionStatsQueryOptions(), enabled, refetchInterval: interval })
    useQuery({ ...sessionQueryOptions(), enabled, refetchInterval: SESSION_INTERVAL_MS })

    // A new column or sort column would stay blank until the next poll: fetch its fields now.
    watch(
        () => torrentListFields(store.prefs).join(','),
        () => requestFullTorrentRefresh(qc)
    )
}
