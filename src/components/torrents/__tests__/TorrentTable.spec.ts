import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import { nextTick, ref } from 'vue'
import type { DraggableEvent, UseDraggableOptions } from 'vue-draggable-plus'
import { ROW_HEIGHT, ROW_HEIGHT_STACKED } from '@/lib/columnLayout'
import { COLUMNS, type ColumnId } from '@/lib/columns'
import type { ColumnPref } from '@/lib/config'
import { TorrentStatus, type Torrent } from '@/lib/types'
import { usePrefsStore } from '@/stores/prefs'
import { useListViewStore } from '@/stores/listView'
import TorrentTable from '../TorrentTable.vue'
import TorrentStackedCell from '../TorrentStackedCell.vue'
import ProgressBar from '../ProgressBar.vue'
import { parseColor, tokenColor } from '@/__tests__/colors'
import { compileComponentStyles, compileSheet, injectStyles } from '@/__tests__/styles'
import { sizeTheScroller, stubPointerCapture } from '@/__tests__/virtualGrid'

// The torrent table through its public face: the torrents in, `open` and `context` out, the prefs
// and the selection in their stores. How the grid draws, selects and scrolls is TorrentGrid.spec's,
// its header TorrentTableHeader.spec's, its rows TorrentRow.spec's; here is one case of each
// feature, end to end.

const viewport = vi.hoisted(() => ({ mobile: undefined as unknown as { value: boolean } }))

vi.mock('@/composables/useBreakpoints', () => ({
    useBreakpoints: () => ({ isMobile: viewport.mobile })
}))

// SortableJS runs as it is; what the header hands it is kept, so a test can play a drop SortableJS
// cannot perform in jsdom.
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
    { id: 2, name: 'bravo', status: TorrentStatus.Seed, percent_done: 1, rate_upload: 3000 },
    { id: 3, name: 'charlie', status: TorrentStatus.Stopped, percent_done: 0.1, eta: -1 }
]

const fresh = () => TORRENTS.map((t) => ({ ...t }))

const many = (count: number): Torrent[] =>
    Array.from({ length: count }, (_, i) => ({ id: i + 1, name: `t${i + 1}` }))

// The scroller's height in px: 20 desktop rows, 10 stacked ones.
const VIEW_HEIGHT = 640

let wrapper: VueWrapper | undefined
let scrollHeight = 0
let unsizeTheScroller: () => void

// Attached, so focus and the real styles reach it. The rows settle a tick after mounting.
async function mountTable(torrents: Torrent[] = fresh(), listeners: Record<string, unknown> = {}) {
    scrollHeight = torrents.length * (viewport.mobile.value ? ROW_HEIGHT_STACKED : ROW_HEIGHT)
    wrapper = mount(TorrentTable, {
        props: { torrents, ...listeners },
        attachTo: document.body,
        global: { plugins: [PrimeVue] }
    })
    await flushPromises()
    return wrapper
}

const scroller = () => wrapper!.get<HTMLElement>('.tt-scroller')
const headerTitles = () => wrapper!.findAll('thead th .tt-title').map((th) => th.text())
const header = (id: ColumnId) => wrapper!.get<HTMLElement>(`thead th[data-column="${id}"]`)
const rows = () => wrapper!.findAll('tbody tr.tt-row')
const rowNames = () => rows().map((tr) => tr.find('td').text())
const rowOf = (name: string) => {
    const row = rows().find((tr) => tr.text().includes(name))
    if (!row) throw new Error(`no row for ${name}`)
    return row
}
// A click lands on a row's cell, or on what the cell holds.
const cellOf = (name: string) => rowOf(name).get('td')
const selected = () => [...useListViewStore().selection].sort((a, b) => a - b)

const enabledIds = (columns: ColumnPref[]) => columns.filter((c) => c.enabled).map((c) => c.id)
const labelOf = (id: ColumnId) => COLUMNS.find((c) => c.id === id)!.label

// A key pressed on the grid, which holds the keyboard's focus.
async function hit(key: string, init: KeyboardEventInit = {}) {
    scroller().element.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
    )
    await nextTick()
}

