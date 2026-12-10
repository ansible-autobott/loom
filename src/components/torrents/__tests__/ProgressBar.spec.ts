import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { TorrentStatus, type Torrent } from '@/lib/types'
import ProgressBar from '../ProgressBar.vue'

const T: Torrent = {
    id: 7,
    name: 'Some.Linux.iso',
    status: TorrentStatus.Seed,
    percent_done: 0.425
}

describe('ProgressBar', () => {
    it('shows the percent and the status above the bar by default', () => {
        const bar = mount(ProgressBar, { props: { torrent: T } })
        expect(bar.find('.torrent-progress-text').text()).toContain('42.5%')
        expect(bar.find('.torrent-progress-text').text()).toContain('Seeding')
        expect(bar.attributes('title')).toBeUndefined()
    })

    it('draws only the bar when compact, the percent and the status still reachable', () => {
        const bar = mount(ProgressBar, { props: { torrent: T, compact: true } })
        expect(bar.find('.torrent-progress-text').exists()).toBe(false)
        expect(bar.text()).toBe('')
        expect(bar.attributes('title')).toBe('42.5%, Seeding')

        const track = bar.find('[role="progressbar"]')
        expect(track.classes()).toContain('torrent-progress-track')
        expect(track.attributes('aria-valuenow')).toBe('43')
        expect(track.attributes('aria-valuetext')).toBe('42.5%, Seeding')
        expect(bar.classes()).toContain('tone-seeding')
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
