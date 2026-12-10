import { describe, it, expect, vi, beforeEach, afterEach, onTestFinished } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import { nextTick, ref, type ComponentOptions, type ComponentPublicInstance } from 'vue'
import type { DraggableEvent, UseDraggableOptions } from 'vue-draggable-plus'
import { ROW_HEIGHT, ROW_HEIGHT_STACKED } from '@/lib/columnLayout'
import type { ColumnId } from '@/lib/columns'
import type { ColumnPref } from '@/lib/config'
import { TorrentStatus, type Torrent } from '@/lib/types'
import { useListViewStore } from '@/stores/listView'
import { usePrefsStore } from '@/stores/prefs'
import TorrentGrid from '../TorrentGrid.vue'
import TorrentRow from '../TorrentRow.vue'
import TorrentStackedCell from '../TorrentStackedCell.vue'
import TorrentTableHeader from '../TorrentTableHeader.vue'
import ProgressBar from '../ProgressBar.vue'
import { contrast, parseColor, tokenColor } from '@/__tests__/colors'
import { compileComponentStyles, compileSheet, injectStyles } from '@/__tests__/styles'
import { sizeTheScroller, stubPointerCapture } from '@/__tests__/virtualGrid'

const viewport = vi.hoisted(() => ({ mobile: undefined as unknown as { value: boolean } }))

vi.mock('@/composables/useBreakpoints', () => ({
    useBreakpoints: () => ({ isMobile: viewport.mobile })
}))

// The header's SortableJS runs as it is; what the header hands it is kept, so a test can play a
// drop SortableJS cannot perform in jsdom.
const sortable = vi.hoisted(() => ({
    options: undefined as UseDraggableOptions<unknown> | undefined
}))
vi.mock('vue-draggable-plus', async (importOriginal) => {
    const actual = await importOriginal<typeof import('vue-draggable-plus')>()
    return {
        ...actual,
        useDraggable: (...args: Parameters<typeof actual.useDraggable>) => {
            sortable.options = args[1] as UseDraggableOptions<unknown>
            return actual.useDraggable(...args)
        }
    }
})

const torrents = (count: number): Torrent[] =>
    Array.from({ length: count }, (_, i) => ({
        id: i + 1,
        name: `torrent ${i + 1}`,
        status: TorrentStatus.Download,
        percent_done: 0.5
    }))

// The scroller's height in px: 20 desktop rows, 10 stacked ones.
const VIEW_HEIGHT = 640
// The rows TorrentGrid draws beyond each edge of the view.
const OVERSCAN = 20

// The scroller's size (@/__tests__/virtualGrid), and a scroll range as tall as the rows mounted.
let scrollHeight = 0
let unsizeTheScroller: () => void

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

