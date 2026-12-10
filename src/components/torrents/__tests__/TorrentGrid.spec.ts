import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick, ref } from 'vue'
import { ROW_HEIGHT, ROW_HEIGHT_STACKED } from '@/lib/columnLayout'
import type { ColumnPref } from '@/lib/config'
import { TorrentStatus, type Torrent } from '@/lib/types'
import { useListViewStore } from '@/stores/listView'
import { usePrefsStore } from '@/stores/prefs'
import TorrentGrid from '../TorrentGrid.vue'
import TorrentRow from '../TorrentRow.vue'

const viewport = vi.hoisted(() => ({ mobile: undefined as unknown as { value: boolean } }))

vi.mock('@/composables/useBreakpoints', () => ({
    useBreakpoints: () => ({ isMobile: viewport.mobile })
}))

const torrents = (count: number): Torrent[] =>
    Array.from({ length: count }, (_, i) => ({
        id: i + 1,
        name: `torrent ${i + 1}`,
        status: TorrentStatus.Download,
        percent_done: 0.5
    }))

// The scroller's height in px: 20 desktop rows, 10 stacked ones.
const VIEW_HEIGHT = 640
const OVERSCAN = 10

// jsdom lays nothing out. The virtualizer reads the scroller's size from clientWidth and
// clientHeight, and its scroll range from scrollHeight; the box is given a size, and a scroll range
// as tall as the rows. Only the scroller: every other element keeps jsdom's zeros.
let scrollHeight = 0
const ownScrollTo = (Element.prototype as Partial<Element>).scrollTo
function sizeTheScroller() {
    const sized = (el: Element) => el.classList.contains('tt-scroller')
    const size = (name: 'clientWidth' | 'clientHeight' | 'scrollHeight', value: () => number) => {
        const own = Object.getOwnPropertyDescriptor(Element.prototype, name)!.get!
        vi.spyOn(Element.prototype, name, 'get').mockImplementation(function (this: Element) {
            return sized(this) ? value() : own.call(this)
        })
    }
    size('clientWidth', () => 1000)
    size('clientHeight', () => VIEW_HEIGHT)
    size('scrollHeight', () => scrollHeight)
    // jsdom has no Element.scrollTo: the virtualizer calls it on mount to keep its place.
    Element.prototype.scrollTo = function (this: Element, options?: ScrollToOptions | number) {
        if (typeof options === 'object' && options.top !== undefined) this.scrollTop = options.top
        this.dispatchEvent(new Event('scroll'))
    } as Element['scrollTo']
}

let wrapper: VueWrapper | undefined

async function mountGrid(rows: Torrent[]) {
    scrollHeight = rows.length * (viewport.mobile.value ? ROW_HEIGHT_STACKED : ROW_HEIGHT)
    wrapper = mount(TorrentGrid, { props: { rows }, attachTo: document.body })
    await flushPromises()
    return wrapper
}

const scroller = () => wrapper!.get<HTMLElement>('.tt-scroller')
const drawnIds = () =>
    wrapper!.findAll('tr.tt-row').map((tr) => Number(tr.attributes('data-row-id')))
const spacer = (which: 'top' | 'bottom') => {
    const td = wrapper!.find<HTMLElement>(`tr.tt-spacer-${which} td`)
    return td.exists() ? td.element.style.height : undefined
}

async function scrollTo(top: number) {
    const el = scroller().element
    el.scrollTop = top
    el.dispatchEvent(new Event('scroll'))
    await nextTick()
}

const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i)

