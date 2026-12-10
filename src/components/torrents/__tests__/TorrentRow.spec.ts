import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { cellClass, cellText } from '@/lib/cells'
import { COLUMNS, type ColumnId } from '@/lib/columns'
import { formatDate } from '@/lib/format'
import { TorrentStatus, type Torrent } from '@/lib/types'
import TorrentRow from '../TorrentRow.vue'
import ProgressBar from '../ProgressBar.vue'
import TorrentStackedCell from '../TorrentStackedCell.vue'

// The cell rules, watched: the row asks them only for the cells it draws as text.
vi.mock('@/lib/cells', async (importOriginal) => {
    const cells = await importOriginal<typeof import('@/lib/cells')>()
    return { ...cells, cellText: vi.fn(cells.cellText), cellClass: vi.fn(cells.cellClass) }
})

const T: Torrent = {
    id: 7,
    name: 'Some.Linux.iso',
    status: TorrentStatus.Download,
    percent_done: 0.425,
    rate_download: 1_500_000,
    rate_upload: 0,
    eta: 3700,
    size_when_done: 2_500_000_000,
    added_date: 1_700_000_000,
    labels: ['linux', 'iso'],
    is_private: true
}

const DEFS = new Map(COLUMNS.map((c) => [c.id, c]))
const columnsOf = (...ids: ColumnId[]) => ids.map((id) => DEFS.get(id)!)

// The table around the row: a <tr> mounted on its own lands in no table.
function mountRow(props: Partial<InstanceType<typeof TorrentRow>['$props']> = {}) {
    const wrapper = mount(
        {
            components: { TorrentRow },
            props: ['rowProps'],
            template: '<table><tbody><TorrentRow v-bind="rowProps" /></tbody></table>'
        },
        {
            props: {
                rowProps: {
                    torrent: T,
                    columns: columnsOf('name', 'progress', 'download-speed', 'added'),
                    index: 0,
                    selected: false,
                    h24: true,
                    swap: false,
                    ...props
                }
            }
        }
    )
    return wrapper.get('tr')
}

