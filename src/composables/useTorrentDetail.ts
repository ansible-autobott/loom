import { computed, readonly, shallowRef, watch, type Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { getTorrents } from '@/lib/api'
import type { Torrent, TorrentId } from '@/lib/types'
import { usePrefsStore } from '@/stores/prefs'
import { queryKeys } from './queryKeys'

// The General tab's fields, then what the Files, Peers and Trackers tabs read.
export const DETAIL_FIELDS = [
    'id',
    'name',
    'hash_string',
    'total_size',
    'size_when_done',
    'percent_done',
    'added_date',
    'done_date',
    'date_created',
    'comment',
    'creator',
    'is_private',
    'error',
    'error_string',
    'download_dir',
    'queue_position',
    'labels',
    'peers_connected',
    'peers_sending_to_us',
    'peers_getting_from_us',
    'downloaded_ever',
    'uploaded_ever',
    'upload_ratio',
    'download_limit',
    'download_limited',
    'upload_limit',
    'upload_limited',
    'honors_session_limits',
    'peer_limit',
    'seed_ratio_mode',
    'seed_ratio_limit',
    'seed_idle_mode',
    'seed_idle_limit',
    'sequential_download',
    'status',
    'files',
    'file_stats',
    'peers',
    'tracker_stats',
    'tracker_list'
]

/**
 * One torrent's full detail. It polls itself, the one exception to "only the shell polls": the
 * list poll does not carry these fields, and it runs only while the detail panel has an id open.
 */
export function useTorrentDetail(id: Ref<TorrentId | null>) {
    const store = usePrefsStore()
    const query = useQuery({
        // The placeholder id is never fetched: `enabled` is off while there is no id.
        queryKey: computed(() => queryKeys.torrentDetail(id.value ?? -1)),
        queryFn: async () => {
            const { torrents } = await getTorrents(DETAIL_FIELDS, [id.value as TorrentId])
            // null, not undefined: a query may not resolve to undefined. It means "gone".
            return torrents[0] ?? null
        },
        enabled: computed(() => id.value !== null),
        refetchInterval: computed(() => store.prefs.pollIntervalMs),
        // The panel follows the selection, one query per torrent shown: one it has left soon goes,
        // while one it comes back to shortly after still draws at once.
        gcTime: 30_000,
        retry: 0
    })
    // The last settled error: a fetch with no data yet clears the query's own error while it runs,
    // which would swap the message for the spinner on every poll.
    const error = shallowRef<unknown>(null)
    watch(
        [query.error, query.isFetching],
        ([err, fetching]) => {
            if (!fetching) error.value = err
        },
        { immediate: true }
    )
    return {
        torrent: computed<Torrent | undefined>(() => query.data.value ?? undefined),
        error: readonly(error),
        isLoading: query.isLoading,
        // A fetch that worked: with no torrent, the daemon no longer has it.
        isSuccess: query.isSuccess
    }
}