describe('TorrentGrid', () => {
    beforeEach(() => {
        localStorage.clear()
        setActivePinia(createPinia())
        viewport.mobile = ref(false)
        sizeTheScroller()
    })
    afterEach(() => {
        wrapper?.unmount()
        wrapper = undefined
        vi.restoreAllMocks()
        if (ownScrollTo) Element.prototype.scrollTo = ownScrollTo
        else delete (Element.prototype as Partial<Element>).scrollTo
        document.body.innerHTML = ''
    })

    it('is a focusable grid that sets the row height for its stylesheet', async () => {
        await mountGrid(torrents(3))
        const grid = scroller()
        expect(grid.attributes('role')).toBe('grid')
        expect(grid.attributes('tabindex')).toBe('0')
        expect(grid.attributes('aria-multiselectable')).toBe('true')
        // The rows and the header row.
        expect(grid.attributes('aria-rowcount')).toBe('4')
        expect(grid.element.style.getPropertyValue('--row-height')).toBe(`${ROW_HEIGHT}px`)
        expect(wrapper!.get('table.tt-table').attributes('role')).toBe('presentation')
    })

    it('draws 2,000 rows as a window of them, with a spacer for the rest', async () => {
        await mountGrid(torrents(2000))
        const shown = VIEW_HEIGHT / ROW_HEIGHT + OVERSCAN
        expect(drawnIds()).toEqual(range(1, shown))
        expect(spacer('top')).toBeUndefined()
        expect(spacer('bottom')).toBe(`${(2000 - shown) * ROW_HEIGHT}px`)
    })

    it('moves the window and the spacers on a scroll', async () => {
        await mountGrid(torrents(2000))
        await scrollTo(100 * ROW_HEIGHT)

        const first = 100 - OVERSCAN + 1
        const last = 100 + VIEW_HEIGHT / ROW_HEIGHT + OVERSCAN
        expect(drawnIds()).toEqual(range(first, last))
        expect(spacer('top')).toBe(`${(first - 1) * ROW_HEIGHT}px`)
        expect(spacer('bottom')).toBe(`${(2000 - last) * ROW_HEIGHT}px`)

        await scrollTo(2000 * ROW_HEIGHT - VIEW_HEIGHT)
        expect(drawnIds().at(-1)).toBe(2000)
        expect(spacer('bottom')).toBeUndefined()
    })

    it('spans every column with a spacer', async () => {
        await mountGrid(torrents(2000))
        const enabled = usePrefsStore().prefs.columns.filter((c) => c.enabled).length
        expect(wrapper!.get('tr.tt-spacer-bottom').attributes('aria-hidden')).toBe('true')
        expect(wrapper!.get('tr.tt-spacer-bottom td').attributes('colspan')).toBe(`${enabled}`)
    })

    it('hands each row its place, its selection and the prefs', async () => {
        usePrefsStore().set('notation24h', false)
        usePrefsStore().set('switchSpeedColors', true)
        useListViewStore().select([2])
        await mountGrid(torrents(3))
        const rows = wrapper!.findAllComponents(TorrentRow)
        expect(rows.map((r) => r.props('index'))).toEqual([0, 1, 2])
        expect(rows.map((r) => r.props('selected'))).toEqual([false, true, false])
        expect(rows.map((r) => [r.props('h24'), r.props('swap'), r.props('stacked')])).toEqual(
            Array(3).fill([false, true, false])
        )
        expect(rows[0].props('columns').map((c) => c.id)).toEqual(
            usePrefsStore()
                .prefs.columns.filter((c) => c.enabled)
                .map((c) => c.id)
        )

        useListViewStore().select([3])
        await nextTick()
        expect(rows.map((r) => r.props('selected'))).toEqual([false, false, true])
    })

    it('follows a new order of the rows', async () => {
        const list = torrents(3)
        await mountGrid(list)
        await wrapper!.setProps({ rows: [list[2], list[0], list[1]] })
        expect(drawnIds()).toEqual([3, 1, 2])
    })

    it('draws no row when there are none', async () => {
        await mountGrid([])
        expect(wrapper!.findAll('tr')).toHaveLength(0)
        expect(scroller().attributes('aria-rowcount')).toBe('1')
    })

    describe('stacked, on a phone', () => {
        beforeEach(() => {
            viewport.mobile.value = true
        })

        it('draws stacked rows at their own height, the window virtualized too', async () => {
            await mountGrid(torrents(2000))
            const grid = scroller()
            expect(grid.element.style.getPropertyValue('--row-height')).toBe(
                `${ROW_HEIGHT_STACKED}px`
            )
            expect(grid.attributes('aria-multiselectable')).toBeUndefined()
            // No header row.
            expect(grid.attributes('aria-rowcount')).toBe('2000')

            const shown = VIEW_HEIGHT / ROW_HEIGHT_STACKED + OVERSCAN
            expect(drawnIds()).toEqual(range(1, shown))
            expect(wrapper!.findComponent(TorrentRow).props('stacked')).toBe(true)
            expect(spacer('bottom')).toBe(`${(2000 - shown) * ROW_HEIGHT_STACKED}px`)
            expect(wrapper!.get('tr.tt-spacer-bottom td').attributes('colspan')).toBe('1')
        })

        it('has no column widths and no minimum width', async () => {
            await mountGrid(torrents(3))
            expect(wrapper!.find('colgroup').exists()).toBe(false)
            expect(wrapper!.get<HTMLElement>('table').element.style.minWidth).toBe('')
        })

        it('places the rows again when the layout changes', async () => {
            await mountGrid(torrents(2000))
            viewport.mobile.value = false
            await flushPromises()
            const shown = VIEW_HEIGHT / ROW_HEIGHT + OVERSCAN
            expect(drawnIds()).toEqual(range(1, shown))
            expect(spacer('bottom')).toBe(`${(2000 - shown) * ROW_HEIGHT}px`)
        })
    })

    // The stored widths are the narrowest each column is drawn. One column, drawn without a width,
    // takes the spare width: Name, or the last enabled column once a Name drag turned that off.
    it.each([
        ['Name', true, 'name'],
        ['the last column when Name does not fill', false, 'seeding-to']
    ] as const)(
        'fills its box, stretching %s, scrolling sideways below the stored widths',
        async (_, nameFills, filler) => {
            usePrefsStore().set('nameFills', nameFills)
            await mountGrid(torrents(3))
            const columns = usePrefsStore().prefs.columns.filter((c) => c.enabled)
            const sum = columns.reduce((total, c) => total + c.width, 0)
            const table = wrapper!.get<HTMLTableElement>('table.tt-table').element
            expect(table.style.tableLayout).toBe('fixed')
            expect(table.style.width).toBe('100%')
            expect(table.style.minWidth).toBe(`${sum}px`)

            const cols = wrapper!.findAll<HTMLElement>('colgroup col')
            expect(
                Object.fromEntries(
                    cols.map((col) => [col.attributes('data-column'), col.element.style.width])
                )
            ).toEqual(
                Object.fromEntries(
                    columns.map((c) => [c.id, c.id === filler ? '' : `${c.width}px`])
                )
            )
        }
    )

    it('follows the prefs columns: their order, their widths, a hidden one gone', async () => {
        const prefs = usePrefsStore()
        prefs.set('nameFills', false)
        prefs.set('columns', [
            { id: 'name', width: 300, enabled: true },
            { id: 'hash', width: 100, enabled: false },
            { id: 'eta', width: 100, enabled: true },
            { id: 'ratio', width: 80, enabled: true }
        ] as ColumnPref[])
        await mountGrid(torrents(3))
        const widths = () =>
            wrapper!
                .findAll<HTMLElement>('colgroup col')
                .map((col) => [col.attributes('data-column'), col.element.style.width])
        expect(widths()).toEqual([
            ['name', '300px'],
            ['eta', '100px'],
            ['ratio', '']
        ])

        prefs.set('columns', [
            { id: 'ratio', width: 90, enabled: true },
            { id: 'name', width: 300, enabled: true },
            { id: 'eta', width: 100, enabled: false }
        ] as ColumnPref[])
        await nextTick()
        expect(widths()).toEqual([
            ['ratio', '90px'],
            ['name', '']
        ])
        expect(wrapper!.findAll('tr.tt-row')[0].findAll('td')).toHaveLength(2)
    })
})