describe('TorrentRow', () => {
    beforeEach(() => {
        localStorage.clear()
        setActivePinia(createPinia())
    })

    it('marks the row for the grid: its id, its place, its role', () => {
        const row = mountRow({ index: 4 })
        expect(row.attributes('role')).toBe('row')
        expect(row.attributes('id')).toBe('torrent-row-7')
        expect(row.attributes('data-row-id')).toBe('7')
        // Row 1 is the header row.
        expect(row.attributes('aria-rowindex')).toBe('6')
        expect(row.classes()).toContain('tt-row')
    })

    it('draws one gridcell per column, in the columns order', () => {
        const row = mountRow()
        const cells = row.findAll('td')
        expect(cells.map((td) => td.attributes('role'))).toEqual(Array(4).fill('gridcell'))
        expect(cells[0].text()).toBe('Some.Linux.iso')
        expect(cells[1].findComponent(ProgressBar).exists()).toBe(true)
        expect(cells[2].text()).toBe('1.5 MB/s')
        expect(cells[3].text()).toBe(formatDate(1_700_000_000, true))

        const reordered = mountRow({ columns: columnsOf('added', 'name') }).findAll('td')
        expect(reordered.map((td) => td.text())).toEqual([
            formatDate(1_700_000_000, true),
            'Some.Linux.iso'
        ])
    })

    it('aligns the right-aligned columns right', () => {
        const cells = mountRow().findAll('td')
        expect(cells.map((td) => td.classes('align-right'))).toEqual([false, false, true, false])
    })

    it('gives each text cell its text, its title and its classes', () => {
        const cells = mountRow().findAll('td .cell-text')
        expect(cells.map((c) => c.attributes('title'))).toEqual([
            'Some.Linux.iso',
            '1.5 MB/s',
            formatDate(1_700_000_000, true)
        ])
        expect(cells.map((c) => c.classes().filter((k) => k !== 'cell-text'))).toEqual([
            ['cell-name'],
            ['cell-data', 'speed-down'],
            ['cell-data']
        ])
    })

    it('writes dates in 12-hour notation when h24 is off', () => {
        const row = mountRow({ h24: false, columns: columnsOf('added') })
        expect(row.text()).toBe(formatDate(1_700_000_000, false))
    })

    it('colours only a moving transfer, the colours swapped by swap', () => {
        const speeds = columnsOf('download-speed', 'upload-speed')
        const classes = (props: Partial<Torrent>, swap: boolean) =>
            mountRow({ torrent: { ...T, ...props }, columns: speeds, swap })
                .findAll('.cell-text')
                .map((c) => (c.classes('speed-down') ? 'down' : c.classes('speed-up') ? 'up' : ''))
        expect(classes({ rate_upload: 0 }, false)).toEqual(['down', ''])
        expect(classes({ rate_upload: 2000 }, false)).toEqual(['down', 'up'])
        expect(classes({ rate_upload: 2000 }, true)).toEqual(['up', 'down'])
        expect(classes({ rate_download: 0, rate_upload: 0 }, false)).toEqual(['', ''])
    })

    it('draws labels as chips and a lock for a private torrent', () => {
        const columns = columnsOf('labels', 'private')
        const row = mountRow({ columns })
        expect(row.findAll('.cell-labels .cell-chip').map((c) => c.text())).toEqual([
            'linux',
            'iso'
        ])
        // A named image to assistive tech: an aria-label alone is not read on a bare <i>.
        const lock = row.get('.cell-private .pi-lock')
        expect(lock.attributes('role')).toBe('img')
        expect(lock.attributes('aria-label')).toBe('Private')

        const plain = mountRow({ torrent: { ...T, is_private: false, labels: undefined }, columns })
        expect(plain.find('.cell-chip').exists()).toBe(false)
        expect(plain.find('.pi-lock').exists()).toBe(false)
        expect(plain.findAll('td')).toHaveLength(2)
    })

    // The hot path of a scroll: a cell drawn as an element works out no text and no classes.
    it('works out text and classes only for the cells drawn as text', () => {
        vi.mocked(cellText).mockClear()
        vi.mocked(cellClass).mockClear()
        mountRow({ columns: columnsOf('progress', 'name', 'labels', 'private') })
        expect(vi.mocked(cellText).mock.calls.map(([, id]) => id)).toEqual(['name'])
        expect(vi.mocked(cellClass).mock.calls.map(([, id]) => id)).toEqual(['name'])
    })

    it('draws the progress as a compact bar, the percent and the status kept for assistive tech', () => {
        const bar = mountRow({ columns: columnsOf('progress') }).findComponent(ProgressBar)
        expect(bar.props('compact')).toBe(true)
        expect(bar.text()).toBe('')
        expect(bar.attributes('title')).toBe('42.5%, Downloading')
        const track = bar.get('[role="progressbar"]')
        expect(track.attributes('aria-valuenow')).toBe('43')
        expect(track.attributes('aria-valuetext')).toBe('42.5%, Downloading')
        expect(bar.get('.torrent-progress-fill').attributes('style')).toContain('width: 42.5%')
    })

    it('marks a stopped torrent', () => {
        expect(mountRow().classes()).not.toContain('is-stopped')
        const stopped = mountRow({ torrent: { ...T, status: TorrentStatus.Stopped } })
        expect(stopped.classes()).toContain('is-stopped')
    })

    it('says whether it is selected, and marks the cursor row', () => {
        const plain = mountRow()
        expect(plain.attributes('aria-selected')).toBe('false')
        expect(plain.classes()).not.toContain('is-selected')
        expect(plain.classes()).not.toContain('is-cursor')

        const selected = mountRow({ selected: true, cursor: true })
        expect(selected.attributes('aria-selected')).toBe('true')
        expect(selected.classes()).toContain('is-selected')
        expect(selected.classes()).toContain('is-cursor')
    })

    it('draws the stacked row as one cell holding the card, with no header row before it', () => {
        const row = mountRow({ stacked: true, index: 4 })
        const cells = row.findAll('td')
        expect(cells).toHaveLength(1)
        expect(cells[0].attributes('role')).toBe('gridcell')
        expect(cells[0].findComponent(TorrentStackedCell).props('torrent')).toEqual(T)
        expect(row.attributes('aria-rowindex')).toBe('5')
    })
})
