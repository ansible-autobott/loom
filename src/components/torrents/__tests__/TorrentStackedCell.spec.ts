import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { TorrentStatus, type Torrent } from '@/lib/types'
import TorrentStackedCell from '../TorrentStackedCell.vue'

const T: Torrent = {
    id: 7,
    name: 'Some.Linux.iso',
    status: TorrentStatus.Download,
    percent_done: 0.425,
    rate_download: 1_500_000,
    rate_upload: 0,
    eta: 3700
}

describe('TorrentStackedCell', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
    })

    // A bare <i> with a label is not read reliably: each labelled icon is an image.
    it('reads the speed and ETA icons as labelled images', () => {
        const cell = mount(TorrentStackedCell, { props: { torrent: T } })
        const icons = cell.findAll('.stacked-figure i')
        expect(icons.map((i) => i.attributes('aria-label'))).toEqual([
            'Download speed',
            'Upload speed',
            'ETA'
        ])
        for (const icon of icons) expect(icon.attributes('role')).toBe('img')
    })
})