async function mountGrid(
    rows: Torrent[],
    listeners: Record<string, unknown> = {},
    attachTo: Element = document.body
) {
    scrollHeight = rows.length * (viewport.mobile.value ? ROW_HEIGHT_STACKED : ROW_HEIGHT)
    wrapper = mount(TorrentGrid, {
        props: { rows, ...listeners },
        attachTo,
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
        unsizeTheScroller = sizeTheScroller({
            width: 1000,
            height: VIEW_HEIGHT,
            scrollHeight: () => scrollHeight
        })
        vi.stubGlobal('ResizeObserver', FiringResizeObserver)
    })
    afterEach(() => {
        vi.useRealTimers()
        wrapper?.unmount()
        wrapper = undefined
        vi.unstubAllGlobals()
        FiringResizeObserver.live.clear()
        vi.restoreAllMocks()
        unsizeTheScroller()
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

    // LOOM-143: a column's edge dragged by its header handle. The rules of what is stored are
    // lib/columnLayout's resizedWidth, and useColumnResize's spec; these are the grid's part.
    describe('a column resize', () => {
        const STORED: ColumnPref[] = [
            { id: 'name', width: 300, enabled: true },
            { id: 'hash', width: 100, enabled: false },
            { id: 'eta', width: 100, enabled: true },
            { id: 'ratio', width: 80, enabled: true }
        ]

        let restoreCapture: () => void
        beforeEach(() => {
            usePrefsStore().set('columns', STORED)
            restoreCapture = stubPointerCapture()
        })
        afterEach(() => restoreCapture())

        const th = (id: ColumnId) => wrapper!.get<HTMLElement>(`thead th[data-column="${id}"]`)
        const handle = (id: ColumnId) => th(id).get<HTMLElement>('.tt-resizer')
        const send = (id: ColumnId, type: string, clientX: number) =>
            handle(id).element.dispatchEvent(
                new PointerEvent(type, { pointerId: 1, button: 0, clientX, bubbles: true })
            )
        // A press on a column's handle, its header drawn `drawn` px wide.
        function press(id: ColumnId, drawn: number, x: number) {
            Object.defineProperty(th(id).element, 'offsetWidth', {
                value: drawn,
                configurable: true
            })
            send(id, 'pointerdown', x)
        }
        const widths = () =>
            Object.fromEntries(
                wrapper!
                    .findAll<HTMLElement>('colgroup col')
                    .map((col) => [col.attributes('data-column'), col.element.style.width])
            )
        const minWidth = () => wrapper!.get<HTMLElement>('table.tt-table').element.style.minWidth
        const stored = (id: ColumnId) =>
            usePrefsStore().prefs.columns.find((c) => c.id === id)!.width

        it('draws a dragged column at its live width, and stores it on release', async () => {
            await mountGrid(torrents(3))
            press('eta', 100, 500)
            send('eta', 'pointermove', 550)
            await nextTick()
            expect(widths()).toEqual({ name: '', eta: '150px', ratio: '80px' })
            expect(minWidth()).toBe('530px')
            expect(handle('eta').classes()).toContain('is-resizing')
            expect(stored('eta')).toBe(100)

            send('eta', 'pointerup', 550)
            await nextTick()
            expect(stored('eta')).toBe(150)
            expect(widths()).toEqual({ name: '', eta: '150px', ratio: '80px' })
            expect(minWidth()).toBe('530px')
            expect(handle('eta').classes()).not.toContain('is-resizing')
        })

        // LOOM-97: Name dropped stays where it was dropped, so while dragged it is drawn at its
        // live width, and the last column shows where the spare width goes.
        it('hands the spare width to the last column while the filling Name is dragged', async () => {
            await mountGrid(torrents(3))
            press('name', 900, 900)
            send('name', 'pointermove', 800)
            await nextTick()
            expect(widths()).toEqual({ name: '800px', eta: '100px', ratio: '' })

            send('name', 'pointerup', 800)
            await nextTick()
            expect(usePrefsStore().prefs.nameFills).toBe(false)
            expect(stored('name')).toBe(800)
            expect(widths()).toEqual({ name: '800px', eta: '100px', ratio: '' })
        })

        // With Name filling, the last column is drawn at its stored width, so its edge is dragged
        // as any other's: widened, it stores its stored width plus the drag.
        it('stores a widened last column at its stored width plus the drag', async () => {
            await mountGrid(torrents(3))
            press('ratio', 80, 700)
            send('ratio', 'pointermove', 740)
            await nextTick()
            expect(widths()).toEqual({ name: '', eta: '100px', ratio: '120px' })
            expect(handle('ratio').classes()).toContain('is-resizing')

            send('ratio', 'pointerup', 740)
            await nextTick()
            expect(stored('ratio')).toBe(120)
            expect(usePrefsStore().prefs.nameFills).toBe(true)
            expect(widths()).toEqual({ name: '', eta: '100px', ratio: '120px' })
        })

        it('does not sort the column on the click that ends the drag', async () => {
            await mountGrid(torrents(3))
            press('eta', 100, 500)
            send('eta', 'pointerup', 520)
            await handle('eta').trigger('click')
            expect(usePrefsStore().prefs.sortColumn).toBe('progress')
        })

        // No new table: the scroller, its rows, its scroll position and the focused header stay.
        it('keeps the rows, the scroll position and the focus over a resize', async () => {
            await mountGrid(torrents(60))
            const el = scroller().element
            el.scrollLeft = 150
            await scrollTo(320)
            const firstRow = wrapper!.get('tr.tt-row').element
            th('eta').element.focus()

            press('eta', 100, 500)
            send('eta', 'pointermove', 600)
            send('eta', 'pointerup', 600)
            await flushPromises()

            expect(stored('eta')).toBe(200)
            expect(scroller().element).toBe(el)
            expect([el.scrollTop, el.scrollLeft]).toEqual([320, 150])
            expect(wrapper!.get('tr.tt-row').element).toBe(firstRow)
            expect(document.activeElement).toBe(th('eta').element)
        })

        it('drops a drag the switch to the phone layout cut short', async () => {
            await mountGrid(torrents(3))
            press('eta', 100, 500)
            send('eta', 'pointermove', 550)
            viewport.mobile.value = true
            await flushPromises()
            viewport.mobile.value = false
            await flushPromises()
            expect(widths()).toEqual({ name: '', eta: '100px', ratio: '80px' })
            expect(minWidth()).toBe('480px')
            expect(stored('eta')).toBe(100)
        })
    })

    // A header dragged to a new place. What is stored is TorrentTableHeader.spec's; these are the
    // grid's part.
    describe('a column reorder', () => {
        const th = (id: ColumnId) => wrapper!.get<HTMLElement>(`thead th[data-column="${id}"]`)
        const widths = () =>
            wrapper!
                .findAll<HTMLElement>('colgroup col')
                .map((col) => [col.attributes('data-column'), col.element.style.width])

        // A drop of the header at from on index to, as SortableJS reports it.
        async function drop(from: number, to: number) {
            const row = wrapper!.get<HTMLElement>('thead tr').element
            const cells = () => Array.from(row.querySelectorAll('th'))
            const item = cells()[from]
            const event = (e: Partial<Omit<DraggableEvent, 'item'>> & { item: HTMLElement }) =>
                e as DraggableEvent
            sortable.options!.onChoose!(event({ item, from: row, oldIndex: from }))
            row.insertBefore(item, cells().filter((c) => c !== item)[to] ?? null)
            sortable.options!.onUpdate!(
                event({ item, from: row, to: row, oldIndex: from, newIndex: to })
            )
            await flushPromises()
        }

        it('stretches the new last column after a drop, and draws the rows in the new order', async () => {
            const prefs = usePrefsStore()
            prefs.set('nameFills', false)
            prefs.set('columns', [
                { id: 'name', width: 300, enabled: true },
                { id: 'hash', width: 100, enabled: false },
                { id: 'eta', width: 100, enabled: true },
                { id: 'ratio', width: 80, enabled: true }
            ] as ColumnPref[])
            await mountGrid(torrents(3))
            // Ratio dropped before ETA.
            await drop(2, 1)
            expect(widths()).toEqual([
                ['name', '300px'],
                ['ratio', '80px'],
                ['eta', '']
            ])
            expect(
                wrapper!
                    .getComponent(TorrentRow)
                    .props('columns')
                    .map((c) => c.id)
            ).toEqual(['name', 'ratio', 'eta'])
        })

        it('keeps the scroll position, and gives the moved header the focus back', async () => {
            await mountGrid(torrents(60))
            const el = scroller().element
            el.scrollLeft = 150
            await scrollTo(320)
            th('name').element.focus()
            await drop(0, 2)
            expect(scroller().element).toBe(el)
            expect([el.scrollTop, el.scrollLeft]).toEqual([320, 150])
            expect(document.activeElement).toBe(th('name').element)
        })

        // SortableJS itself: a press on a header picks it, a press on its resize handle does not.
        it('picks a pressed header for a drag, but not by its resize handle', async () => {
            const restoreCapture = stubPointerCapture()
            onTestFinished(restoreCapture)
            await mountGrid(torrents(3))
            const press = (el: Element) =>
                el.dispatchEvent(
                    new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 })
                )
            const release = () =>
                document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))

            const onHandle = new PointerEvent('pointerdown', {
                bubbles: true,
                cancelable: true,
                button: 0
            })
            th('eta').get('.tt-resizer').element.dispatchEvent(onHandle)
            expect(th('eta').classes()).not.toContain('sortable-chosen')
            // Not cancelled, so the press still focuses the header.
            expect(onHandle.defaultPrevented).toBe(false)
            release()

            press(th('eta').element)
            expect(th('eta').classes()).toContain('sortable-chosen')
            release()
        })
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

        // A click no pointer came down for, as a key or a screen reader sends one, is no tap.
        it('takes a click with no pointer down before it for a plain click, after any touch', async () => {
            await mountGrid(torrents(6))
            pointerdown(2, 'touch')
            await click(2)
            await click(4)
            expect(selected()).toEqual([4])

            // A touch that scrolls ends in no click.
            pointerdown(2, 'touch')
            await cell(2).trigger('pointercancel')
            await click(5)
            expect(selected()).toEqual([5])

            // A long press swallows the click that ends it.
            vi.useFakeTimers()
            pointerdown(3, 'touch')
            await longPress(3)
            vi.advanceTimersByTime(500)
            await cell(3).trigger('touchend')
            await click(3)
            expect(selected()).toEqual([3])
            await click(6)
            expect(selected()).toEqual([6])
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

    // LOOM-140: the keys select the rows, so the cursor and the selection are one. Focus stays on
    // the grid; the cursor row is named by aria-activedescendant.
    describe('the keyboard', () => {
        const row = (id: number) => wrapper!.get(`tr[data-row-id="${id}"]`)
        const selected = () => [...useListViewStore().selection].sort((a, b) => a - b)
        const click = (id: number, init: MouseEventInit = {}) =>
            row(id).get('td').trigger('click', init)
        const cursors = () =>
            wrapper!
                .findAllComponents(TorrentRow)
                .filter((r) => r.props('cursor'))
                .map((r) => r.props('torrent').id)
        const active = () => scroller().attributes('aria-activedescendant')

        // A key pressed on the grid itself, or on `target` inside it. Returns the event, to read
        // whether the grid kept its default action.
        async function hit(
            key: string,
            init: KeyboardEventInit = {},
            target: Element = scroller().element
        ) {
            const event = new KeyboardEvent('keydown', {
                key,
                bubbles: true,
                cancelable: true,
                ...init
            })
            target.dispatchEvent(event)
            await nextTick()
            return event
        }
        const focusGrid = async () => {
            scroller().element.focus()
            await nextTick()
        }

        it('starts at the first selected row on focus, in display order, selecting nothing', async () => {
            const list = torrents(6)
            useListViewStore().select([2, 4])
            await mountGrid([...list].reverse())
            await focusGrid()
            expect(cursors()).toEqual([4])
            expect(active()).toBe('torrent-row-4')
            expect(selected()).toEqual([2, 4])
        })

        it('starts at the first row on focus with nothing selected, and does not scroll to it', async () => {
            await mountGrid(torrents(2000))
            await scrollTo(100 * ROW_HEIGHT)
            await focusGrid()
            expect(scroller().element.scrollTop).toBe(100 * ROW_HEIGHT)
            expect(selected()).toEqual([])
            // Row 1 is not drawn: an id must name an element in the document.
            expect(drawnIds()).not.toContain(1)
            expect(active()).toBeUndefined()

            // The next key goes on from row 1, and scrolls its row into view.
            await hit('ArrowDown')
            expect(selected()).toEqual([2])
            expect(scroller().element.scrollTop).toBe(ROW_HEIGHT)
            expect(active()).toBe('torrent-row-2')
        })

        it('keeps the cursor it has when the grid gets the focus again', async () => {
            await mountGrid(torrents(6))
            await click(2)
            await click(4, { ctrlKey: true })
            await focusGrid()
            expect(cursors()).toEqual([4])
        })

        it('selects the row an arrow moves to alone, and names it active', async () => {
            await mountGrid(torrents(6))
            await click(2)
            await click(4, { ctrlKey: true })
            const down = await hit('ArrowDown')
            expect(down.defaultPrevented).toBe(true)
            expect(selected()).toEqual([5])
            expect(cursors()).toEqual([5])
            expect(active()).toBe('torrent-row-5')
            await hit('ArrowUp')
            await hit('ArrowUp')
            expect(selected()).toEqual([3])
            expect(active()).toBe('torrent-row-3')
            // Ctrl changes nothing on an arrow ("Contiguous only").
            await hit('ArrowDown', { ctrlKey: true })
            expect(selected()).toEqual([4])
        })

        it('extends the selection from the anchor on Shift+arrows', async () => {
            await mountGrid(torrents(6))
            await click(3)
            await hit('ArrowDown', { shiftKey: true })
            await hit('ArrowDown', { shiftKey: true })
            expect(selected()).toEqual([3, 4, 5])
            expect(cursors()).toEqual([5])
            await hit('ArrowUp', { shiftKey: true })
            await hit('ArrowUp', { shiftKey: true })
            await hit('ArrowUp', { shiftKey: true })
            expect(selected()).toEqual([2, 3])
            await hit('End', { ctrlKey: true, shiftKey: true })
            expect(selected()).toEqual([3, 4, 5, 6])
        })

        it('selects, extends and toggles the cursor row on Space', async () => {
            await mountGrid(torrents(6))
            await click(2)
            await click(4, { ctrlKey: true })
            await hit(' ', { ctrlKey: true })
            expect(selected()).toEqual([2])
            await hit(' ', { ctrlKey: true })
            expect(selected()).toEqual([2, 4])
            await hit(' ')
            expect(selected()).toEqual([4])
        })

        it('pages by the rows in view less one, and keeps the cursor row in view', async () => {
            await mountGrid(torrents(2000))
            await focusGrid()
            // 20 rows in view: a page is 19.
            await hit('PageDown')
            expect(selected()).toEqual([20])
            expect(scroller().element.scrollTop).toBe(0)
            await hit('PageDown')
            expect(selected()).toEqual([39])
            expect(scroller().element.scrollTop).toBe(39 * ROW_HEIGHT - VIEW_HEIGHT)
            await hit('End')
            expect(selected()).toEqual([2000])
            expect(drawnIds()).toContain(2000)
            expect(active()).toBe('torrent-row-2000')
            await hit('PageUp')
            expect(selected()).toEqual([1981])
            await hit('Home')
            expect(selected()).toEqual([1])
            expect(scroller().element.scrollTop).toBe(0)
        })

        it('selects every row on Ctrl+A, drawn or not, by the key under A on any layout', async () => {
            await mountGrid(torrents(60))
            await click(5)
            const all = range(1, 60)
            expect(drawnIds().length).toBeLessThan(60)

            const ctrlA = await hit('a', { code: 'KeyA', ctrlKey: true })
            expect(ctrlA.defaultPrevented).toBe(true)
            expect(selected()).toEqual(all)
            // The cursor and the anchor stay.
            expect(cursors()).toEqual([5])

            await click(5)
            // A Cyrillic layout's letter on that key, and Meta on a Mac.
            await hit('ф', { code: 'KeyA', ctrlKey: true })
            expect(selected()).toEqual(all)
            await click(5)
            await hit('a', { code: 'KeyA', metaKey: true })
            expect(selected()).toEqual(all)

            // An "a" typed on another key is no Ctrl+A, as before.
            await click(5)
            const other = await hit('a', { code: 'KeyQ', ctrlKey: true })
            expect(other.defaultPrevented).toBe(false)
            expect(selected()).toEqual([5])
        })

        it('opens the cursor row on Enter, selecting it alone', async () => {
            await mountGrid(torrents(6))
            await click(1)
            await click(3, { shiftKey: true })
            const enter = await hit('Enter')
            expect(enter.defaultPrevented).toBe(true)
            expect(selected()).toEqual([3])
            expect(wrapper!.emitted('open')).toEqual([[3, 'keyboard']])
            // It is the anchor now.
            await click(5, { shiftKey: true })
            expect(selected()).toEqual([3, 4, 5])
        })

        it.each([
            ['Down', 'ArrowDown', {}],
            ['Up', 'ArrowUp', {}],
            ['Home', 'Home', {}],
            ['End', 'End', {}],
            ['PageUp', 'PageUp', {}],
            ['PageDown', 'PageDown', {}],
            ['Space', ' ', {}],
            ['Enter', 'Enter', {}],
            ['Ctrl+A', 'a', { code: 'KeyA', ctrlKey: true }]
        ])('keeps the default action of %s, which it handles', async (_, key, init) => {
            await mountGrid(torrents(6))
            await click(3)
            expect((await hit(key, init)).defaultPrevented).toBe(true)
        })

        // Left and Right scroll a wide grid sideways; Escape, Tab and Delete reach the view.
        it.each([
            ['Left', 'ArrowLeft', {}],
            ['Right', 'ArrowRight', {}],
            ['Escape', 'Escape', {}],
            ['Tab', 'Tab', {}],
            ['Delete', 'Delete', {}],
            ['a letter', 'x', {}],
            ['A without Ctrl', 'a', { code: 'KeyA' }],
            // The browser's shortcut: tab search in Chrome, the add-ons manager in Firefox.
            ['Ctrl+Shift+A', 'A', { code: 'KeyA', ctrlKey: true, shiftKey: true }],
            ['Alt+Down', 'ArrowDown', { altKey: true }]
        ])('lets %s pass, selecting nothing', async (_, key, init) => {
            await mountGrid(torrents(6))
            await click(3)
            expect((await hit(key, init)).defaultPrevented).toBe(false)
            expect(selected()).toEqual([3])
            expect(wrapper!.emitted('open')).toBeUndefined()
        })

        // A header cell has its own keys (Enter and Space sort), and Ctrl+A selects rows only from
        // the rows' grid, as before.
        it.each([
            ['Down', 'ArrowDown', {}],
            ['Ctrl+A', 'a', { code: 'KeyA', ctrlKey: true }]
        ])('leaves %s on a header cell to the header', async (_, key, init) => {
            await mountGrid(torrents(6))
            await click(3)
            const th = wrapper!.get('thead th').element
            expect((await hit(key, init, th)).defaultPrevented).toBe(false)
            expect(selected()).toEqual([3])
        })

        it('moves the cursor to the row now in its place when a poll removes its row, selecting nothing', async () => {
            const list = torrents(6)
            await mountGrid(list)
            await click(3)
            await wrapper!.setProps({ rows: list.filter((t) => t.id !== 3) })
            expect(cursors()).toEqual([4])
            expect(active()).toBe('torrent-row-4')
            expect(selected()).toEqual([3])
            await hit('ArrowDown')
            expect(selected()).toEqual([5])

            // The last row goes: the cursor takes the new last one.
            await click(6)
            await wrapper!.setProps({ rows: list.filter((t) => t.id < 6) })
            expect(cursors()).toEqual([5])

            await wrapper!.setProps({ rows: [] })
            expect(active()).toBeUndefined()
            await wrapper!.setProps({ rows: list })
            expect(cursors()).toEqual([])
        })

        it('keeps the cursor on its row when a poll sorts the rows again', async () => {
            const list = torrents(6)
            await mountGrid(list)
            await click(2)
            await wrapper!.setProps({ rows: [...list].reverse() })
            expect(cursors()).toEqual([2])
            // 6 5 4 3 2 1: Down goes to row 1.
            await hit('ArrowDown')
            expect(selected()).toEqual([1])
        })

        describe('the menu key', () => {
            // Where a row and the grid sit on the screen.
            const place = (el: Element, rect: Partial<DOMRect>) =>
                vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(rect as DOMRect)
            const contextmenu = (target: Element = scroller().element) => {
                const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
                target.dispatchEvent(event)
                return event
            }
            const menus = () => (wrapper!.emitted('context') ?? []) as [MouseEvent][]

            it.each([
                ['the menu key', 'ContextMenu', {}],
                ['Shift+F10', 'F10', { shiftKey: true }]
            ])(
                'opens the menu for a selected cursor row on %s, under the row',
                async (_, key, init) => {
                    await mountGrid(torrents(6))
                    await click(2)
                    await click(4, { ctrlKey: true })
                    place(scroller().element, { left: 40, top: 0, bottom: 640 })
                    place(row(4).element, { left: -100, top: 96, bottom: 128 })
                    const event = await hit(key, init)
                    await flushPromises()
                    expect(event.defaultPrevented).toBe(true)
                    expect(selected()).toEqual([2, 4])
                    expect(menus()).toHaveLength(1)
                    const [[menu]] = menus()
                    expect([menu.type, menu.clientX, menu.clientY]).toEqual([
                        'contextmenu',
                        40,
                        128
                    ])
                }
            )

            it('selects an unselected cursor row first', async () => {
                const seen: number[][] = []
                await mountGrid(torrents(6), { onContext: () => seen.push(selected()) })
                await click(2)
                await click(4, { ctrlKey: true })
                await click(4, { ctrlKey: true })
                await hit('ContextMenu')
                await flushPromises()
                expect(seen).toEqual([[4]])
            })

            it('scrolls the cursor row into view first', async () => {
                await mountGrid(torrents(2000))
                await focusGrid()
                await scrollTo(100 * ROW_HEIGHT)
                await hit('ContextMenu')
                await flushPromises()
                expect(scroller().element.scrollTop).toBe(0)
                expect(drawnIds()).toContain(1)
                expect(selected()).toEqual([1])
                expect(menus()).toHaveLength(1)
            })

            // The key's own contextmenu event follows on some systems, at the grid: the browser's
            // menu would open over the grid's.
            it("keeps the browser's menu off once after the key", async () => {
                await mountGrid(torrents(6))
                await click(2)
                await hit('ContextMenu')
                expect(contextmenu().defaultPrevented).toBe(true)
                expect(contextmenu().defaultPrevented).toBe(false)
                await flushPromises()
                expect(menus()).toHaveLength(1)
            })

            // A right-click on the grid's empty area keeps the browser's menu.
            it.each([
                ['a pointer comes down', () => scroller().trigger('pointerdown')],
                ['another key is pressed', () => hit('Shift', { shiftKey: true })]
            ])("lets the browser's menu open once %s", async (_, after) => {
                await mountGrid(torrents(6))
                await click(2)
                await hit('ContextMenu')
                await after()
                expect(contextmenu().defaultPrevented).toBe(false)
            })

            it('lets the key pass with no row to open', async () => {
                await mountGrid([])
                await focusGrid()
                expect((await hit('ContextMenu')).defaultPrevented).toBe(false)
                expect(contextmenu().defaultPrevented).toBe(false)
                expect(menus()).toEqual([])
            })
        })

        describe('on a phone', () => {
            beforeEach(() => {
                viewport.mobile.value = true
            })

            it('has no cursor, and leaves every key alone', async () => {
                await mountGrid(torrents(6))
                await focusGrid()
                expect(cursors()).toEqual([])
                for (const key of ['ArrowDown', 'Enter', ' ']) {
                    expect((await hit(key)).defaultPrevented).toBe(false)
                }
                expect(selected()).toEqual([])
                expect(wrapper!.emitted('open')).toBeUndefined()
            })
        })
    })

    // The cause of LOOM-116's scroll stalls: DataTable rendered every kept row again each time its
    // window moved. A row here renders only when it comes into view or its own props change.
    describe('re-rendering', () => {
        // The rows' mounts and updates, by torrent id, counted by a global mixin.
        let mounts: number[] = []
        let updates: number[] = []
        const rowId = (vm: ComponentPublicInstance) =>
            vm.$options.__name === 'TorrentRow'
                ? (vm.$props as { torrent: Torrent }).torrent.id
                : null
        const countRows: ComponentOptions = {
            mounted(this: ComponentPublicInstance) {
                const id = rowId(this)
                if (id !== null) mounts.push(id)
            },
            updated(this: ComponentPublicInstance) {
                const id = rowId(this)
                if (id !== null) updates.push(id)
            }
        }

        async function mountCounted(rows: Torrent[]) {
            scrollHeight = rows.length * ROW_HEIGHT
            wrapper = mount(TorrentGrid, {
                props: { rows },
                attachTo: document.body,
                global: { plugins: [PrimeVue], mixins: [countRows] }
            })
            await flushPromises()
            mounts = []
            updates = []
            return wrapper
        }

        it('mounts only the rows a scroll brings into view, and renders no kept row again', async () => {
            await mountCounted(torrents(2000))
            await scrollTo(100 * ROW_HEIGHT)
            const before = drawnIds()
            mounts = []
            updates = []

            await scrollTo(116 * ROW_HEIGHT)
            const after = drawnIds()
            const brought = after.filter((id) => !before.includes(id))
            expect(brought).toHaveLength(16)
            expect(after.filter((id) => before.includes(id)).length).toBeGreaterThan(0)
            expect(updates).toEqual([])
            expect(mounts.sort((a, b) => a - b)).toEqual(brought)
        })

        it('renders only the row whose torrent a poll changed', async () => {
            const list = torrents(2000)
            await mountCounted(list)
            const polled = list.slice()
            polled[4] = { ...list[4], percent_done: 0.75 }

            await wrapper!.setProps({ rows: polled })
            expect(updates).toEqual([5])
            expect(mounts).toEqual([])
        })
    })

    // The app's real styles (assets/_torrent-table.scss), which reach the grid inside the torrent
    // table's root, as TorrentTable draws it: `.torrent-table`, and `.stacked` on a phone.
    describe('in the real styles', () => {
        const TORRENTS: Torrent[] = [
            {
                id: 1,
                name: 'alpha',
                status: TorrentStatus.Download,
                percent_done: 0.5,
                rate_download: 2000,
                rate_upload: 1000,
                eta: 90
            },
            {
                id: 2,
                name: 'bravo',
                status: TorrentStatus.Seed,
                percent_done: 1,
                rate_upload: 3000
            },
            { id: 3, name: 'charlie', status: TorrentStatus.Stopped, percent_done: 0.1, eta: -1 }
        ]
        const fresh = () => TORRENTS.map((t) => ({ ...t }))

        let removeStyles: () => void
        beforeEach(() => {
            removeStyles = injectStyles(
                compileSheet('assets/main.scss'),
                compileSheet('assets/_torrent-table.scss'),
                compileComponentStyles('components/torrents/ProgressBar.vue', ProgressBar),
                compileComponentStyles(
                    'components/torrents/TorrentStackedCell.vue',
                    TorrentStackedCell
                )
            )
        })
        afterEach(() => {
            removeStyles()
            document.documentElement.classList.remove('dark-mode')
        })

        // The grid in the table's root, on a phone too when `mobile`, in dark mode when `dark`.
        async function mountStyled(
            rows: Torrent[] = fresh(),
            { mobile = false, dark = false } = {}
        ) {
            viewport.mobile.value = mobile
            document.documentElement.classList.toggle('dark-mode', dark)
            const root = document.createElement('div')
            root.className = mobile ? 'torrent-table stacked' : 'torrent-table'
            document.body.appendChild(root)
            return mountGrid(rows, {}, root)
        }

        // The sheet once more with a state jsdom never matches read as a class, which the test then
        // gives an element: `:hover` as `hovered`, `:focus-visible` as `focused`. The two weigh the
        // same, and the copy repeats the real rules in their order.
        const injectState = (state: string, as: string) =>
            injectStyles(compileSheet('assets/_torrent-table.scss').replaceAll(state, as))

        const rowOf = (name: string) => {
            const row = wrapper!.findAll('tr.tt-row').find((tr) => tr.text().includes(name))
            if (!row) throw new Error(`no row for ${name}`)
            return row
        }
        const styleOf = (el: { element: Element }) => getComputedStyle(el.element)
        const header = (id: ColumnId) => wrapper!.get(`thead th[data-column="${id}"]`)

        const LOOKS = [
            ['light', false],
            ['dark', true]
        ] as const
        const PLACES = [
            ['a desktop', false],
            ['a phone', true]
        ] as const

        it('scrolls its rows itself, filling the box on the surface', async () => {
            await mountStyled()
            const style = styleOf(scroller())
            expect(style.overflow).toBe('auto')
            expect(style.flexGrow).toBe('1')
            expect(style.minHeight).toBe('0px')
            expect(parseColor(style.backgroundColor)).toEqual(tokenColor('--app-surface'))
        })

        describe('the header', () => {
            // A header's colour and the weights of the header and its title.
            const lookOf = (id: ColumnId) => {
                const style = styleOf(header(id))
                return {
                    color: parseColor(style.color),
                    weight: style.fontWeight,
                    titleWeight: styleOf(header(id).get('.tt-title')).fontWeight
                }
            }

            // --app-text-primary for the sorted header, --app-dim-text for the rest (LOOM-113).
            it.each(LOOKS)(
                'draws the sorted header bold in the primary text, the rest plain and dim, in %s mode',
                async (_, dark) => {
                    await mountStyled(fresh(), { dark })
                    const sorted = tokenColor('--app-text-primary')
                    const unsorted = tokenColor('--app-dim-text')
                    // The two tones differ, or the colours below could not tell the headers apart.
                    expect(sorted).not.toEqual(unsorted)
                    expect(lookOf('progress')).toEqual({
                        color: sorted,
                        weight: '600',
                        titleWeight: '600'
                    })
                    expect(lookOf('name')).toEqual({
                        color: unsorted,
                        weight: '400',
                        titleWeight: '400'
                    })
                }
            )

            // The header separates the header from the rows, not one row from the next: it keeps
            // its line (LOOM-142). It stays at the top of the scroller, over the rows.
            it.each(LOOKS)(
                'stays at the top on the surface, a 1px line under it, in %s mode',
                async (_, dark) => {
                    await mountStyled(fresh(), { dark })
                    for (const th of wrapper!.findAll('thead th')) {
                        const style = styleOf(th)
                        expect(style.position).toBe('sticky')
                        expect(style.top).toBe('0px')
                        expect(parseColor(style.backgroundColor)).toEqual(
                            tokenColor('--app-surface')
                        )
                        expect(style.borderBottomWidth).toBe('1px')
                        expect(style.borderBottomStyle).toBe('solid')
                        expect(parseColor(style.borderBottomColor)).toEqual(
                            tokenColor('--app-border')
                        )
                        expect(style.borderTopWidth).toBe('0px')
                    }
                }
            )

            it('lights an unsorted header under the pointer, and leaves the sorted one', async () => {
                const removeHover = injectState(':hover', '.hovered')
                try {
                    await mountStyled()
                    const surface = tokenColor('--app-surface')
                    for (const id of ['name', 'progress'] as const) {
                        expect(parseColor(styleOf(header(id)).backgroundColor)).toEqual(surface)
                        header(id).element.classList.add('hovered')
                    }
                    expect(lookOf('name').color).toEqual(tokenColor('--app-text-secondary'))
                    expect(parseColor(styleOf(header('name')).backgroundColor)).toEqual(
                        tokenColor('--app-surface-raised')
                    )
                    expect(lookOf('progress').color).toEqual(tokenColor('--app-text-primary'))
                    expect(parseColor(styleOf(header('progress')).backgroundColor)).toEqual(surface)
                } finally {
                    removeHover()
                }
            })

            // LOOM-143: the column edges' resize handles. At rest a faint line (--app-border at
            // half opacity), so the user knows where to press without reading it as a divider;
            // under the pointer or while dragged, the primary. The hit area is wider than the line.
            describe('the resize handles', () => {
                const lineOf = (id: ColumnId) => {
                    const style = styleOf(header(id).get('.tt-resizer-line'))
                    return {
                        color: parseColor(style.backgroundColor),
                        opacity: style.opacity,
                        width: style.width,
                        top: style.top,
                        bottom: style.bottom,
                        right: style.right
                    }
                }
                const rest = () => ({
                    color: tokenColor('--app-border'),
                    opacity: '0.5',
                    width: '1px',
                    // About 60% of the header's height, centred.
                    top: '20%',
                    bottom: '20%',
                    right: '0px'
                })
                const lit = () => ({ color: tokenColor('--app-primary'), opacity: '1' })

                it.each(LOOKS)(
                    'draw a faint line at the edge of every header but the last, in %s mode',
                    async (_, dark) => {
                        await mountStyled(fresh(), { dark })
                        const headers = wrapper!.findAll('thead th')
                        for (const th of headers) {
                            const area = styleOf(th.get('.tt-resizer'))
                            expect(area.position).toBe('absolute')
                            expect(area.right).toBe('0px')
                            expect(parseFloat(area.width)).toBeGreaterThanOrEqual(6)
                            expect(area.cursor).toBe('col-resize')
                        }
                        for (const th of headers.slice(0, -1)) {
                            const id = th.attributes('data-column') as ColumnId
                            expect(lineOf(id)).toEqual(rest())
                        }
                    }
                )

                // The last column can be resized too, but a line after it at rest would read as
                // the divider LOOM-143 decided against: it shows only under the pointer.
                it.each(LOOKS)(
                    "hide the last header's line at rest, and light it under the pointer, in %s mode",
                    async (_, dark) => {
                        const removeHover = injectState(':hover', '.hovered')
                        try {
                            await mountStyled(fresh(), { dark })
                            const last = wrapper!.findAll('thead th').at(-1)!
                            const id = last.attributes('data-column') as ColumnId
                            expect(lineOf(id)).toEqual({ ...rest(), opacity: '0' })
                            last.get('.tt-resizer').element.classList.add('hovered')
                            expect(lineOf(id)).toMatchObject(lit())
                        } finally {
                            removeHover()
                        }
                    }
                )

                it.each(LOOKS)(
                    'light the line in the primary under the pointer, in %s mode',
                    async (_, dark) => {
                        const removeHover = injectState(':hover', '.hovered')
                        try {
                            await mountStyled(fresh(), { dark })
                            header('eta').get('.tt-resizer').element.classList.add('hovered')
                            expect(lineOf('eta')).toMatchObject(lit())
                            expect(lineOf('name')).toEqual(rest())
                        } finally {
                            removeHover()
                        }
                    }
                )

                // The pointer is captured during a drag, where :hover may not follow it.
                it('light the line of the handle being dragged, the last one too', async () => {
                    await mountStyled()
                    const last = wrapper!.findAll('thead th').at(-1)!
                    const lastId = last.attributes('data-column') as ColumnId
                    for (const id of ['eta', lastId] as ColumnId[]) {
                        header(id).get('.tt-resizer').element.classList.add('is-resizing')
                        expect(lineOf(id)).toMatchObject(lit())
                    }
                })
            })

            // The keyboard's focus on a header: a 1px outline in the primary inside its edges.
            it('outlines a header the keyboard focuses', async () => {
                const removeFocus = injectState(':focus-visible', '.focused')
                try {
                    await mountStyled()
                    const th = header('name')
                    expect(styleOf(th).outlineStyle).not.toBe('solid')
                    th.element.classList.add('focused')
                    const style = styleOf(th)
                    expect([style.outlineWidth, style.outlineStyle, style.outlineOffset]).toEqual([
                        '1px',
                        'solid',
                        '-1px'
                    ])
                    expect(parseColor(style.outlineColor)).toEqual(tokenColor('--app-primary'))
                } finally {
                    removeFocus()
                }
            })

            // Where the sorted header's arrow sits: pushed to the cell's far end, or drawn before
            // the title (LOOM-134).
            const sortPlaceOf = (id: ColumnId) => {
                const style = styleOf(header(id).get('.tt-sort-icon'))
                return { marginInlineStart: style.marginInlineStart, order: style.order }
            }

            it('puts the arrow at the right end of a sorted left-aligned header', async () => {
                usePrefsStore().set('sortColumn', 'name')
                await mountStyled()
                expect(sortPlaceOf('name')).toMatchObject({ marginInlineStart: 'auto' })
                expect(sortPlaceOf('name').order).not.toBe('-1')
            })

            it('puts the arrow before the title of a sorted right-aligned header', async () => {
                usePrefsStore().set('sortColumn', 'size')
                await mountStyled()
                expect(sortPlaceOf('size')).toMatchObject({ order: '-1' })
                expect(sortPlaceOf('size').marginInlineStart).not.toBe('auto')
                expect(styleOf(header('size').get('.tt-header-content')).justifyContent).toBe(
                    'flex-end'
                )
            })

            // Name and two icon columns: Private left-aligned, Queue Position right-aligned.
            const iconColumns = () =>
                usePrefsStore().set('columns', [
                    { id: 'name', width: 300, enabled: true },
                    { id: 'private', width: 60, enabled: true },
                    { id: 'queue', width: 60, enabled: true }
                ] as ColumnPref[])

            it('puts the arrow at the right end of a sorted left-aligned icon header', async () => {
                iconColumns()
                usePrefsStore().set('sortColumn', 'private')
                await mountStyled()
                expect(sortPlaceOf('private')).toMatchObject({ marginInlineStart: 'auto' })
                expect(sortPlaceOf('private').order).not.toBe('-1')
            })

            it('puts the arrow before the icon of a sorted right-aligned icon header', async () => {
                iconColumns()
                usePrefsStore().set('sortColumn', 'queue')
                await mountStyled()
                expect(sortPlaceOf('queue')).toMatchObject({ order: '-1' })
                expect(sortPlaceOf('queue').marginInlineStart).not.toBe('auto')
                // The icon keeps its place in the flow, so the arrow's order draws it first.
                expect(styleOf(header('queue').get('.tt-header-icon')).order).toBe('0')
            })

            // How a header's title is drawn: an icon column's is visually hidden (LOOM-114), a
            // text column's wraps when the prefs say so.
            const titleOf = (id: ColumnId) => {
                const style = styleOf(header(id).get('.tt-title'))
                return {
                    position: style.position,
                    clipPath: style.clipPath,
                    whiteSpace: style.whiteSpace
                }
            }

            it.each([
                ['', false],
                [', with wrapped headers', true]
            ])(
                "hides an icon column's title visually but not a text column's%s",
                async (_, wrap) => {
                    const prefs = usePrefsStore()
                    prefs.set('wrapHeader', wrap)
                    prefs.set('columns', [
                        { id: 'name', width: 300, enabled: true },
                        { id: 'private', width: 60, enabled: true },
                        { id: 'ratio', width: 80, enabled: true }
                    ] as ColumnPref[])
                    await mountStyled()
                    expect(titleOf('private')).toEqual({
                        position: 'absolute',
                        clipPath: 'inset(50%)',
                        whiteSpace: 'nowrap'
                    })
                    expect(titleOf('ratio')).toMatchObject({
                        whiteSpace: wrap ? 'normal' : 'nowrap'
                    })
                    expect(titleOf('ratio').position).not.toBe('absolute')
                    expect(titleOf('ratio').clipPath).not.toBe('inset(50%)')
                }
            )
        })

        describe('the rows', () => {
            // LOOM-142: no line between the rows, as the user's image shows: they sit on the
            // plain surface, with no divider on a row or its cells, and no pattern behind them.
            it.each(
                PLACES.flatMap(([place, mobile]) =>
                    LOOKS.map(([look, dark]) => [place, look, mobile, dark] as const)
                )
            )('draws no line between the rows on %s in %s mode', async (_, __, mobile, dark) => {
                await mountStyled(fresh(), { mobile, dark })
                const rows = wrapper!.findAll('tr.tt-row')
                expect(rows).toHaveLength(3)
                for (const row of rows) {
                    expect(styleOf(row).borderBottomWidth).toBe('0px')
                    for (const td of row.findAll('td')) {
                        expect(styleOf(td).borderBottomWidth).toBe('0px')
                        expect(styleOf(td).borderTopWidth).toBe('0px')
                    }
                }
                expect(parseColor(styleOf(rowOf('alpha')).backgroundColor)).toEqual(
                    tokenColor('--app-surface')
                )
                expect(styleOf(wrapper!.get('table.tt-table')).backgroundImage).toBe('none')
                expect(styleOf(wrapper!.get('tbody')).backgroundImage).toBe('none')
            })

            // The grid's --row-height, the virtualizer's row height, is the height drawn. The
            // cells pad the sides only, so the text does not grow the row. A phone's card reads in
            // the larger stacked text (lr.$text-size-stacked, 0.88rem; 0.8125rem on a desktop).
            it.each([
                ['a desktop', false, ROW_HEIGHT, '9.6px', '13px'],
                ['a phone', true, ROW_HEIGHT_STACKED, '12px', '14.08px']
            ])(
                'draws a row at the grid row height on %s, its cells padded at the sides',
                async (_, mobile, height, side, fontSize) => {
                    await mountStyled(fresh(), { mobile })
                    const row = styleOf(rowOf('alpha'))
                    expect([row.height, row.fontSize]).toEqual([`${height}px`, fontSize])
                    const td = styleOf(rowOf('alpha').get('td'))
                    expect([
                        td.paddingTop,
                        td.paddingRight,
                        td.paddingBottom,
                        td.paddingLeft
                    ]).toEqual(['0px', side, '0px', side])
                }
            )

            // A spacer stands in for the rows not drawn at exactly their height: no padding of
            // its own adds to it.
            it('pads no spacer', async () => {
                await mountStyled(torrents(2000))
                const td = styleOf(wrapper!.get('tr.tt-spacer-bottom td'))
                expect([td.paddingTop, td.paddingBottom]).toEqual(['0px', '0px'])
            })

            it('lights an unselected row under the pointer, and leaves a selected one', async () => {
                const removeHover = injectState(':hover', '.hovered')
                try {
                    await mountStyled()
                    useListViewStore().select([2])
                    await flushPromises()
                    const fill = styleOf(rowOf('bravo')).backgroundColor
                    for (const name of ['alpha', 'bravo']) {
                        rowOf(name).element.classList.add('hovered')
                    }
                    expect(parseColor(styleOf(rowOf('alpha')).backgroundColor)).toEqual(
                        tokenColor('--app-surface-raised')
                    )
                    expect(styleOf(rowOf('bravo')).backgroundColor).toBe(fill)
                } finally {
                    removeHover()
                }
            })

            // LOOM-140: the keyboard's cursor row is the only row with a focus marker, a 1px ring
            // inside it while the grid has the keyboard's focus: in the on-selected colour on a
            // selected row, so the moving end of a selection shows; in the primary on a row that
            // Ctrl+click took out of the selection, which then has the ring alone.
            describe('the cursor ring', () => {
                const ringOf = (name: string) => {
                    const style = styleOf(rowOf(name))
                    return style.outlineStyle === 'solid'
                        ? {
                              width: style.outlineWidth,
                              offset: style.outlineOffset,
                              color: parseColor(style.outlineColor)
                          }
                        : null
                }
                const rings = () =>
                    Object.fromEntries(['alpha', 'bravo', 'charlie'].map((n) => [n, ringOf(n)]))
                const ring = (token: string) => ({
                    width: '1px',
                    offset: '-1px',
                    color: tokenColor(token)
                })
                const key = async (key: string, init: KeyboardEventInit = {}) => {
                    scroller().element.dispatchEvent(
                        new KeyboardEvent('keydown', { key, bubbles: true, ...init })
                    )
                    await nextTick()
                }

                let removeFocus: () => void
                beforeEach(() => {
                    removeFocus = injectState(':focus-visible', '.focused')
                })
                afterEach(() => removeFocus())

                it.each(LOOKS)(
                    'rings the cursor row alone, after Shift+arrows and Ctrl+A, in %s mode',
                    async (_, dark) => {
                        await mountStyled(fresh(), { dark })
                        scroller().element.focus()
                        scroller().element.classList.add('focused')
                        await key('Home')
                        await key('ArrowDown', { shiftKey: true })
                        await key('ArrowDown', { shiftKey: true })
                        expect(useListViewStore().selection.size).toBe(3)
                        const onSelected = {
                            alpha: null,
                            bravo: null,
                            charlie: ring('--app-on-selected')
                        }
                        expect(rings()).toEqual(onSelected)
                        await key('a', { code: 'KeyA', ctrlKey: true })
                        expect(rings()).toEqual(onSelected)
                    }
                )

                it.each(LOOKS)(
                    'rings a cursor row Ctrl+click unselected in the primary, unfilled, in %s mode',
                    async (_, dark) => {
                        await mountStyled(fresh(), { dark })
                        scroller().element.classList.add('focused')
                        await rowOf('alpha').get('td').trigger('click')
                        await rowOf('bravo').get('td').trigger('click', { ctrlKey: true })
                        await rowOf('bravo').get('td').trigger('click', { ctrlKey: true })
                        expect(rings()).toEqual({
                            alpha: null,
                            bravo: ring('--app-primary'),
                            charlie: null
                        })
                        expect(parseColor(styleOf(rowOf('bravo')).backgroundColor)).toEqual(
                            tokenColor('--app-surface')
                        )
                    }
                )

                it('draws no ring while the grid does not have the keyboard focus', async () => {
                    await mountStyled()
                    await rowOf('bravo').get('td').trigger('click')
                    expect(rings()).toEqual({ alpha: null, bravo: null, charlie: null })
                })

                // WAI-ARIA's grid: the active row shows the focus the grid holds, so the grid
                // draws no ring of its own around it. With no row active, as with no rows, the
                // grid rings itself, as the header cells are ringed: the focus always shows.
                const gridRing = () => {
                    const style = styleOf(scroller())
                    return style.outlineStyle === 'solid'
                        ? {
                              width: style.outlineWidth,
                              offset: style.outlineOffset,
                              color: parseColor(style.outlineColor)
                          }
                        : style.outlineStyle
                }

                it('draws no ring around the grid while a row is active', async () => {
                    await mountStyled()
                    scroller().element.focus()
                    scroller().element.classList.add('focused')
                    await nextTick()
                    expect(scroller().attributes('aria-activedescendant')).toBe('torrent-row-1')
                    expect(gridRing()).toBe('none')
                })

                it('rings the grid itself while no row is active, as with no rows', async () => {
                    await mountStyled([])
                    scroller().element.focus()
                    scroller().element.classList.add('focused')
                    await nextTick()
                    expect(scroller().attributes('aria-activedescendant')).toBeUndefined()
                    expect(gridRing()).toEqual(ring('--app-primary'))
                })
            })
        })

        describe('a stopped row', () => {
            const colorOf = (name: string, selector: string) =>
                styleOf(rowOf(name).get(selector)).color

            // The colours of the pieces of charlie's (stopped) row, in the order given.
            const colorsOf = (selector: string) =>
                rowOf('charlie')
                    .findAll(selector)
                    .map((el) => styleOf(el).color)

            // A desktop row's progress is the bar alone (compact), its status in the tooltip.
            const mountDesktop = () => {
                usePrefsStore().set('columns', [
                    { id: 'name', width: 300, enabled: true },
                    { id: 'private', width: 60, enabled: true }
                ] as ColumnPref[])
                return mountStyled(fresh().map((t) => ({ ...t, is_private: true })))
            }

            // A phone's card: its status label under the bar, and the download and upload arrows
            // (a stopped torrent shows no ETA).
            const mountPhone = () => mountStyled(fresh(), { mobile: true })
            const PHONE_PIECES = '.torrent-progress-status, .stacked-figure .pi'

            // Every row carries a label chip.
            const mountLabels = () => {
                usePrefsStore().set('columns', [
                    { id: 'name', width: 300, enabled: true },
                    { id: 'labels', width: 120, enabled: true }
                ] as ColumnPref[])
                return mountStyled(fresh().map((t) => ({ ...t, labels: ['linux'] })))
            }

            const opacityOf = (name: string, selector: string) =>
                styleOf(rowOf(name).get(selector)).opacity

            // The pale stopped colour of the Nordic palette (#c0cdd7 light, #4f6372 dark), pinned
            // so a revert to the dim text tokens (#516d80 light, #7590a3 dark) fails.
            it.each([
                ['light', false, 'rgb(192, 205, 215)'],
                ['dark', true, 'rgb(79, 99, 114)']
            ])(
                'greys its name out in the pale stopped colour of %s mode',
                async (_, dark, pale) => {
                    await mountStyled(fresh(), { dark })
                    expect(colorOf('charlie', '.cell-name')).toBe(pale)
                }
            )

            // At least as greyed out against an active row's figures as LOOM-96 left it (LOOM-112's
            // D2): 3.60:1 light, 2.09:1 dark then; 3.70:1 and 3.29:1 now.
            it.each([
                ['light', false, 3.6],
                ['dark', true, 2.09]
            ])(
                'stands apart from an active row as far as before in %s mode',
                async (_, dark, floor) => {
                    await mountStyled(fresh(), { dark })
                    const stopped = parseColor(colorOf('charlie', '.cell-name'))
                    const figures = parseColor(styleOf(rowOf('alpha')).color)
                    expect(contrast(stopped, figures)).toBeGreaterThanOrEqual(floor)
                }
            )

            it('fades its label chips, and an active row keeps them whole', async () => {
                await mountLabels()
                expect(opacityOf('charlie', '.cell-chip')).toBe('0.6')
                expect(opacityOf('alpha', '.cell-chip')).toBe('1')
            })

            it('greys its private icon out as pale as its name', async () => {
                await mountDesktop()
                const pale = colorOf('charlie', '.cell-name')
                expect(pale).not.toBe(colorOf('alpha', '.cell-name'))
                expect(colorOf('charlie', '.cell-private .pi')).toBe(pale)
            })

            it('keeps its private icon on-selected once selected', async () => {
                await mountDesktop()
                useListViewStore().select([3])
                await flushPromises()
                const onSelected = colorOf('charlie', '.cell-name')
                expect(parseColor(onSelected)).toEqual(tokenColor('--app-on-selected'))
                expect(colorOf('charlie', '.cell-private .pi')).toBe(onSelected)
            })

            it('greys its status label and figure icons out as pale as its name on a phone', async () => {
                await mountPhone()
                const pale = colorOf('charlie', '.cell-name')
                expect(pale).not.toBe(colorOf('alpha', '.cell-name'))
                expect(colorsOf(PHONE_PIECES)).toEqual([pale, pale, pale])
            })

            it('keeps its status label and figure icons on-selected once selected on a phone', async () => {
                await mountPhone()
                useListViewStore().select([3])
                await flushPromises()
                const onSelected = colorOf('charlie', '.cell-name')
                expect(colorsOf(PHONE_PIECES)).toEqual([onSelected, onSelected, onSelected])
            })
        })

        describe('a selected row', () => {
            const trackOf = (name: string) => styleOf(rowOf(name).get('.torrent-progress-track'))

            // The primary as a solid fill, its name in the on-selected ink: white on Fjord Slate
            // (6.01:1) light, Nordic Moon on Harbor Mist (6.52:1) dark.
            it.each([
                ['light', false, 'rgb(255, 255, 255)', 'rgb(70, 103, 125)'],
                ['dark', true, 'rgb(11, 30, 42)', 'rgb(126, 165, 193)']
            ])('paints its name on the primary fill in %s mode', async (_, dark, name, fill) => {
                await mountStyled(fresh(), { dark })
                useListViewStore().select([3])
                await flushPromises()
                const row = rowOf('charlie')
                expect(styleOf(row.get('.cell-name')).color).toBe(name)
                expect(styleOf(row).backgroundColor).toBe(fill)
            })

            // The parts of a bar's look that a frame changes: the track's box, and the fill's
            // rounded end.
            const frameOf = (name: string) => {
                const track = trackOf(name)
                const fill = styleOf(rowOf(name).get('.torrent-progress-fill'))
                return {
                    border: [track.borderTopStyle, track.borderTopWidth],
                    margin: track.marginTop,
                    boxSizing: track.boxSizing,
                    radius: track.borderTopLeftRadius,
                    fillRadius: fill.borderTopRightRadius
                }
            }

            // The user's call (LOOM-100): no frame around a selected row's bar, as in 7fbe82d,
            // though a full bar then all but vanishes on the primary. Only the track's colour
            // changes, and the track stays drawn to the right of the fill alone (ProgressBar's
            // gradient), not solid.
            it.each(PLACES)(
                'draws its bar unframed, as an unselected row does, on %s',
                async (_, mobile) => {
                    await mountStyled(fresh(), { mobile })
                    useListViewStore().select([3])
                    await flushPromises()
                    expect(rowOf('charlie').classes()).toContain('is-selected')
                    expect(frameOf('charlie')).toEqual(frameOf('alpha'))
                    expect(trackOf('charlie').backgroundImage).toMatch(/^linear-gradient\(to right/)
                    expect(parseColor(trackOf('charlie').getPropertyValue('--track'))).toEqual(
                        tokenColor('--app-on-selected')
                    )
                }
            )
        })
    })
})
