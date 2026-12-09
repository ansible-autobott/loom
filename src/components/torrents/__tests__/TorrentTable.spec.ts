import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import { COLUMNS, type ColumnId } from '@/lib/columns'
import { COLUMN_WIDTH_MAX, COLUMN_WIDTH_MIN, type ColumnPref } from '@/lib/config'
import { TorrentStatus, type Torrent } from '@/lib/types'
import { usePrefsStore } from '@/stores/prefs'
import { useListViewStore } from '@/stores/listView'
import TorrentTable from '../TorrentTable.vue'
import TorrentStackedCell from '../TorrentStackedCell.vue'
import ProgressBar from '../ProgressBar.vue'
import { contrast, parseColor, tokenColor } from '@/__tests__/colors'
import { compileComponentStyles, compileSheet, injectStyles } from '@/__tests__/styles'

const viewport = vi.hoisted(() => ({ mobile: false }))

vi.mock('@/composables/useBreakpoints', async () => {
    const { ref } = await import('vue')
    return {
        useBreakpoints: () => ({
            isMobile: ref(viewport.mobile),
            isTablet: ref(false),
            isDesktop: ref(!viewport.mobile)
        })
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

// Attached, so the stylesheet below reaches it: the virtual scroller reads the content's padding.
// Each test unmounts its own and leaves an empty body. The rows settle a tick after mounting.
const mounted: VueWrapper[] = []
let layoutStyle: HTMLStyleElement

async function mountTable(torrents: Torrent[] = fresh(), listeners: Record<string, unknown> = {}) {
    const wrapper = mount(TorrentTable, {
        props: { torrents, ...listeners },
        attachTo: document.body,
        global: { plugins: [PrimeVue] }
    })
    mounted.push(wrapper)
    await flushPromises()
    return wrapper
}

type Wrapper = VueWrapper<InstanceType<typeof TorrentTable>>

// Which DataTable instance the table shows, to tell a new table from the old one. By id:
// `expect(a).not.toBe(b)` deep-compares two different values for its failure message, and
// deep-comparing two component instances lists their keys, which makes Vue warn in development
// mode.
const tableId = (wrapper: Wrapper) => wrapper.findComponent(DataTable).vm.$.uid

const headerTitles = (wrapper: Wrapper) =>
    wrapper.findAll('thead th .p-datatable-column-title').map((th) => th.text())

const rowNames = (wrapper: Wrapper) =>
    wrapper.findAll('tbody tr[data-p-index]').map((tr) => tr.find('td').text())

const rowOf = (wrapper: Wrapper, name: string) => {
    const row = wrapper.findAll('tbody tr[data-p-index]').find((tr) => tr.text().includes(name))
    if (!row) throw new Error(`no row for ${name}`)
    return row
}

// Each header's inline width, keyed by column id, in display order.
const headerWidths = (wrapper: Wrapper) =>
    Object.fromEntries(
        wrapper
            .findAll<HTMLElement>('thead th[data-column]')
            .map((th) => [th.attributes('data-column'), th.element.style.width])
    )

const enabledIds = (columns: ColumnPref[]) => columns.filter((c) => c.enabled).map((c) => c.id)

const labelOf = (id: ColumnId) => COLUMNS.find((c) => c.id === id)!.label

// The app's real styles for the table's rows; the returned function takes them out again.
const injectRealStyles = () =>
    injectStyles(
        compileSheet('assets/main.scss'),
        compileSheet('assets/_torrent-table.scss'),
        compileComponentStyles('components/torrents/ProgressBar.vue', ProgressBar),
        compileComponentStyles('components/torrents/TorrentStackedCell.vue', TorrentStackedCell)
    )

describe('TorrentTable', () => {
    beforeEach(() => {
        localStorage.clear()
        viewport.mobile = false
        setActivePinia(createPinia())
        // jsdom lays nothing out; the virtual scroller draws rows only into a visible, sized box
        // whose padding it can read.
        layoutStyle = document.createElement('style')
        layoutStyle.textContent = '* { padding: 0px }'
        document.head.appendChild(layoutStyle)
        vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body)
        vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600)
        vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(1000)
    })
    afterEach(() => {
        vi.useRealTimers()
        vi.restoreAllMocks()
        mounted.splice(0).forEach((w) => w.unmount())
        document.body.innerHTML = ''
        layoutStyle.remove()
    })

    it('renders enabled columns in prefs order', async () => {
        const prefs = usePrefsStore()
        prefs.set('columns', [
            { id: 'name', width: 300, enabled: true },
            { id: 'hash', width: 100, enabled: false },
            { id: 'ratio', width: 80, enabled: true },
            { id: 'status', width: 120, enabled: true }
        ] as ColumnPref[])
        const wrapper = await mountTable()
        expect(headerTitles(wrapper)).toEqual(['Name', 'Ratio', 'Status'])
    })

    it('renders the default columns from the built-in prefs', async () => {
        const wrapper = await mountTable()
        expect(headerTitles(wrapper)).toEqual(
            enabledIds(usePrefsStore().prefs.columns).map(labelOf)
        )
    })

    it('writes the new order to prefs after a reorder', async () => {
        const prefs = usePrefsStore()
        prefs.set('columns', [
            { id: 'name', width: 300, enabled: true },
            { id: 'hash', width: 100, enabled: false },
            { id: 'progress', width: 200, enabled: true },
            { id: 'eta', width: 80, enabled: true },
            { id: 'ratio', width: 80, enabled: true }
        ] as ColumnPref[])
        const wrapper = await mountTable()

        // Name dropped after ETA.
        wrapper.findComponent(DataTable).vm.$emit('column-reorder', {
            originalEvent: new Event('drop'),
            dragIndex: 0,
            dropIndex: 2
        })
        await wrapper.vm.$nextTick()

        expect(enabledIds(prefs.prefs.columns)).toEqual(['progress', 'eta', 'name', 'ratio'])
        // A hidden column keeps its slot.
        expect(prefs.prefs.columns[1].id).toBe('hash')
        expect(headerTitles(wrapper)).toEqual(['Progress', 'ETA', 'Name', 'Ratio'])
    })

    describe('after a resize', () => {
        const STORED: ColumnPref[] = [
            { id: 'name', width: 300, enabled: true },
            { id: 'hash', width: 100, enabled: false },
            { id: 'eta', width: 100, enabled: true },
            { id: 'ratio', width: 80, enabled: true }
        ]
        const widths = () =>
            usePrefsStore()
                .prefs.columns.slice(0, 4)
                .map((c) => [c.id, c.width])

        // The DataTable has drawn the dragged column at its new width when it reports the resize.
        // The other headers report 1000 px (beforeEach), as a stretched column would. One table
        // per test: each resize looks the table up again, so a second one goes through the table
        // the first one rebuilt.
        let table: Wrapper | undefined
        async function resize(id: ColumnId, delta: number, drawn: number) {
            table ??= await mountTable()
            const th = table.get(`thead th[data-column="${id}"]`).element
            Object.defineProperty(th, 'offsetWidth', { value: drawn })
            table.findComponent(DataTable).vm.$emit('column-resize-end', { element: th, delta })
            await flushPromises()
        }

        beforeEach(() => {
            table = undefined
            usePrefsStore().set('columns', STORED)
        })

        it('stores a widened column at its stored width plus the drag', async () => {
            await resize('eta', 80, 180)
            expect(widths()).toEqual([
                ['name', 300],
                ['hash', 100],
                ['eta', 180],
                ['ratio', 80]
            ])
        })

        // A drag of a fraction of a pixel: the drawn width is rounded.
        it('stores a column widened by a fraction of a pixel', async () => {
            await resize('eta', 30.5, 131)
            expect(widths()[2]).toEqual(['eta', 131])
        })

        it('stores a widened Name drawn at its stored width at that width plus the drag', async () => {
            await resize('name', 20, 320)
            expect(widths()[0]).toEqual(['name', 320])
        })

        // LOOM-97: a drag of the stretched Name keeps it where it was dropped. It stores what is
        // drawn, either way, and the last column takes the spare width from then on.
        it('stores the drawn width of a narrowed stretched Name and stops Name filling', async () => {
            await resize('name', -100, 800)
            expect(widths()[0]).toEqual(['name', 800])
            expect(usePrefsStore().prefs.nameFills).toBe(false)
        })

        it('stores the drawn width of a widened stretched Name', async () => {
            await resize('name', 50, 950)
            expect(widths()[0]).toEqual(['name', 950])
            expect(usePrefsStore().prefs.nameFills).toBe(false)
        })

        // LOOM-104: in a wide window the stretched Name is drawn wider than the widest width.
        // Storing that widest width would shrink Name on a widening drag, so the drag is ignored
        // and Name keeps filling.
        it('ignores a widening drag of a stretched Name drawn wider than the widest width', async () => {
            await resize('name', 50, COLUMN_WIDTH_MAX + 250)
            expect(widths()[0]).toEqual(['name', 300])
            expect(usePrefsStore().prefs.nameFills).toBe(true)
        })

        // Narrowed there, it stores the widest width, so a drag on a wide window still sizes Name.
        it('stores the widest width of a narrowed stretched Name drawn wider', async () => {
            await resize('name', -50, COLUMN_WIDTH_MAX + 150)
            expect(widths()[0]).toEqual(['name', COLUMN_WIDTH_MAX])
            expect(usePrefsStore().prefs.nameFills).toBe(false)
        })

        it('draws Name at its stored width and stretches the last column after a Name drag', async () => {
            await resize('name', -100, 800)
            expect(headerWidths(table!)).toEqual({ name: '800px', eta: '100px', ratio: '' })
            expect(
                table!.get<HTMLTableElement>('table.p-datatable-table').element.style.minWidth
            ).toBe('980px')
        })

        // A click on the resizer reports a resize of 0: it must not lock the spare width into Name.
        it('lets Name fill after a click on its resizer', async () => {
            await resize('name', 0, 920)
            expect(widths()[0]).toEqual(['name', 300])
            expect(usePrefsStore().prefs.nameFills).toBe(true)
        })

        describe('of a stretched last column', () => {
            beforeEach(() => usePrefsStore().set('nameFills', false))

            // LOOM-77: the last column is drawn with the spare width in it. Storing what is drawn
            // would lock that spare into its narrowest width, and the stored width plus the drag
            // would draw it no wider, so the drag would seem to do nothing while it raised the
            // narrowest width.
            it('ignores a widening drag', async () => {
                await resize('ratio', 20, 920)
                expect(widths()[3]).toEqual(['ratio', 80])
            })

            // Narrowed, it may still be drawn wider than its narrowest width.
            it('keeps the stored width of a narrowing still drawn wider', async () => {
                await resize('ratio', -100, 800)
                expect(widths()[3]).toEqual(['ratio', 80])
            })

            // Name moved last stretches as the last column, under the same rules.
            it('keeps the stored width of a narrowed Name moved last', async () => {
                usePrefsStore().set('columns', [STORED[2], STORED[3], STORED[0], STORED[1]])
                await resize('name', -100, 800)
                expect(usePrefsStore().prefs.columns[2]).toEqual(STORED[0])
                expect(usePrefsStore().prefs.nameFills).toBe(false)
            })
        })

        // Moved last, a filling Name has no column to hand the spare width to: a drag of it
        // follows the stretched last column's rules, and Name keeps filling. Storing what is drawn
        // would lock the spare into its narrowest width (LOOM-77).
        describe('of a filling Name moved last', () => {
            beforeEach(() =>
                usePrefsStore().set('columns', [STORED[2], STORED[3], STORED[0], STORED[1]])
            )

            it('keeps the stored width of a narrowing still drawn wider', async () => {
                await resize('name', -100, 800)
                expect(usePrefsStore().prefs.columns[2]).toEqual(STORED[0])
                expect(usePrefsStore().prefs.nameFills).toBe(true)
            })

            it('ignores a widening drag', async () => {
                await resize('name', 50, 950)
                expect(usePrefsStore().prefs.columns[2]).toEqual(STORED[0])
                expect(usePrefsStore().prefs.nameFills).toBe(true)
            })
        })

        it('keeps a stored width within its limits', async () => {
            await resize('eta', -70, 30)
            expect(widths()[2]).toEqual(['eta', COLUMN_WIDTH_MIN])
            // A stretched Name narrowed in a very wide window.
            await resize('name', -100, 1200)
            expect(widths()[0]).toEqual(['name', COLUMN_WIDTH_MAX])
            await resize('name', 900, 1900)
            expect(widths()[0]).toEqual(['name', COLUMN_WIDTH_MAX])
        })

        // Before it reports a resize, PrimeVue fixes the table at the width it drew during the drag
        // (and every column, in a style element of its own). Only a new table drops that, so one
        // comes even when no stored width changes.
        it.each([
            ['a click on the resizer of a stretched Name', 'name', 0, 920, 300, true],
            ['a widened Name stretched past the widest width', 'name', 50, 1250, 300, true],
            ['a narrowed last column still drawn wider', 'ratio', -100, 800, 80, false],
            ['a widened last column still stretched', 'ratio', 50, 550, 80, false],
            ['a drag back to where it started', 'eta', 0, 100, 100, true],
            ['a drag past the narrowest width', 'eta', -70, 30, COLUMN_WIDTH_MIN, true]
        ] as const)(
            'mounts a new table after %s',
            async (_, id, delta, drawn, stored, nameFills) => {
                const prefs = usePrefsStore()
                prefs.set('nameFills', nameFills)
                prefs.set(
                    'columns',
                    STORED.map((c) => (c.id === id ? { ...c, width: stored } : c))
                )
                const wrapper = await mountTable()
                const before = tableId(wrapper)
                wrapper.get<HTMLTableElement>('table.p-datatable-table').element.style.width =
                    '1234px'
                const th = wrapper.get(`thead th[data-column="${id}"]`).element
                Object.defineProperty(th, 'offsetWidth', { value: drawn })

                wrapper
                    .findComponent(DataTable)
                    .vm.$emit('column-resize-end', { element: th, delta })
                await flushPromises()

                expect(prefs.prefs.columns.find((c) => c.id === id)?.width).toBe(stored)
                expect(prefs.prefs.nameFills).toBe(nameFills)
                expect(tableId(wrapper)).not.toBe(before)
                expect(
                    wrapper.get<HTMLTableElement>('table.p-datatable-table').element.style.width
                ).toBe('100%')
            }
        )

        it('leaves the columns not dragged alone over repeated resizes', async () => {
            await resize('eta', 50, 150)
            await resize('ratio', -20, 60)
            expect(widths()).toEqual([
                ['name', 300],
                ['hash', 100],
                ['eta', 150],
                ['ratio', 60]
            ])
        })
    })

    // PrimeVue 4.5.5 removes them as the event 'document', which leaves them on the document,
    // and with them the table they belong to. A real drag: the resizer's mousedown adds them.
    describe('the listeners a column resize adds', () => {
        const listeners = (spy: { mock: { calls: unknown[][] } }) =>
            spy.mock.calls
                .filter(([type]) => type === 'mousemove' || type === 'mouseup')
                .map(([type, listener]) => ({ type, listener }))

        function unmount(wrapper: Wrapper) {
            mounted.splice(mounted.indexOf(wrapper), 1)
            wrapper.unmount()
        }

        it.each([
            ['the drag ends', () => document.dispatchEvent(new MouseEvent('mouseup'))],
            ['the table unmounts during the drag', unmount]
        ])('are all removed when %s', async (_, end) => {
            const wrapper = await mountTable()
            const added = vi.spyOn(document, 'addEventListener')
            const removed = vi.spyOn(document, 'removeEventListener')

            await wrapper
                .get('thead th[data-column="eta"] [data-pc-section="columnresizer"]')
                .trigger('mousedown', { clientX: 300 })
            end(wrapper)
            await flushPromises()

            expect(listeners(added).map((l) => l.type)).toEqual(['mousemove', 'mouseup'])
            expect(listeners(removed)).toEqual(expect.arrayContaining(listeners(added)))
        })
    })

    describe('a new table for new widths', () => {
        const scroller = (wrapper: Wrapper) =>
            wrapper.get<HTMLElement>('.p-virtualscroller').element
        const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))
        const many = Array.from({ length: 60 }, (_, i) => ({ id: i + 1, name: `t${i + 1}` }))

        function resizeEta(wrapper: Wrapper) {
            const th = wrapper.get('thead th[data-column="eta"]').element
            Object.defineProperty(th, 'offsetWidth', { value: 150 })
            wrapper
                .findComponent(DataTable)
                .vm.$emit('column-resize-end', { element: th, delta: 50 })
        }

        // A drag back to where it started stores no new width.
        function resizeEtaInPlace(wrapper: Wrapper) {
            const th = wrapper.get('thead th[data-column="eta"]').element
            Object.defineProperty(th, 'offsetWidth', { value: 1000 })
            wrapper
                .findComponent(DataTable)
                .vm.$emit('column-resize-end', { element: th, delta: 0 })
        }

        function moveName(wrapper: Wrapper) {
            wrapper.findComponent(DataTable).vm.$emit('column-reorder', {
                originalEvent: new Event('drop'),
                dragIndex: 0,
                dropIndex: 2
            })
        }

        // The old one would keep the widths PrimeVue drew during the drag.
        it('mounts a new table drawn at the stored widths after a resize', async () => {
            const wrapper = await mountTable()
            const before = tableId(wrapper)
            resizeEta(wrapper)
            await flushPromises()
            expect(tableId(wrapper)).not.toBe(before)
            expect(
                wrapper.get<HTMLElement>('thead th[data-column="eta"]').element.style.width
            ).toBe('150px')
        })

        it.each([
            ['resize', resizeEta],
            ['resize that stores no new width', resizeEtaInPlace],
            ['reorder', moveName]
        ])('keeps the scroll position over a %s', async (_, change) => {
            const wrapper = await mountTable(many)
            const old = scroller(wrapper)
            old.scrollTop = 320
            old.scrollLeft = 150

            change(wrapper)
            await flushPromises()
            await nextFrame()

            const now = scroller(wrapper)
            expect(now).not.toBe(old)
            expect([now.scrollTop, now.scrollLeft]).toEqual([320, 150])
        })

        // The drag's mousedown focuses the header cell, which goes with the old table.
        it.each([
            ['resize', resizeEta],
            ['reorder', moveName]
        ])('keeps focus on the same column header over a %s', async (_, change) => {
            const wrapper = await mountTable()
            const header = () => wrapper.get<HTMLElement>('thead th[data-column="eta"]').element
            const old = header()
            old.focus()
            expect(document.activeElement).toBe(old)

            change(wrapper)
            await flushPromises()

            expect(header()).not.toBe(old)
            expect(document.activeElement).toBe(header())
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
            const wrapper = await mountTable()
            const columns = usePrefsStore().prefs.columns.filter((c) => c.enabled)
            const sum = columns.reduce((total, c) => total + c.width, 0)
            const table = wrapper.get<HTMLTableElement>('table.p-datatable-table').element
            expect(table.style.tableLayout).toBe('fixed')
            expect(table.style.width).toBe('100%')
            expect(table.style.minWidth).toBe(`${sum}px`)

            expect(headerWidths(wrapper)).toEqual(
                Object.fromEntries(
                    columns.map((c) => [c.id, c.id === filler ? '' : `${c.width}px`])
                )
            )
        }
    )

    describe('the stretched last column', () => {
        beforeEach(() => {
            const prefs = usePrefsStore()
            prefs.set('nameFills', false)
            prefs.set('columns', [
                { id: 'name', width: 300, enabled: true },
                { id: 'hash', width: 100, enabled: false },
                { id: 'eta', width: 100, enabled: true },
                { id: 'ratio', width: 80, enabled: true }
            ] as ColumnPref[])
        })

        it('follows a reorder', async () => {
            const wrapper = await mountTable()
            // Ratio dropped before ETA.
            wrapper.findComponent(DataTable).vm.$emit('column-reorder', {
                originalEvent: new Event('drop'),
                dragIndex: 2,
                dropIndex: 1
            })
            await flushPromises()
            expect(headerWidths(wrapper)).toEqual({ name: '300px', ratio: '80px', eta: '' })
        })

        it('moves to the column before a hidden last column', async () => {
            const wrapper = await mountTable()
            const prefs = usePrefsStore()
            prefs.set(
                'columns',
                prefs.prefs.columns.map((c) => (c.id === 'ratio' ? { ...c, enabled: false } : c))
            )
            await flushPromises()
            expect(headerWidths(wrapper)).toEqual({ name: '300px', eta: '' })
        })

        it('is Name when Name is the last column', async () => {
            usePrefsStore().set('columns', [
                { id: 'eta', width: 100, enabled: true },
                { id: 'ratio', width: 80, enabled: true },
                { id: 'name', width: 300, enabled: true }
            ] as ColumnPref[])
            const wrapper = await mountTable()
            expect(headerWidths(wrapper)).toEqual({ eta: '100px', ratio: '80px', name: '' })
        })
    })

    it('orders the rows by the sort prefs', async () => {
        const wrapper = await mountTable()
        // Default: Progress, descending.
        expect(rowNames(wrapper)).toEqual(['bravo', 'alpha', 'charlie'])

        const prefs = usePrefsStore()
        prefs.set('sortColumn', 'name')
        prefs.set('sortDirection', 'asc')
        await wrapper.vm.$nextTick()
        expect(rowNames(wrapper)).toEqual(['alpha', 'bravo', 'charlie'])

        prefs.set('sortDirection', 'desc')
        await wrapper.vm.$nextTick()
        expect(rowNames(wrapper)).toEqual(['charlie', 'bravo', 'alpha'])

        // An unknown ETA (-1) sorts last, as sortTorrents says, not first as a plain number would.
        prefs.set('sortColumn', 'eta')
        prefs.set('sortDirection', 'asc')
        await wrapper.vm.$nextTick()
        expect(rowNames(wrapper)).toEqual(['bravo', 'alpha', 'charlie'])
    })

    it('sorts by a clicked header, and flips the direction on a second click', async () => {
        const wrapper = await mountTable()
        const prefs = usePrefsStore()
        const nameHeader = () => wrapper.find('thead th[data-column="name"]')

        await nameHeader().find('.p-datatable-column-title').trigger('click')
        expect(prefs.prefs.sortColumn).toBe('name')
        expect(prefs.prefs.sortDirection).toBe('asc')
        expect(rowNames(wrapper)).toEqual(['alpha', 'bravo', 'charlie'])
        expect(nameHeader().attributes('aria-sort')).toBe('ascending')

        await nameHeader().find('.p-datatable-column-title').trigger('click')
        expect(prefs.prefs.sortDirection).toBe('desc')
        expect(rowNames(wrapper)).toEqual(['charlie', 'bravo', 'alpha'])
        expect(nameHeader().attributes('aria-sort')).toBe('descending')
    })

    it('shows the sort indicator on the prefs sort column', async () => {
        const wrapper = await mountTable()
        expect(wrapper.find('thead th[data-column="progress"]').attributes('aria-sort')).toBe(
            'descending'
        )
        expect(wrapper.find('thead th[data-column="name"]').attributes('aria-sort')).toBe('none')
    })

    describe('the sort icon', () => {
        // Each header that holds a sort icon, by column id, with the icon's direction.
        const sortIcons = (wrapper: Wrapper) =>
            Object.fromEntries(
                wrapper
                    .findAll('thead th[data-column]')
                    .filter((th) => th.find('.p-datatable-sort-icon').exists())
                    .map((th) => {
                        const icon = th.get('.p-datatable-sort-icon').classes()
                        const up = icon.includes('pi-sort-amount-up-alt')
                        const down = icon.includes('pi-sort-amount-down')
                        return [
                            th.attributes('data-column'),
                            up === down ? '?' : up ? 'asc' : 'desc'
                        ]
                    })
            )

        it('sits on the sort column alone, and points the sort direction', async () => {
            const wrapper = await mountTable()
            // Default: Progress, descending.
            expect(sortIcons(wrapper)).toEqual({ progress: 'desc' })

            usePrefsStore().set('sortDirection', 'asc')
            await wrapper.vm.$nextTick()
            expect(sortIcons(wrapper)).toEqual({ progress: 'asc' })
        })

        it('moves to a newly sorted column', async () => {
            const wrapper = await mountTable()
            await wrapper
                .get('thead th[data-column="name"] .p-datatable-column-title')
                .trigger('click')
            expect(sortIcons(wrapper)).toEqual({ name: 'asc' })
        })

        it('is hidden from assistive technology, which reads aria-sort instead', async () => {
            const wrapper = await mountTable()
            expect(
                wrapper.get('thead th[data-column="progress"] .p-datatable-sort-icon').attributes()
            ).toMatchObject({ 'aria-hidden': 'true' })
        })

        it('carries each of its classes once', async () => {
            const wrapper = await mountTable()
            const classes = wrapper
                .get('thead th[data-column="progress"] .p-datatable-sort-icon')
                .attributes('class')!
                .split(/\s+/)
            expect(classes.sort()).toEqual(['p-datatable-sort-icon', 'pi', 'pi-sort-amount-down'])
        })
    })

    describe("an icon column's header", () => {
        // Name, two icon columns (Private left-aligned, Queue Position right-aligned) and a text
        // column (Ratio).
        const iconAndTextColumns = () =>
            usePrefsStore().set('columns', [
                { id: 'name', width: 300, enabled: true },
                { id: 'private', width: 60, enabled: true },
                { id: 'queue', width: 60, enabled: true },
                { id: 'ratio', width: 80, enabled: true }
            ] as ColumnPref[])

        it('draws an icon, not a text label, in an icon column', async () => {
            iconAndTextColumns()
            const wrapper = await mountTable()
            const privateTh = wrapper.get('thead th[data-column="private"]')
            expect(privateTh.classes()).toContain('icon-header')
            expect(privateTh.get('i.header-icon').classes()).toEqual(
                expect.arrayContaining(['pi', 'pi-lock'])
            )
            expect(privateTh.get('i.header-icon').attributes('aria-hidden')).toBe('true')
            // The title stays, for the header's accessible name.
            expect(privateTh.get('.p-datatable-column-title').text()).toBe('Private')

            const ratioTh = wrapper.get('thead th[data-column="ratio"]')
            expect(ratioTh.classes()).not.toContain('icon-header')
            expect(ratioTh.find('.header-icon').exists()).toBe(false)
            expect(headerTitles(wrapper)).toEqual(['Name', 'Private', 'Queue Position', 'Ratio'])
        })

        it('draws an icon, not a text label, in a right-aligned icon column', async () => {
            usePrefsStore().set('columns', [
                { id: 'name', width: 300, enabled: true },
                { id: 'seeders', width: 60, enabled: true }
            ] as ColumnPref[])
            const wrapper = await mountTable()
            const seedersTh = wrapper.get('thead th[data-column="seeders"]')
            expect(seedersTh.classes()).toEqual(
                expect.arrayContaining(['icon-header', 'align-right'])
            )
            expect(seedersTh.get('i.header-icon').classes()).toEqual(
                expect.arrayContaining(['pi', 'pi-user-plus'])
            )
            expect(seedersTh.get('i.header-icon').attributes('aria-hidden')).toBe('true')
            expect(seedersTh.get('.p-datatable-column-title').text()).toBe('Total Seeders')
        })

        it('names the column in a tooltip on hover', async () => {
            iconAndTextColumns()
            const wrapper = await mountTable()
            await wrapper.get('thead th[data-column="private"] .header-icon').trigger('mouseenter')
            await vi.waitFor(() => expect(document.querySelector('.p-tooltip')).not.toBeNull())
            expect(document.querySelector('.p-tooltip')!.textContent).toBe('Private')
        })

        it('keeps aria-sort on a sorted icon column', async () => {
            iconAndTextColumns()
            usePrefsStore().set('sortColumn', 'queue')
            usePrefsStore().set('sortDirection', 'asc')
            const wrapper = await mountTable()
            const queueTh = wrapper.get('thead th[data-column="queue"]')
            expect(queueTh.find('.header-icon').exists()).toBe(true)
            expect(queueTh.attributes('aria-sort')).toBe('ascending')
            expect(queueTh.find('.p-datatable-sort-icon').exists()).toBe(true)
        })
    })

    describe('the headers, in the real styles', () => {
        let removeStyles: () => void
        beforeEach(() => {
            removeStyles = injectRealStyles()
        })
        afterEach(() => {
            removeStyles()
            document.documentElement.classList.remove('dark-mode')
        })

        // A header's colour and the weights of the header and its title.
        const lookOf = (wrapper: Wrapper, id: ColumnId) => {
            const th = wrapper.get(`thead th[data-column="${id}"]`)
            const style = getComputedStyle(th.element)
            return {
                color: parseColor(style.color),
                weight: style.fontWeight,
                titleWeight: getComputedStyle(th.get('.p-datatable-column-title').element)
                    .fontWeight
            }
        }

        // --app-text-primary for the sorted header, --app-dim-text for the rest.
        it.each([
            ['light', false],
            ['dark', true]
        ])(
            'draws the sorted header bold in the primary text, the rest plain and dim, in %s mode',
            async (_, dark) => {
                document.documentElement.classList.toggle('dark-mode', dark)
                const wrapper = await mountTable()
                const sorted = tokenColor('--app-text-primary')
                const unsorted = tokenColor('--app-dim-text')
                // The two tones differ, or the colours below could not tell the headers apart.
                expect(sorted).not.toEqual(unsorted)
                expect(lookOf(wrapper, 'progress')).toEqual({
                    color: sorted,
                    weight: '600',
                    titleWeight: '600'
                })
                expect(lookOf(wrapper, 'name')).toEqual({
                    color: unsorted,
                    weight: '400',
                    titleWeight: '400'
                })
            }
        )

        // What a header's content shows, in order. PrimeVue wraps the sort icon in a span on every
        // sortable header, an empty one where #sorticon draws nothing; shown, the content's gap
        // would set a right-aligned title short of its column's values.
        const shownIn = (wrapper: Wrapper, id: ColumnId) =>
            wrapper
                .findAll(`thead th[data-column="${id}"] .p-datatable-column-header-content > *`)
                .filter((el) => getComputedStyle(el.element).display !== 'none')
                .map((el) =>
                    el.classes('p-datatable-column-title')
                        ? 'title'
                        : el.find('.p-datatable-sort-icon').exists()
                          ? 'icon'
                          : 'empty'
                )

        it('shows only the title in an unsorted header, the title and its icon in the sorted one', async () => {
            const wrapper = await mountTable()
            expect(shownIn(wrapper, 'progress')).toEqual(['title', 'icon'])
            expect(shownIn(wrapper, 'size')).toEqual(['title'])
            expect(shownIn(wrapper, 'name')).toEqual(['title'])

            await wrapper
                .get('thead th[data-column="name"] .p-datatable-column-title')
                .trigger('click')
            expect(shownIn(wrapper, 'name')).toEqual(['title', 'icon'])
            expect(shownIn(wrapper, 'progress')).toEqual(['title'])
        })

        // Where the sorted header's icon wrapper sits: pushed to the cell's far end, and drawn
        // before or after the title.
        const sortPlaceOf = (wrapper: Wrapper, id: ColumnId) => {
            const style = getComputedStyle(
                wrapper.get(`thead th[data-column="${id}"] .header-sort`).element
            )
            return { marginInlineStart: style.marginInlineStart, order: style.order }
        }

        it('puts the arrow at the right end of a sorted left-aligned header', async () => {
            usePrefsStore().set('sortColumn', 'name')
            const wrapper = await mountTable()
            expect(sortPlaceOf(wrapper, 'name')).toMatchObject({ marginInlineStart: 'auto' })
            expect(sortPlaceOf(wrapper, 'name').order).not.toBe('-1')
        })

        it('puts the arrow before the title of a sorted right-aligned header', async () => {
            usePrefsStore().set('sortColumn', 'size')
            const wrapper = await mountTable()
            expect(sortPlaceOf(wrapper, 'size')).toMatchObject({ order: '-1' })
            expect(sortPlaceOf(wrapper, 'size').marginInlineStart).not.toBe('auto')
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
            const wrapper = await mountTable()
            expect(sortPlaceOf(wrapper, 'private')).toMatchObject({ marginInlineStart: 'auto' })
            expect(sortPlaceOf(wrapper, 'private').order).not.toBe('-1')
        })

        it('puts the arrow before the icon of a sorted right-aligned icon header', async () => {
            iconColumns()
            usePrefsStore().set('sortColumn', 'queue')
            const wrapper = await mountTable()
            expect(sortPlaceOf(wrapper, 'queue')).toMatchObject({ order: '-1' })
            expect(sortPlaceOf(wrapper, 'queue').marginInlineStart).not.toBe('auto')
            // The icon keeps its place in the flow, so the arrow's order draws it first.
            const icon = wrapper.get('thead th[data-column="queue"] .header-icon')
            expect(getComputedStyle(icon.element).order).toBe('0')
        })

        // How a header's title is drawn: an icon column's is visually hidden (LOOM-114).
        const titleOf = (wrapper: Wrapper, id: ColumnId) => {
            const style = getComputedStyle(
                wrapper.get(`thead th[data-column="${id}"] .p-datatable-column-title`).element
            )
            return {
                position: style.position,
                clipPath: style.clipPath,
                whiteSpace: style.whiteSpace
            }
        }

        it.each([
            ['', false],
            [', with wrapped headers', true]
        ])("hides an icon column's title visually but not a text column's%s", async (_, wrap) => {
            const prefs = usePrefsStore()
            prefs.set('wrapHeader', wrap)
            prefs.set('columns', [
                { id: 'name', width: 300, enabled: true },
                { id: 'private', width: 60, enabled: true },
                { id: 'ratio', width: 80, enabled: true }
            ] as ColumnPref[])
            const wrapper = await mountTable()
            expect(titleOf(wrapper, 'private')).toEqual({
                position: 'absolute',
                clipPath: 'inset(50%)',
                whiteSpace: 'nowrap'
            })
            expect(titleOf(wrapper, 'ratio').position).not.toBe('absolute')
            expect(titleOf(wrapper, 'ratio').clipPath).not.toBe('inset(50%)')
        })
    })

    it('selects rows by id and keeps them selected across a poll', async () => {
        const wrapper = await mountTable()
        const listView = useListViewStore()

        await rowOf(wrapper, 'alpha').trigger('click')
        expect([...listView.selection]).toEqual([1])
        await rowOf(wrapper, 'charlie').trigger('click', { ctrlKey: true })
        expect([...listView.selection].sort()).toEqual([1, 3])

        // A poll hands over new objects for the same torrents.
        await wrapper.setProps({ torrents: fresh() })
        expect(rowOf(wrapper, 'alpha').attributes('data-p-selected')).toBe('true')
        expect(rowOf(wrapper, 'charlie').attributes('data-p-selected')).toBe('true')
        expect(rowOf(wrapper, 'bravo').attributes('data-p-selected')).toBe('false')
    })

    it('drops the selection of torrents that have left the list', async () => {
        const wrapper = await mountTable()
        const listView = useListViewStore()
        listView.select([1, 2])
        await wrapper.setProps({ torrents: fresh().filter((t) => t.id !== 2) })
        expect([...listView.selection]).toEqual([1])
    })

    it('selects every row with Ctrl+A, drawn or not', async () => {
        // More rows than the virtual scroller draws into its 600 px.
        const many = Array.from({ length: 60 }, (_, i) => ({ id: i + 1, name: `t${i + 1}` }))
        const wrapper = await mountTable(many)
        expect(wrapper.findAll('tbody tr[data-p-index]').length).toBeLessThan(60)

        const listView = useListViewStore()
        await wrapper
            .find('tbody tr[data-p-index]')
            .trigger('keydown', { code: 'KeyA', key: 'a', ctrlKey: true })
        expect(listView.selection.size).toBe(60)
    })

    it('emits open on double click', async () => {
        const wrapper = await mountTable()
        await rowOf(wrapper, 'bravo').trigger('dblclick')
        expect(wrapper.emitted('open')).toEqual([[2, 'pointer']])
    })

    it('emits open on Enter in a focused row', async () => {
        const wrapper = await mountTable()
        await rowOf(wrapper, 'charlie').trigger('keydown', { code: 'Enter', key: 'Enter' })
        expect(wrapper.emitted('open')).toEqual([[3, 'keyboard']])
    })

    it('does not open on a plain click', async () => {
        const wrapper = await mountTable()
        await rowOf(wrapper, 'charlie').trigger('click')
        expect(wrapper.emitted('open')).toBeUndefined()
    })

    it('selects the row on right click before emitting context', async () => {
        const listView = useListViewStore()
        listView.select([2])
        let selectionAtEmit: number[] = []
        const wrapper = await mountTable(fresh(), {
            onContext: () => (selectionAtEmit = [...listView.selection])
        })

        await rowOf(wrapper, 'alpha').trigger('contextmenu')

        expect(selectionAtEmit).toEqual([1])
        expect([...listView.selection]).toEqual([1])
        const emitted = wrapper.emitted('context')!
        expect(emitted).toHaveLength(1)
        expect((emitted[0][0] as Event).type).toBe('contextmenu')
    })

    it('keeps a multiple selection when right-clicking one of its rows', async () => {
        const wrapper = await mountTable()
        const listView = useListViewStore()
        listView.select([1, 3])
        await rowOf(wrapper, 'charlie').trigger('contextmenu')
        expect([...listView.selection]).toEqual([1, 3])
        expect(wrapper.emitted('context')).toHaveLength(1)
    })

    it('swaps the speed colors when the prefs say so', async () => {
        const wrapper = await mountTable()
        const row = () => rowOf(wrapper, 'alpha')
        const cell = (id: string) =>
            row().findAll('td')[enabledIds(usePrefsStore().prefs.columns).indexOf(id as ColumnId)]

        expect(cell('download-speed').find('.speed-down').exists()).toBe(true)
        expect(cell('upload-speed').find('.speed-up').exists()).toBe(true)

        usePrefsStore().set('switchSpeedColors', true)
        await wrapper.vm.$nextTick()
        expect(cell('download-speed').find('.speed-up').exists()).toBe(true)
        expect(cell('upload-speed').find('.speed-down').exists()).toBe(true)
    })

    it('marks a stopped torrent row as stopped, and an active one not', async () => {
        const wrapper = await mountTable()
        expect(rowOf(wrapper, 'charlie').classes()).toContain('row-stopped')
        expect(rowOf(wrapper, 'alpha').classes()).not.toContain('row-stopped')
        expect(rowOf(wrapper, 'bravo').classes()).not.toContain('row-stopped')
    })

    describe('a stopped row, in the real styles', () => {
        let removeStyles: () => void
        beforeEach(() => {
            removeStyles = injectRealStyles()
        })
        afterEach(() => removeStyles())

        const colorOf = (wrapper: Wrapper, name: string, selector: string) =>
            getComputedStyle(rowOf(wrapper, name).get(selector).element).color

        // The colours of the pieces of charlie's (stopped) row, in the order given.
        const colorsOf = (wrapper: Wrapper, selector: string) =>
            rowOf(wrapper, 'charlie')
                .findAll(selector)
                .map((el) => getComputedStyle(el.element).color)

        // A desktop row's progress is the bar alone (compact), its status in the tooltip.
        const mountDesktop = () => {
            usePrefsStore().set('columns', [
                { id: 'name', width: 300, enabled: true },
                { id: 'private', width: 60, enabled: true }
            ] as ColumnPref[])
            return mountTable(fresh().map((t) => ({ ...t, is_private: true })))
        }

        // A phone's card: its status label under the bar, and the download and upload arrows (a
        // stopped torrent shows no ETA).
        const mountPhone = () => {
            viewport.mobile = true
            return mountTable()
        }
        const PHONE_PIECES = '.torrent-progress-status, .stacked-figure .pi'

        // Every row carries a label chip.
        const mountLabels = () => {
            usePrefsStore().set('columns', [
                { id: 'name', width: 300, enabled: true },
                { id: 'labels', width: 120, enabled: true }
            ] as ColumnPref[])
            return mountTable(fresh().map((t) => ({ ...t, labels: ['linux'] })))
        }

        const opacityOf = (wrapper: Wrapper, name: string, selector: string) =>
            getComputedStyle(rowOf(wrapper, name).get(selector).element).opacity

        // The pale stopped colour of the Nordic palette (#c0cdd7 light, #4f6372 dark), pinned so
        // a revert to the dim text tokens (#516d80 light, #7590a3 dark) fails.
        it('greys its name out in the pale stopped colour', async () => {
            const wrapper = await mountTable()
            expect(colorOf(wrapper, 'charlie', '.cell-name')).toBe('rgb(192, 205, 215)')
        })

        it('greys its name out in the pale stopped colour of dark mode', async () => {
            document.documentElement.classList.add('dark-mode')
            try {
                const wrapper = await mountTable()
                expect(colorOf(wrapper, 'charlie', '.cell-name')).toBe('rgb(79, 99, 114)')
            } finally {
                document.documentElement.classList.remove('dark-mode')
            }
        })

        // At least as greyed out against an active row's figures as LOOM-96 left it (LOOM-112's
        // D2): 3.60:1 light, 2.09:1 dark then; 3.70:1 and 3.29:1 now.
        it.each([
            ['light', false, 3.6],
            ['dark', true, 2.09]
        ])(
            'stands apart from an active row as far as before in %s mode',
            async (_, dark, floor) => {
                document.documentElement.classList.toggle('dark-mode', dark)
                try {
                    const wrapper = await mountTable()
                    const stopped = parseColor(colorOf(wrapper, 'charlie', '.cell-name'))
                    const figures = parseColor(
                        getComputedStyle(rowOf(wrapper, 'alpha').element).color
                    )
                    expect(contrast(stopped, figures)).toBeGreaterThanOrEqual(floor)
                } finally {
                    document.documentElement.classList.remove('dark-mode')
                }
            }
        )

        it('fades its label chips, and an active row keeps them whole', async () => {
            const wrapper = await mountLabels()
            expect(opacityOf(wrapper, 'charlie', '.cell-chip')).toBe('0.6')
            expect(opacityOf(wrapper, 'alpha', '.cell-chip')).toBe('1')
        })

        it('greys its private icon out as pale as its name', async () => {
            const wrapper = await mountDesktop()
            const pale = colorOf(wrapper, 'charlie', '.cell-name')
            expect(pale).not.toBe(colorOf(wrapper, 'alpha', '.cell-name'))
            expect(colorOf(wrapper, 'charlie', '.cell-private .pi')).toBe(pale)
        })

        it('keeps its private icon on-selected once selected', async () => {
            const wrapper = await mountDesktop()
            useListViewStore().select([3])
            await flushPromises()
            const onSelected = colorOf(wrapper, 'charlie', '.cell-name')
            expect(colorOf(wrapper, 'charlie', '.cell-private .pi')).toBe(onSelected)
        })

        it('greys its status label and figure icons out as pale as its name on a phone', async () => {
            const wrapper = await mountPhone()
            const pale = colorOf(wrapper, 'charlie', '.cell-name')
            expect(pale).not.toBe(colorOf(wrapper, 'alpha', '.cell-name'))
            expect(colorsOf(wrapper, PHONE_PIECES)).toEqual([pale, pale, pale])
        })

        it('keeps its status label and figure icons on-selected once selected on a phone', async () => {
            const wrapper = await mountPhone()
            useListViewStore().select([3])
            await flushPromises()
            const onSelected = colorOf(wrapper, 'charlie', '.cell-name')
            expect(colorsOf(wrapper, PHONE_PIECES)).toEqual([onSelected, onSelected, onSelected])
        })
    })

    describe('a selected row, in the real styles', () => {
        let removeStyles: () => void
        beforeEach(() => {
            removeStyles = injectRealStyles()
        })
        afterEach(() => removeStyles())

        const trackOf = (wrapper: Wrapper, name: string) =>
            getComputedStyle(rowOf(wrapper, name).get('.torrent-progress-track').element)

        // The primary as a solid fill, its name in the on-selected ink: white on Fjord Slate
        // (6.01:1) light, Nordic Moon on Harbor Mist (6.52:1) dark.
        it.each([
            ['light', false, 'rgb(255, 255, 255)', 'rgb(70, 103, 125)'],
            ['dark', true, 'rgb(11, 30, 42)', 'rgb(126, 165, 193)']
        ])('paints its name on the primary fill in %s mode', async (_, dark, name, fill) => {
            document.documentElement.classList.toggle('dark-mode', dark)
            try {
                const wrapper = await mountTable()
                useListViewStore().select([3])
                await flushPromises()
                const row = rowOf(wrapper, 'charlie')
                expect(getComputedStyle(row.get('.cell-name').element).color).toBe(name)
                expect(getComputedStyle(row.element).backgroundColor).toBe(fill)
            } finally {
                document.documentElement.classList.remove('dark-mode')
            }
        })

        // The parts of a bar's look that a frame changes: the track's box, and the fill's rounded
        // end.
        const frameOf = (wrapper: Wrapper, name: string) => {
            const track = trackOf(wrapper, name)
            const fill = getComputedStyle(
                rowOf(wrapper, name).get('.torrent-progress-fill').element
            )
            return {
                border: [track.borderTopStyle, track.borderTopWidth],
                margin: track.marginTop,
                boxSizing: track.boxSizing,
                radius: track.borderTopLeftRadius,
                fillRadius: fill.borderTopRightRadius
            }
        }

        // The user's call (LOOM-100): no frame around a selected row's bar, as in 7fbe82d, though
        // a full bar then all but vanishes on the primary. Only the track's colour changes, and the
        // track stays drawn to the right of the fill alone (ProgressBar's gradient), not solid.
        it.each([
            ['a desktop', false],
            ['a phone', true]
        ])('draws its bar unframed, as an unselected row does, on %s', async (_, mobile) => {
            viewport.mobile = mobile
            const wrapper = await mountTable()
            useListViewStore().select([3])
            await flushPromises()
            expect(rowOf(wrapper, 'charlie').classes()).toContain('p-datatable-row-selected')
            expect(frameOf(wrapper, 'charlie')).toEqual(frameOf(wrapper, 'alpha'))
            expect(trackOf(wrapper, 'charlie').backgroundImage).toMatch(
                /^linear-gradient\(to right/
            )
        })
    })

    // A fast scroll outruns the rows' render (LOOM-115): until they arrive, the table shows empty
    // rows, its own background, not a blank area. The table is as tall as the header plus every
    // row (PrimeVue's virtual scroller sets it), so the pattern, anchored to the table's bottom
    // and repeated every row height, lands on the rows' dividers and ends at the last row.
    describe('the empty rows behind the rows, in the real styles', () => {
        let removeStyles: () => void
        beforeEach(() => {
            removeStyles = injectRealStyles()
        })
        afterEach(() => removeStyles())

        it.each([
            ['a desktop', false],
            ['a phone', true]
        ])('draws a row divider on the row surface every row height on %s', async (_, mobile) => {
            viewport.mobile = mobile
            const wrapper = await mountTable()
            const itemSize = wrapper
                .findComponent(DataTable)
                .props('virtualScrollerOptions')?.itemSize
            expect(itemSize).toBe(mobile ? 64 : 32)
            const row = rowOf(wrapper, 'alpha')
            const surface = getComputedStyle(row.element).backgroundColor
            const divider = getComputedStyle(row.get('td').element).borderBottomColor
            const table = getComputedStyle(wrapper.get('table').element)
            expect(table.backgroundImage).toBe(
                `linear-gradient(to top, ${divider} 1px, ${surface} 1px)`
            )
            expect(table.backgroundSize).toBe(`100% ${itemSize}px`)
            expect(table.backgroundPosition).toBe('0% 100%')
            expect(table.backgroundRepeat).toBe('repeat-y')
        })

        // With no torrents, PrimeVue still draws its empty-message row (one cell across the
        // table). It drops a row's height, divider and padding, so the table shows a plain
        // surface, not one blank row with a divider under it. It keeps the row surface, so a
        // message put in it later sits on that surface, not on the empty-row lines.
        it.each([
            ['a desktop', false],
            ['a phone', true]
        ])('draws no row for an empty list on %s', async (_, mobile) => {
            viewport.mobile = mobile
            const full = await mountTable()
            const surface = getComputedStyle(rowOf(full, 'alpha').element).backgroundColor
            expect(surface).not.toBe('rgba(0, 0, 0, 0)')
            const wrapper = await mountTable([])
            const row = wrapper.get('tbody tr.p-datatable-empty-message')
            const tr = getComputedStyle(row.element)
            const td = getComputedStyle(row.get('td').element)
            expect(tr.height).toBe('auto')
            expect(tr.borderBottomWidth).toBe('0px')
            expect(tr.backgroundColor).toBe(surface)
            expect(td.borderBottomWidth).toBe('0px')
            expect(td.paddingTop).toBe('0px')
            expect(td.paddingLeft).toBe('0px')
        })

        // The empty-message row keeps the row surface under the pointer too, where a data row
        // lights up. jsdom never matches :hover, so the test adds the table's sheet once more with
        // :hover read as the class `hovered` (the two weigh the same, and the copy repeats the
        // real rules in their order), and hovers a row by giving it that class.
        it.each([
            ['a desktop', false],
            ['a phone', true]
        ])(
            'keeps the empty-message row on the row surface under the pointer on %s',
            async (_, mobile) => {
                viewport.mobile = mobile
                const removeHover = injectStyles(
                    compileSheet('assets/_torrent-table.scss').replaceAll(':hover', '.hovered')
                )
                try {
                    const data = rowOf(await mountTable(), 'alpha').element
                    const surface = getComputedStyle(data).backgroundColor
                    expect(surface).not.toBe('rgba(0, 0, 0, 0)')
                    data.classList.add('hovered')
                    expect(getComputedStyle(data).backgroundColor).not.toBe(surface)
                    const wrapper = await mountTable([])
                    const row = wrapper.get('tbody tr.p-datatable-empty-message').element
                    row.classList.add('hovered')
                    expect(getComputedStyle(row).backgroundColor).toBe(surface)
                } finally {
                    removeHover()
                }
            }
        )

        // On a desktop the table is selectable, so PrimeVue marks it p-datatable-hoverable, and
        // the theme's own row hover reaches every body row, the empty-message row too. The spec
        // mounts PrimeVue with no theme, so the test adds a copy of that rule (@primeuix/styles,
        // datatable), :hover read as `hovered` as above, in a colour of its own. It comes after
        // the app's sheet, as PrimeVue may inject its theme after the app's CSS.
        it('keeps the empty-message row on the row surface against the theme row hover', async () => {
            const removeHover = injectStyles(
                compileSheet('assets/_torrent-table.scss').replaceAll(':hover', '.hovered'),
                `.p-datatable-hoverable .p-datatable-tbody > tr:not(.p-datatable-row-selected).hovered {
                    background: rgb(1, 2, 3);
                }`
            )
            try {
                const surface = getComputedStyle(
                    rowOf(await mountTable(), 'alpha').element
                ).backgroundColor
                const wrapper = await mountTable([])
                expect(wrapper.get('.p-datatable').classes()).toContain('p-datatable-hoverable')
                const row = wrapper.get('tbody tr.p-datatable-empty-message').element
                row.classList.add('hovered')
                expect(getComputedStyle(row).backgroundColor).toBe(surface)
            } finally {
                removeHover()
            }
        })
    })

    it('wraps the header text when the prefs say so', async () => {
        const wrapper = await mountTable()
        expect(wrapper.find('.torrent-table').classes()).not.toContain('wrap-header')
        usePrefsStore().set('wrapHeader', true)
        await wrapper.vm.$nextTick()
        expect(wrapper.find('.torrent-table').classes()).toContain('wrap-header')
    })

    it('uses virtual scrolling with 32 px rows on a desktop', async () => {
        const table = (await mountTable()).findComponent(DataTable)
        expect(table.props('virtualScrollerOptions')).toEqual({ itemSize: 32 })
        expect(table.props('dataKey')).toBe('id')
        expect(table.props('scrollHeight')).toBe('flex')
    })

    describe('on a phone', () => {
        beforeEach(() => {
            viewport.mobile = true
        })

        it('renders one stacked column on mobile', async () => {
            const wrapper = await mountTable()
            expect(wrapper.findAllComponents(Column)).toHaveLength(1)
            expect(wrapper.findAllComponents(TorrentStackedCell)).toHaveLength(3)
            expect(wrapper.findComponent(DataTable).props('virtualScrollerOptions')).toEqual({
                itemSize: 64
            })
        })

        it('fits the table to its box', async () => {
            const wrapper = await mountTable()
            const table = wrapper.get<HTMLTableElement>('table.p-datatable-table').element
            expect(table.style.width).toBe('100%')
            expect(table.style.minWidth).toBe('')
        })

        it('opens a torrent on tap', async () => {
            const wrapper = await mountTable()
            await rowOf(wrapper, 'alpha').trigger('click')
            expect(wrapper.emitted('open')).toEqual([[1, 'pointer']])
        })

        it('selects the row and emits context on a long press', async () => {
            vi.useFakeTimers()
            const wrapper = await mountTable()
            const listView = useListViewStore()
            listView.select([2])
            const name = rowOf(wrapper, 'charlie').find('.stacked-name')

            await name.trigger('touchstart', { touches: [{ clientX: 5, clientY: 5 }] })
            vi.advanceTimersByTime(500)

            expect([...listView.selection]).toEqual([3])
            const emitted = wrapper.emitted('context')!
            expect(emitted).toHaveLength(1)
            expect((emitted[0][0] as Event).type).toBe('touchstart')

            // The click that ends the press does not open the torrent.
            await name.trigger('touchend')
            await name.trigger('click')
            expect(wrapper.emitted('open')).toBeUndefined()
        })

        it('keeps to the pressed torrent when a poll reorders the rows', async () => {
            vi.useFakeTimers()
            const wrapper = await mountTable()
            const listView = useListViewStore()

            await rowOf(wrapper, 'charlie')
                .find('.stacked-name')
                .trigger('touchstart', { touches: [{ clientX: 5, clientY: 5 }] })
            // charlie finishes and moves to the top.
            const polled = fresh().map((t) => (t.id === 3 ? { ...t, percent_done: 1 } : t))
            polled[1].percent_done = 0
            await wrapper.setProps({ torrents: polled })
            vi.advanceTimersByTime(500)

            expect([...listView.selection]).toEqual([3])
            expect(wrapper.emitted('context')).toHaveLength(1)
        })

        it('does nothing when the pressed torrent leaves the list during the press', async () => {
            vi.useFakeTimers()
            const wrapper = await mountTable()
            const listView = useListViewStore()
            listView.select([2])

            // alpha is the middle row: its stale index would now point at charlie.
            await rowOf(wrapper, 'alpha')
                .find('.stacked-name')
                .trigger('touchstart', { touches: [{ clientX: 5, clientY: 5 }] })
            await wrapper.setProps({ torrents: fresh().filter((t) => t.id !== 1) })
            vi.advanceTimersByTime(500)

            expect([...listView.selection]).toEqual([2])
            expect(wrapper.emitted('context')).toBeUndefined()
        })
    })
})
