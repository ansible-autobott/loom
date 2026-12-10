import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import { nextTick, ref } from 'vue'
import { ROW_HEIGHT, ROW_HEIGHT_STACKED } from '@/lib/columnLayout'
import type { ColumnPref } from '@/lib/config'
import { TorrentStatus, type Torrent } from '@/lib/types'
import { useListViewStore } from '@/stores/listView'
import { usePrefsStore } from '@/stores/prefs'
import TorrentGrid from '../TorrentGrid.vue'
import TorrentRow from '../TorrentRow.vue'
import TorrentTableHeader from '../TorrentTableHeader.vue'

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

// A ResizeObserver a test can fire: jsdom has none, and test-setup's never calls back. The
// virtualizer observes the scroller with one too.
class FiringResizeObserver {
    static live = new Set<FiringResizeObserver>()
    targets: Element[] = []
    constructor(private callback: ResizeObserverCallback) {
        FiringResizeObserver.live.add(this)
    }
    observe(el: Element) {
        this.targets.push(el)
    }
    unobserve(el: Element) {
        this.targets = this.targets.filter((t) => t !== el)
    }
    disconnect() {
        this.targets = []
        FiringResizeObserver.live.delete(this)
    }
    // Reports a new height for `el` to whoever observes it.
    static resize(el: Element, height: number) {
        for (const ro of FiringResizeObserver.live) {
            if (!ro.targets.includes(el)) continue
            const entry = { target: el, contentRect: { height } } as unknown as ResizeObserverEntry
            ro.callback([entry], ro as unknown as ResizeObserver)
        }
    }
    static watching = (el: Element) =>
        [...FiringResizeObserver.live].some((ro) => ro.targets.includes(el))
}

let wrapper: VueWrapper | undefined

