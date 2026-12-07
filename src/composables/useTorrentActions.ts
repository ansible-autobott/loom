import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useToast } from 'primevue/usetoast'
import {
    addTorrent,
    getTorrents,
    queueMove,
    removeTorrents,
    setLocation,
    setTorrents,
    torrentAction,
    type TorrentAction
} from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import type { Priority, TorrentAddArgs, TorrentId, TorrentSetArgs } from '@/lib/types'
import { queryKeys } from './queryKeys'
import { requestFullTorrentRefresh } from './useTorrentList'

// Tells a clipboard failure apart from a failed magnet fetch, which keeps its own message.
class ClipboardError extends Error {}

export function useTorrentActions() {
    const qc = useQueryClient()
    const toast = useToast()

    const onError = (err: unknown) => {
        toast.add({ severity: 'error', summary: errorMessage(err), life: 5000 })
    }
    // Refetched even after a failure, so the list falls back to what the daemon really has.
    const refetchList = () => qc.invalidateQueries({ queryKey: queryKeys.torrents })

    const simple = <V>(fn: (vars: V) => Promise<unknown>) =>
        useMutation({ mutationFn: fn, onSettled: refetchList, onError })
    const byAction = (method: TorrentAction) =>
        simple((ids: TorrentId[]) => torrentAction(method, ids))

    return {
        start: byAction('torrent_start'),
        startNow: byAction('torrent_start_now'),
        stop: byAction('torrent_stop'),
        verify: byAction('torrent_verify'),
        reannounce: byAction('torrent_reannounce'),
        remove: useMutation({
            mutationFn: (v: { ids: TorrentId[]; deleteLocalData: boolean }) =>
                removeTorrents(v.ids, v.deleteLocalData),
            onSettled: () => requestFullTorrentRefresh(qc),
            onError
        }),
        setLabels: simple((v: { ids: TorrentId[]; labels: string[] }) =>
            setTorrents(v.ids, { labels: v.labels })
        ),
        setLocation: simple((v: { ids: TorrentId[]; location: string; move: boolean }) =>
            setLocation(v.ids, v.location, v.move)
        ),
        setPriority: simple((v: { ids: TorrentId[]; priority: Priority }) =>
            setTorrents(v.ids, { bandwidth_priority: v.priority })
        ),
        queueMove: simple((v: { ids: TorrentId[]; direction: 'top' | 'up' | 'down' | 'bottom' }) =>
            queueMove(v.direction, v.ids)
        ),
        setTorrent: useMutation({
            mutationFn: (v: { ids: TorrentId[]; args: TorrentSetArgs }) =>
                setTorrents(v.ids, v.args),
            onSettled: (_data, _err, v) => {
                for (const id of v.ids) {
                    void qc.invalidateQueries({ queryKey: queryKeys.torrentDetail(id) })
                }
                return refetchList()
            },
            onError
        }),
        add: useMutation({
            mutationFn: (args: TorrentAddArgs) => addTorrent(args),
            onSuccess: ({ added, duplicate }) => {
                if (added) {
                    toast.add({ severity: 'success', summary: `Added: ${added.name}`, life: 3000 })
                } else if (duplicate) {
                    toast.add({
                        severity: 'info',
                        summary: `Already added: ${duplicate.name}`,
                        life: 3000
                    })
                }
            },
            onSettled: () => requestFullTorrentRefresh(qc),
            onError
        }),
        copyMagnet: useMutation({
            mutationFn: async (ids: TorrentId[]) => {
                const { torrents } = await getTorrents(['id', 'magnet_link'], ids)
                const byId = new Map(torrents.map((t) => [t.id, t.magnet_link]))
                const links = ids.flatMap((id) => byId.get(id) ?? [])
                try {
                    await navigator.clipboard.writeText(links.join('\n'))
                } catch {
                    throw new ClipboardError()
                }
                return links.length
            },
            onSuccess: (count) => {
                toast.add({
                    severity: 'success',
                    summary: `Copied ${count} magnet link(s)`,
                    life: 3000
                })
            },
            onError: (err: unknown) => {
                if (err instanceof ClipboardError) {
                    toast.add({
                        severity: 'error',
                        summary: 'Could not copy to the clipboard.',
                        life: 5000
                    })
                } else onError(err)
            }
        })
    }
}