describe('TorrentTable', () => {
    beforeEach(() => {
        localStorage.clear()
        setActivePinia(createPinia())
        viewport.mobile = ref(false)
        unsizeTheScroller = sizeTheScroller({
            width: 1000,
            height: VIEW_HEIGHT,
            scrollHeight: () => scrollHeight
        })
    })
    afterEach(() => {
        vi.useRealTimers()
        wrapper?.unmount()
        wrapper = undefined
        vi.restoreAllMocks()
        unsizeTheScroller()
        document.body.innerHTML = ''
    })

    it('heads its grid with the enabled columns, in prefs order', async () => {
        await mountTable()
        expect(headerTitles()).toEqual(enabledIds(usePrefsStore().prefs.columns).map(labelOf))

        usePrefsStore().set('columns', [
            { id: 'name', width: 300, enabled: true },
            { id: 'hash', width: 100, enabled: false },
            { id: 'ratio', width: 80, enabled: true },
            { id: 'status', width: 120, enabled: true }
        ] as ColumnPref[])
        await nextTick()
        expect(headerTitles()).toEqual(['Name', 'Ratio', 'Status'])
        expect(rowOf('alpha').findAll('td')).toHaveLength(3)
    })

    it('orders the rows by the sort prefs', async () => {
        await mountTable()
        // Default: Progress, descending.
        expect(rowNames()).toEqual(['bravo', 'alpha', 'charlie'])

        const prefs = usePrefsStore()
        prefs.set('sortColumn', 'name')
        prefs.set('sortDirection', 'asc')
        await nextTick()
        expect(rowNames()).toEqual(['alpha', 'bravo', 'charlie'])

        prefs.set('sortDirection', 'desc')
        await nextTick()
        expect(rowNames()).toEqual(['charlie', 'bravo', 'alpha'])

        // An unknown ETA (-1) sorts last, as sortTorrents says, not first as a plain number would.
        prefs.set('sortColumn', 'eta')
        prefs.set('sortDirection', 'asc')
        await nextTick()
        expect(rowNames()).toEqual(['bravo', 'alpha', 'charlie'])
    })

    it('sorts by a clicked header, and flips the direction on a second click', async () => {
        await mountTable()
        const prefs = usePrefsStore()

        await header('name').trigger('click')
        expect([prefs.prefs.sortColumn, prefs.prefs.sortDirection]).toEqual(['name', 'asc'])
        expect(rowNames()).toEqual(['alpha', 'bravo', 'charlie'])
        expect(header('name').attributes('aria-sort')).toBe('ascending')

        await header('name').trigger('click')
        expect(prefs.prefs.sortDirection).toBe('desc')
        expect(rowNames()).toEqual(['charlie', 'bravo', 'alpha'])
        expect(header('name').attributes('aria-sort')).toBe('descending')
    })

    it('wraps the header text when the prefs say so', async () => {
        await mountTable()
        expect(wrapper!.get('thead').classes()).not.toContain('wrap-header')
        usePrefsStore().set('wrapHeader', true)
        await nextTick()
        expect(wrapper!.get('thead').classes()).toContain('wrap-header')
    })

    // The rules of what a drag stores are lib/columnLayout's resizedWidth.
    it('stores a dragged column width, keeping the scroll position and the focused header', async () => {
        const restoreCapture = stubPointerCapture()
        try {
            usePrefsStore().set('columns', [
                { id: 'name', width: 300, enabled: true },
                { id: 'eta', width: 100, enabled: true },
                { id: 'ratio', width: 80, enabled: true }
            ] as ColumnPref[])
            await mountTable(many(60))
            const el = scroller().element
            el.scrollTop = 320
            el.scrollLeft = 150
            el.dispatchEvent(new Event('scroll'))
            await nextTick()
            header('eta').element.focus()
            Object.defineProperty(header('eta').element, 'offsetWidth', { value: 100 })
            const handle = header('eta').get('.tt-resizer').element
            const send = (type: string, clientX: number) =>
                handle.dispatchEvent(
                    new PointerEvent(type, { pointerId: 1, button: 0, clientX, bubbles: true })
                )
            send('pointerdown', 500)
            send('pointermove', 560)
            send('pointerup', 560)
            await flushPromises()

            expect(usePrefsStore().prefs.columns.find((c) => c.id === 'eta')!.width).toBe(160)
            expect(scroller().element).toBe(el)
            expect([el.scrollTop, el.scrollLeft]).toEqual([320, 150])
            expect(document.activeElement).toBe(header('eta').element)
        } finally {
            restoreCapture()
        }
    })

    // What SortableJS does to the DOM on a drop, then its report of it. The rules of what is stored
    // are lib/columnLayout's reorderColumns.
    it('stores a new column order after a header drop, a hidden column keeping its slot', async () => {
        const prefs = usePrefsStore()
        prefs.set('columns', [
            { id: 'name', width: 300, enabled: true },
            { id: 'hash', width: 100, enabled: false },
            { id: 'progress', width: 200, enabled: true },
            { id: 'eta', width: 80, enabled: true }
        ] as ColumnPref[])
        await mountTable()

        // Name dropped after ETA.
        const row = wrapper!.get<HTMLElement>('thead tr').element
        const item = header('name').element
        const event = (e: Partial<Omit<DraggableEvent, 'item'>>) =>
            ({ item, ...e }) as DraggableEvent
        sortable.options!.onChoose!(event({ from: row, oldIndex: 0 }))
        row.appendChild(item)
        sortable.options!.onUpdate!(event({ from: row, to: row, oldIndex: 0, newIndex: 2 }))
        await flushPromises()

        expect(prefs.prefs.columns.map((c) => c.id)).toEqual(['progress', 'hash', 'eta', 'name'])
        expect(headerTitles()).toEqual(['Progress', 'ETA', 'Name'])
        expect(rowOf('alpha').findAll('td')[2].text()).toBe('alpha')
        expect(document.activeElement).toBe(header('name').element)
    })

    it('selects rows by id with modifier clicks, and keeps them selected across a poll', async () => {
        await mountTable()
        // The rows in the default order: bravo, alpha, charlie.
        await cellOf('bravo').trigger('click')
        await cellOf('charlie').trigger('click', { ctrlKey: true })
        expect(selected()).toEqual([2, 3])
        // From the last clicked row, charlie.
        await cellOf('alpha').trigger('click', { shiftKey: true })
        expect(selected()).toEqual([1, 3])

        // A poll hands over new objects for the same torrents.
        await wrapper!.setProps({ torrents: fresh() })
        expect(rows().map((tr) => tr.attributes('aria-selected'))).toEqual([
            'false',
            'true',
            'true'
        ])
    })

    it('drops the selection of torrents that have left the list', async () => {
        await mountTable()
        useListViewStore().select([1, 2])
        await wrapper!.setProps({ torrents: fresh().filter((t) => t.id !== 2) })
        expect(selected()).toEqual([1])
    })

    it('draws a long list as a window of rows, and selects every row with Ctrl+A', async () => {
        await mountTable(many(60))
        expect(rows().length).toBeLessThan(60)
        await hit('a', { code: 'KeyA', ctrlKey: true })
        expect(useListViewStore().selection.size).toBe(60)
    })

    it('selects the next row alone with the arrow keys, and opens it on Enter', async () => {
        await mountTable()
        await cellOf('bravo').trigger('click')
        await hit('ArrowDown')
        expect(selected()).toEqual([1])
        expect(scroller().attributes('aria-activedescendant')).toBe('torrent-row-1')
        expect(wrapper!.emitted('open')).toBeUndefined()

        await hit('Enter')
        expect(wrapper!.emitted('open')).toEqual([[1, 'keyboard']])
    })

    it('opens a double-clicked row, and not a clicked one', async () => {
        await mountTable()
        await cellOf('charlie').trigger('click')
        expect(wrapper!.emitted('open')).toBeUndefined()
        await cellOf('bravo').trigger('dblclick')
        expect(wrapper!.emitted('open')).toEqual([[2, 'pointer']])
    })

    it('selects a right-clicked row before asking for its menu', async () => {
        const listView = useListViewStore()
        listView.select([2])
        let selectionAtEmit: number[] = []
        await mountTable(fresh(), {
            onContext: () => (selectionAtEmit = [...listView.selection])
        })

        await cellOf('alpha').trigger('contextmenu')

        expect(selectionAtEmit).toEqual([1])
        const emitted = wrapper!.emitted('context')!
        expect(emitted).toHaveLength(1)
        expect((emitted[0][0] as Event).type).toBe('contextmenu')
    })

    describe('on a phone', () => {
        beforeEach(() => {
            viewport.mobile.value = true
        })

        it('draws each torrent as a stacked card, with no header', async () => {
            await mountTable()
            expect(wrapper!.get('.torrent-table').classes()).toContain('stacked')
            expect(wrapper!.find('thead').exists()).toBe(false)
            expect(rows().map((tr) => tr.findAll('td').length)).toEqual([1, 1, 1])
            expect(wrapper!.findAllComponents(TorrentStackedCell)).toHaveLength(3)
            expect(scroller().element.style.getPropertyValue('--row-height')).toBe(
                `${ROW_HEIGHT_STACKED}px`
            )
        })

        it('opens a tapped torrent', async () => {
            await mountTable()
            await cellOf('alpha').trigger('click')
            expect(wrapper!.emitted('open')).toEqual([[1, 'pointer']])
        })

        // The press is handled once: the click that ends it opens nothing.
        it('selects a long-pressed torrent and asks for its menu once', async () => {
            await mountTable()
            vi.useFakeTimers()
            const name = rowOf('charlie').get('.stacked-name')
            await name.trigger('touchstart', { touches: [{ clientX: 5, clientY: 5 }] })
            vi.advanceTimersByTime(500)

            expect(selected()).toEqual([3])
            const emitted = wrapper!.emitted('context')!
            expect(emitted).toHaveLength(1)
            expect((emitted[0][0] as Event).type).toBe('touchstart')

            await name.trigger('touchend')
            await name.trigger('click')
            expect(wrapper!.emitted('open')).toBeUndefined()
        })
    })

    describe('in the real styles', () => {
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
        afterEach(() => removeStyles())

        const styleOf = (el: { element: Element }) => getComputedStyle(el.element)

        const PLACES = [
            ['a desktop', false],
            ['a phone', true]
        ] as const

        // LOOM-142: the rows sit on the plain surface, no line between them and no pattern
        // behind them (LOOM-115's empty-row lines are gone with the gap they masked).
        it.each(PLACES)(
            'draws no row border and no background pattern on %s',
            async (_, mobile) => {
                viewport.mobile.value = mobile
                await mountTable()
                for (const row of rows()) {
                    expect(styleOf(row).borderBottomWidth).toBe('0px')
                    for (const td of row.findAll('td'))
                        expect(styleOf(td).borderBottomWidth).toBe('0px')
                }
                expect(parseColor(styleOf(rowOf('alpha')).backgroundColor)).toEqual(
                    tokenColor('--app-surface')
                )
                expect(styleOf(wrapper!.get('table')).backgroundImage).toBe('none')
                expect(styleOf(wrapper!.get('tbody')).backgroundImage).toBe('none')
            }
        )

        // With no torrents, no row: the body is empty, and the grid shows its plain surface.
        it.each(PLACES)('draws an empty body on the plain surface on %s', async (_, mobile) => {
            viewport.mobile.value = mobile
            await mountTable([])
            expect(wrapper!.findAll('tbody tr')).toHaveLength(0)
            expect(parseColor(styleOf(scroller()).backgroundColor)).toEqual(
                tokenColor('--app-surface')
            )
            expect(styleOf(wrapper!.get('table')).backgroundImage).toBe('none')
            expect(styleOf(wrapper!.get('tbody')).backgroundImage).toBe('none')
        })
    })
})
