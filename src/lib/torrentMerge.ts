import type { Torrent, TorrentId } from './types'

// Untouched torrents keep their object identity so unchanged rows don't re-render.
export function mergeTorrents(
    prev: Torrent[],
    changed: Torrent[],
    removed: TorrentId[]
): Torrent[] {
    const byId = new Map<TorrentId, Torrent>(prev.map((t) => [t.id, t]))
    for (const c of changed) {
        const existing = byId.get(c.id)
        byId.set(c.id, existing ? { ...existing, ...c } : c)
    }
    for (const id of removed) byId.delete(id)
    return [...byId.values()]
}
