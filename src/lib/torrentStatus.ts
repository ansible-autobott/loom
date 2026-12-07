import { TorrentStatus } from './types'
import type { Torrent } from './types'

export type StatusFilter =
    'all' | 'active' | 'downloading' | 'complete' | 'stopped' | 'checking' | 'seeding' | 'error'

export const STATUS_FILTERS: StatusFilter[] = [
    'all',
    'active',
    'downloading',
    'complete',
    'stopped',
    'checking',
    'seeding',
    'error'
]

const hasError = (t: Torrent) => t.error !== undefined && t.error !== 0

export function matchesStatus(t: Torrent, f: StatusFilter): boolean {
    switch (f) {
        case 'all':
            return true
        case 'active':
            return (
                (t.rate_download ?? 0) > 0 ||
                (t.rate_upload ?? 0) > 0 ||
                t.status === TorrentStatus.Check
            )
        case 'downloading':
            return t.status === TorrentStatus.DownloadWait || t.status === TorrentStatus.Download
        case 'complete':
            return t.percent_done === 1
        case 'stopped':
            return t.status === TorrentStatus.Stopped
        case 'checking':
            return t.status === TorrentStatus.CheckWait || t.status === TorrentStatus.Check
        case 'seeding':
            return t.status === TorrentStatus.SeedWait || t.status === TorrentStatus.Seed
        case 'error':
            return hasError(t)
    }
}

const LABELS: Record<TorrentStatus, string> = {
    [TorrentStatus.Stopped]: 'Stopped',
    [TorrentStatus.CheckWait]: 'Queued to verify',
    [TorrentStatus.Check]: 'Verifying',
    [TorrentStatus.DownloadWait]: 'Queued',
    [TorrentStatus.Download]: 'Downloading',
    [TorrentStatus.SeedWait]: 'Queued to seed',
    [TorrentStatus.Seed]: 'Seeding'
}

export function statusLabel(t: Torrent): string {
    if (hasError(t)) return `Error: ${t.error_string ?? ''}`
    return t.status === undefined ? '' : (LABELS[t.status] ?? 'Unknown')
}
