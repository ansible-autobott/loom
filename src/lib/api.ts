import { rpc } from '@/lib/rpc'
import type {
    FreeSpace,
    Session,
    SessionSetArgs,
    SessionStats,
    Torrent,
    TorrentAddArgs,
    TorrentId,
    TorrentRef,
    TorrentSetArgs
} from '@/lib/types'

export type TorrentAction =
    'torrent_start' | 'torrent_start_now' | 'torrent_stop' | 'torrent_verify' | 'torrent_reannounce'

// Goes up when the daemon restarts; see TransmissionClient.sessionGeneration.
export function sessionGeneration(): number {
    return rpc.sessionGeneration
}

export async function getTorrents(
    fields: string[],
    ids?: TorrentId[] | 'recently_active'
): Promise<{ torrents: Torrent[]; removed?: TorrentId[] }> {
    const params: Record<string, unknown> = { fields }
    if (ids !== undefined) params.ids = ids
    return rpc.call('torrent_get', params)
}

export async function torrentAction(method: TorrentAction, ids: TorrentId[]): Promise<void> {
    await rpc.call(method, { ids })
}

export async function removeTorrents(ids: TorrentId[], deleteLocalData: boolean): Promise<void> {
    await rpc.call('torrent_remove', { ids, delete_local_data: deleteLocalData })
}

export async function setLocation(
    ids: TorrentId[],
    location: string,
    move: boolean
): Promise<void> {
    await rpc.call('torrent_set_location', { ids, location, move })
}

export async function setTorrents(ids: TorrentId[], args: TorrentSetArgs): Promise<void> {
    await rpc.call('torrent_set', { ids, ...args })
}

export async function addTorrent(
    args: TorrentAddArgs
): Promise<{ added?: TorrentRef; duplicate?: TorrentRef }> {
    const result = await rpc.call<{ torrent_added?: TorrentRef; torrent_duplicate?: TorrentRef }>(
        'torrent_add',
        { ...args }
    )
    return { added: result.torrent_added, duplicate: result.torrent_duplicate }
}

export async function queueMove(
    direction: 'top' | 'up' | 'down' | 'bottom',
    ids: TorrentId[]
): Promise<void> {
    await rpc.call(`queue_move_${direction}`, { ids })
}

export async function getSession(fields?: (keyof Session)[]): Promise<Session> {
    return rpc.call('session_get', fields ? { fields } : {})
}

export async function setSession(args: SessionSetArgs): Promise<void> {
    await rpc.call('session_set', { ...args })
}

export async function getSessionStats(): Promise<SessionStats> {
    return rpc.call('session_stats')
}

export async function getFreeSpace(path: string): Promise<FreeSpace> {
    return rpc.call('free_space', { path })
}

export async function testPort(
    ipProtocol: 'ipv4' | 'ipv6'
): Promise<{ port_is_open: boolean; ip_protocol?: string }> {
    return rpc.call('port_test', { ip_protocol: ipProtocol })
}

export async function updateBlocklist(): Promise<{ blocklist_size: number }> {
    return rpc.call('blocklist_update')
}