async function mountGrid(rows: Torrent[], listeners: Record<string, unknown> = {}) {
    scrollHeight = rows.length * (viewport.mobile.value ? ROW_HEIGHT_STACKED : ROW_HEIGHT)
    wrapper = mount(TorrentGrid, {
        props: { rows, ...listeners },
        attachTo: document.body,
        global: { plugins: [PrimeVue] }
    })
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
        vi.stubGlobal('ResizeObserver', FiringResizeObserver)
    })
    afterEach(() => {
        vi.useRealTimers()
        wrapper?.unmount()
        wrapper = undefined
        vi.unstubAllGlobals()
        FiringResizeObserver.live.clear()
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
        expect(wrapper!.findAll('tbody tr')).toHaveLength(0)
        expect(scroller().attributes('aria-rowcount')).toBe('1')
    })

    describe('the header', () => {
        const thead = () => wrapper!.get('thead').element

        it('heads the rows with the enabled columns, inside the scroller', async () => {
            await mountGrid(torrents(3))
            const header = wrapper!.getComponent(TorrentTableHeader)
            expect(header.props('columns').map((c) => c.id)).toEqual(
                usePrefsStore()
                    .prefs.columns.filter((c) => c.enabled)
                    .map((c) => c.id)
            )
            expect(scroller().element.contains(thead())).toBe(true)
            expect(thead().nextElementSibling?.tagName).toBe('TBODY')
        })

        it('starts the rows below the header, at the height it measures', async () => {
            await mountGrid(torrents(2000))
            // Two rows' height, as a wrapped header could be.
            FiringResizeObserver.resize(thead(), 2 * ROW_HEIGHT)
            await nextTick()
            await scrollTo(100 * ROW_HEIGHT)

            // The rows sit two rows further down: row 98 (id 99) is the first in view.
            const first = 98 - OVERSCAN + 1
            const last = 98 + VIEW_HEIGHT / ROW_HEIGHT + OVERSCAN
            expect(drawnIds()).toEqual(range(first, last))
            expect(spacer('top')).toBe(`${(first - 1) * ROW_HEIGHT}px`)
            expect(spacer('bottom')).toBe(`${(2000 - last) * ROW_HEIGHT}px`)
        })

        it('scrolls a row into view below the sticky header, not under it', async () => {
            await mountGrid(torrents(2000))
            FiringResizeObserver.resize(thead(), 40)
            await nextTick()
            const grid = wrapper!.vm as unknown as {
                virtualizer: { scrollToIndex: (i: number, o: { align: 'start' }) => void }
            }
            grid.virtualizer.scrollToIndex(100, { align: 'start' })
            await nextTick()
            // Row 100 starts at 40 + 100 rows; it stops 40 px below the scroller's top.
            expect(scroller().element.scrollTop).toBe(100 * ROW_HEIGHT)
        })

        it('stops watching the header when it goes, and on unmount', async () => {
            await mountGrid(torrents(3))
            const desktopHead = thead()
            expect(FiringResizeObserver.watching(desktopHead)).toBe(true)

            viewport.mobile.value = true
            await flushPromises()
            expect(wrapper!.find('thead').exists()).toBe(false)
            expect(FiringResizeObserver.watching(desktopHead)).toBe(false)

            viewport.mobile.value = false
            await flushPromises()
            const head = thead()
            expect(FiringResizeObserver.watching(head)).toBe(true)
            wrapper!.unmount()
            wrapper = undefined
            expect(FiringResizeObserver.watching(head)).toBe(false)
        })

        it('leaves no room for a header on a phone, which has none', async () => {
            await mountGrid(torrents(2000))
            FiringResizeObserver.resize(thead(), 2 * ROW_HEIGHT)
            viewport.mobile.value = true
            await flushPromises()
            const shown = VIEW_HEIGHT / ROW_HEIGHT_STACKED + OVERSCAN
            expect(drawnIds()).toEqual(range(1, shown))
            expect(spacer('bottom')).toBe(`${(2000 - shown) * ROW_HEIGHT_STACKED}px`)
        })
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

    describe('pointer selection and row events', () => {
        const row = (id: number) => wrapper!.get(`tr[data-row-id="${id}"]`)
        // A click lands on a row's cell, or on what the cell holds.
        const cell = (id: number) => row(id).get('td')
        const selected = () => [...useListViewStore().selection].sort((a, b) => a - b)
        const click = (id: number, init: MouseEventInit = {}) => cell(id).trigger('click', init)
        const pointerdown = (id: number, pointerType: string) =>
            cell(id).element.dispatchEvent(
                new PointerEvent('pointerdown', { pointerType, bubbles: true })
            )
        const longPress = (id: number) =>
            cell(id).trigger('touchstart', { touches: [{ clientX: 5, clientY: 5 }] })

        it('selects a clicked row alone, and makes it the cursor', async () => {
            useListViewStore().select([2, 3])
            await mountGrid(torrents(6))
            await click(5)
            expect(selected()).toEqual([5])
            expect(row(5).attributes('aria-selected')).toBe('true')
            expect(row(2).attributes('aria-selected')).toBe('false')
            const cursors = wrapper!
                .findAllComponents(TorrentRow)
                .filter((r) => r.props('cursor'))
                .map((r) => r.props('torrent').id)
            expect(cursors).toEqual([5])
        })

        it('toggles a row on Ctrl or Meta+click, and Shift+click selects from the last clicked', async () => {
            await mountGrid(torrents(6))
            await click(2)
            await click(4, { ctrlKey: true })
            expect(selected()).toEqual([2, 4])
            await click(2, { metaKey: true })
            expect(selected()).toEqual([4])
            // The Meta+click moved the anchor to row 2, out of the selection as it now is.
            await click(6, { shiftKey: true })
            expect(selected()).toEqual([2, 3, 4, 5, 6])
            // The anchor stays where it was.
            await click(1, { shiftKey: true })
            expect(selected()).toEqual([1, 2])
        })

        it('selects a Shift+clicked row alone when no row was clicked before', async () => {
            await mountGrid(torrents(6))
            await click(3, { shiftKey: true })
            expect(selected()).toEqual([3])
            await click(5, { shiftKey: true })
            expect(selected()).toEqual([3, 4, 5])
        })

        it('keeps the selection when a poll brings new copies of the rows', async () => {
            const list = torrents(6)
            await mountGrid(list)
            await click(2)
            await click(4, { ctrlKey: true })
            await wrapper!.setProps({ rows: list.map((t) => ({ ...t, percent_done: 0.9 })) })
            expect(selected()).toEqual([2, 4])
            expect(row(4).attributes('aria-selected')).toBe('true')
        })

        it('keeps the anchor on its row when the rows are sorted again', async () => {
            const list = torrents(6)
            await mountGrid(list)
            // Row 2, second from the top.
            await click(2)
            await wrapper!.setProps({ rows: [...list].reverse() })
            // Now 6 5 4 3 2 1: the range runs from row 2, not from the second row (5).
            await click(3, { shiftKey: true })
            expect(selected()).toEqual([2, 3])
        })

        it('selects a Shift+clicked row alone once the anchor row is gone', async () => {
            const list = torrents(6)
            await mountGrid(list)
            await click(2)
            await wrapper!.setProps({ rows: list.filter((t) => t.id !== 2) })
            await click(5, { shiftKey: true })
            expect(selected()).toEqual([5])
            await click(3, { shiftKey: true })
            expect(selected()).toEqual([3, 4, 5])
        })

        it('toggles a tapped row on a touch screen, as a mouse click does not', async () => {
            await mountGrid(torrents(6))
            pointerdown(2, 'touch')
            await click(2)
            pointerdown(4, 'touch')
            await click(4)
            expect(selected()).toEqual([2, 4])
            pointerdown(2, 'touch')
            await click(2)
            expect(selected()).toEqual([4])

            pointerdown(5, 'mouse')
            await click(5)
            expect(selected()).toEqual([5])
        })

        it('leaves the selection alone on a click outside the rows', async () => {
            await mountGrid(torrents(3))
            useListViewStore().select([2])
            await scroller().trigger('click')
            await scroller().trigger('dblclick')
            await scroller().trigger('contextmenu')
            expect(selected()).toEqual([2])
            expect(wrapper!.emitted('open')).toBeUndefined()
            expect(wrapper!.emitted('context')).toBeUndefined()
        })

        it('opens a double-clicked row', async () => {
            await mountGrid(torrents(3))
            await cell(3).trigger('dblclick')
            expect(wrapper!.emitted('open')).toEqual([[3, 'pointer']])
        })

        it('selects a right-clicked row first, then asks for its menu', async () => {
            const seen: number[][] = []
            useListViewStore().select([1, 2])
            await mountGrid(torrents(6), { onContext: () => seen.push(selected()) })
            await cell(4).trigger('contextmenu')
            expect(seen).toEqual([[4]])
            const [[event]] = wrapper!.emitted('context')! as [[Event]]
            expect(event.type).toBe('contextmenu')

            // It is the anchor now.
            await click(6, { shiftKey: true })
            expect(selected()).toEqual([4, 5, 6])
        })

        it('keeps a selection of several rows a right-click lands in', async () => {
            useListViewStore().select([1, 2, 3])
            await mountGrid(torrents(6))
            await cell(2).trigger('contextmenu')
            expect(selected()).toEqual([1, 2, 3])
            expect(wrapper!.emitted('context')).toHaveLength(1)
        })

        it('selects the pressed row and asks for its menu on a long press', async () => {
            useListViewStore().select([2])
            await mountGrid(torrents(3))
            vi.useFakeTimers()
            await longPress(3)
            vi.advanceTimersByTime(500)
            expect(selected()).toEqual([3])
            const emitted = wrapper!.emitted('context')!
            expect(emitted).toHaveLength(1)
            expect((emitted[0][0] as Event).type).toBe('touchstart')

            // The click that ends the press neither selects nor opens.
            await cell(3).trigger('touchend')
            await click(3, { ctrlKey: true })
            expect(selected()).toEqual([3])
            expect(wrapper!.emitted('open')).toBeUndefined()
        })

        it('keeps a long press on its torrent when a poll sorts the rows again', async () => {
            const list = torrents(3)
            await mountGrid(list)
            vi.useFakeTimers()
            await longPress(1)
            await wrapper!.setProps({ rows: [...list].reverse() })
            vi.advanceTimersByTime(500)
            expect(selected()).toEqual([1])
            expect(wrapper!.emitted('context')).toHaveLength(1)
        })

        it('does nothing when the pressed torrent leaves the list during the press', async () => {
            const list = torrents(3)
            useListViewStore().select([2])
            await mountGrid(list)
            vi.useFakeTimers()
            await longPress(1)
            await wrapper!.setProps({ rows: list.filter((t) => t.id !== 1) })
            vi.advanceTimersByTime(500)
            expect(selected()).toEqual([2])
            expect(wrapper!.emitted('context')).toBeUndefined()
        })

        it('gives up a long press when the finger moves away or the touch is cancelled', async () => {
            await mountGrid(torrents(3))
            vi.useFakeTimers()
            await longPress(1)
            await cell(1).trigger('touchmove', { touches: [{ clientX: 50, clientY: 5 }] })
            vi.advanceTimersByTime(500)
            await longPress(2)
            await cell(2).trigger('touchcancel')
            vi.advanceTimersByTime(500)
            expect(selected()).toEqual([])
            expect(wrapper!.emitted('context')).toBeUndefined()
        })

        it('ignores a long press outside the rows', async () => {
            await mountGrid(torrents(3))
            vi.useFakeTimers()
            await scroller().trigger('touchstart', { touches: [{ clientX: 5, clientY: 5 }] })
            vi.advanceTimersByTime(500)
            expect(wrapper!.emitted('context')).toBeUndefined()
        })

        describe('on a phone', () => {
            beforeEach(() => {
                viewport.mobile.value = true
            })

            it('opens a tapped row, selecting nothing', async () => {
                await mountGrid(torrents(3))
                pointerdown(2, 'touch')
                await click(2)
                expect(wrapper!.emitted('open')).toEqual([[2, 'pointer']])
                expect(selected()).toEqual([])
            })
        })
    })
})
