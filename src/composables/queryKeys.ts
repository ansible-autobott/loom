import type { TorrentId } from '@/lib/types'

export const queryKeys = {
    torrents: ['torrents'] as const,
    torrentDetail: (id: TorrentId) => ['torrents', 'detail', id] as const,
    session: ['session'] as const,
    stats: ['session-stats'] as const,
    freeSpace: (path: string | undefined) => ['free-space', path] as const
}
