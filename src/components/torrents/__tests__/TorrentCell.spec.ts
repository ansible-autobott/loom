import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import type { ColumnId } from '@/lib/columns'
import { formatDate } from '@/lib/format'
import { TorrentStatus, type Torrent, type TrackerStat } from '@/lib/types'
import { usePrefsStore } from '@/stores/prefs'
import TorrentCell from '../TorrentCell.vue'
import ProgressBar from '../ProgressBar.vue'

const T: Torrent = {
    id: 7,
    name: 'Some.Linux.iso',
    status: TorrentStatus.Download,
    percent_done: 0.425,
    rate_download: 1_500_000,
    rate_upload: 0,
    eta: 3700,
    size_when_done: 2_500_000_000,
    downloaded_ever: 1_000_000_000,
    uploaded_ever: 0,
    peers_connected: 12,
    peers_sending_to_us: 5,
    peers_getting_from_us: 2,
    added_date: 1_700_000_000,
    upload_ratio: 1.5,
    labels: ['linux', 'iso'],
    is_private: true,
    hash_string: 'abc123',
    trackers: [
        {
            announce: 'https://tracker.example.org/announce',
            id: 0,
            scrape: '',
            sitename: '',
            tier: 0
        },
        { announce: 'udp://tracker.example.org:6969', id: 1, scrape: '', sitename: '', tier: 1 },
        { announce: 'http://other.net/a', id: 2, scrape: '', sitename: '', tier: 2 }
    ],
    tracker_stats: [
        { seeder_count: 40, leecher_count: -1 },
        { seeder_count: 7, leecher_count: 3 }
    ] as TrackerStat[]
}

const text = (column: ColumnId, torrent: Torrent = T) =>
    mount(TorrentCell, { props: { torrent, column } }).text()

describe('TorrentCell', () => {
    beforeEach(() => {
        localStorage.clear()
        setActivePinia(createPinia())
    })

    it('formats speeds, sizes and the ETA', () => {
        expect(text('download-speed')).toBe('1.5 MB/s')
        expect(text('size')).toBe('2.50 GB')
        expect(text('downloaded')).toBe('1.00 GB')
        expect(text('eta')).toBe('1h 1m')
        expect(text('ratio')).toBe('1.50')
        expect(text('percent')).toBe('42.5%')
    })

    it('shows the peers as "<some> of <connected>"', () => {
        expect(text('downloading-from')).toBe('5 of 12')
        expect(text('seeding-to')).toBe('2 of 12')
    })

    it('formats dates with the 24-hour pref', () => {
        expect(text('added')).toBe(formatDate(1_700_000_000, true))
        usePrefsStore().set('notation24h', false)
        expect(text('added')).toBe(formatDate(1_700_000_000, false))
        expect(text('done')).toBe('')
    })

    it('lists each tracker host once', () => {
        expect(text('trackers')).toBe('example.org, other.net')
    })

    it('shows the largest tracker counts for seeders and leechers', () => {
        expect(text('seeders')).toBe('40')
        expect(text('leechers')).toBe('3')
    })

    it('draws labels as chips and a lock for a private torrent', () => {
        const labels = mount(TorrentCell, { props: { torrent: T, column: 'labels' } })
        expect(labels.findAll('.cell-chip').map((c) => c.text())).toEqual(['linux', 'iso'])

        const priv = (is_private: boolean) =>
            mount(TorrentCell, { props: { torrent: { ...T, is_private }, column: 'private' } })
        // A named image to assistive tech: an aria-label alone is not read on a bare <i>.
        const lock = priv(true).get('.pi-lock')
        expect(lock.attributes('role')).toBe('img')
        expect(lock.attributes('aria-label')).toBe('Private')
        expect(priv(false).find('.pi-lock').exists()).toBe(false)
    })

    it('shows the status label and plain text columns', () => {
        expect(text('status')).toBe('Downloading')
        expect(text('hash')).toBe('abc123')
        expect(text('name')).toBe('Some.Linux.iso')
    })

    it('colours only a moving transfer', () => {
        const up = mount(TorrentCell, { props: { torrent: T, column: 'upload-speed' } })
        expect(up.find('.speed-up').exists()).toBe(false)
        const down = mount(TorrentCell, { props: { torrent: T, column: 'download-speed' } })
        expect(down.find('.speed-down').exists()).toBe(true)
    })

    it('draws the progress as a compact bar, the percent and the status kept for assistive tech', () => {
        const cell = mount(TorrentCell, { props: { torrent: T, column: 'progress' } })
        const bar = cell.findComponent(ProgressBar)
        expect(bar.props('compact')).toBe(true)
        expect(bar.text()).toBe('')
        expect(bar.attributes('title')).toBe('42.5%, Downloading')
        const track = bar.find('[role="progressbar"]')
        expect(track.attributes('aria-valuenow')).toBe('43')
        expect(track.attributes('aria-valuetext')).toBe('42.5%, Downloading')
        expect(bar.find('.torrent-progress-fill').attributes('style')).toContain('width: 42.5%')
    })

    it('gives each state of the progress bar its own tone', () => {
        const tone = (t: Partial<Torrent>) =>
            mount(ProgressBar, { props: { torrent: { ...T, ...t } } }).classes()
        expect(tone({ status: TorrentStatus.Download })).toContain('tone-downloading')
        expect(tone({ status: TorrentStatus.Seed })).toContain('tone-seeding')
        expect(tone({ status: TorrentStatus.Stopped })).toContain('tone-stopped')
        expect(tone({ status: TorrentStatus.Check })).toContain('tone-checking')
        expect(tone({ status: TorrentStatus.Seed, error: 2, error_string: 'x' })).toContain(
            'tone-error'
        )
    })
})
