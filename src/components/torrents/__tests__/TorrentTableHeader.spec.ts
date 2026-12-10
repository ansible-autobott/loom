import { describe, it, expect, vi, beforeEach } from 'vitest'
import { computed, defineComponent, nextTick, unref, type Ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import type { DraggableEvent, UseDraggableOptions } from 'vue-draggable-plus'
import { COLUMNS, type ColumnId } from '@/lib/columns'
import type { ColumnPref } from '@/lib/config'
import { usePrefsStore } from '@/stores/prefs'
import TorrentTableHeader from '../TorrentTableHeader.vue'

// jsdom cannot drag, so SortableJS is left out, as in ColumnsEditor.spec: the mock keeps what the
// header hands it, and drag() below does to the DOM what SortableJS does on a drop before calling
// the header back.
const sortable = vi.hoisted(() => ({
    target: undefined as unknown,
    options: undefined as UseDraggableOptions<unknown> | undefined
}))
vi.mock('vue-draggable-plus', () => ({
    useDraggable: (target: unknown, options: UseDraggableOptions<unknown>) => {
        sortable.target = target
        sortable.options = options
        return {}
    }
}))

const DEFS = new Map(COLUMNS.map((c) => [c.id, c]))
const columnsOf = (...ids: ColumnId[]) => ids.map((id) => DEFS.get(id)!)

// Name, two icon columns (Private left-aligned, Total Seeders right-aligned) and two text columns
// (Progress, Ratio).
const COLS = columnsOf('name', 'progress', 'private', 'seeders', 'ratio')

// The table around the header: a <thead> mounted on its own lands in no table. Attached, so the
// tooltip has a document to show in.
function mountHeader(columns = COLS) {
    const wrapper = mount(
        {
            components: { TorrentTableHeader },
            props: ['columns', 'resizing'],
            template:
                '<table><TorrentTableHeader :columns="columns" :resizing="resizing" /></table>'
        },
        {
            props: { columns, resizing: null },
            attachTo: document.body,
            global: { plugins: [PrimeVue] }
        }
    )
    return wrapper
}

// The header of the enabled prefs columns, as the grid draws it.
function mountFromPrefs() {
    const prefs = usePrefsStore()
    const Host = defineComponent({
        components: { TorrentTableHeader },
        setup: () => ({
            columns: computed(() =>
                prefs.prefs.columns.filter((c) => c.enabled).map((c) => DEFS.get(c.id)!)
            )
        }),
        template: '<table><TorrentTableHeader :columns="columns" /></table>'
    })
    return mount(Host, { attachTo: document.body, global: { plugins: [PrimeVue] } })
}

const th = (wrapper: VueWrapper, id: ColumnId) => wrapper.get(`thead th[data-column="${id}"]`)

// Each header that holds a sort icon, by column id, with the icon's direction.
const sortIcons = (wrapper: VueWrapper) =>
    Object.fromEntries(
        wrapper
            .findAll('thead th[data-column]')
            .filter((cell) => cell.find('.tt-sort-icon').exists())
            .map((cell) => {
                const icon = cell.get('.tt-sort-icon').classes()
                const up = icon.includes('pi-sort-amount-up-alt')
                const down = icon.includes('pi-sort-amount-down')
                return [cell.attributes('data-column'), up === down ? '?' : up ? 'asc' : 'desc']
            })
    )

describe('TorrentTableHeader', () => {
    beforeEach(() => {
        localStorage.clear()
        setActivePinia(createPinia())
    })

    it("draws one column header per column, in order, as the grid's first row", () => {
        const wrapper = mountHeader()
        const row = wrapper.get('thead tr')
        expect(row.attributes()).toMatchObject({ role: 'row', 'aria-rowindex': '1' })
        const cells = wrapper.findAll('thead th')
        expect(cells.map((c) => c.attributes('data-column'))).toEqual([
            'name',
            'progress',
            'private',
            'seeders',
            'ratio'
        ])
        expect(cells.map((c) => c.get('.tt-title').text())).toEqual([
            'Name',
            'Progress',
            'Private',
            'Total Seeders',
            'Ratio'
        ])
        for (const cell of cells) {
            // A tab stop each, so sorting needs no mouse.
            expect(cell.attributes()).toMatchObject({ role: 'columnheader', tabindex: '0' })
        }
    })

    it("aligns a right-aligned column's header with its values", () => {
        const wrapper = mountHeader()
        expect(th(wrapper, 'ratio').classes()).toContain('align-right')
        expect(th(wrapper, 'name').classes()).not.toContain('align-right')
    })

    it('marks the prefs sort column, sorted and aloud, and no other', () => {
        // Default: Progress, descending.
        const wrapper = mountHeader()
        expect(th(wrapper, 'progress').classes()).toContain('is-sorted')
        expect(th(wrapper, 'progress').attributes('aria-sort')).toBe('descending')
        expect(th(wrapper, 'name').classes()).not.toContain('is-sorted')
        expect(th(wrapper, 'name').attributes('aria-sort')).toBe('none')
    })

    it('sorts by a clicked header, and flips the direction on each click after', async () => {
        const wrapper = mountHeader()
        const prefs = usePrefsStore()

        await th(wrapper, 'name').trigger('click')
        expect(prefs.prefs.sortColumn).toBe('name')
        expect(prefs.prefs.sortDirection).toBe('asc')
        expect(th(wrapper, 'name').attributes('aria-sort')).toBe('ascending')
        expect(th(wrapper, 'progress').attributes('aria-sort')).toBe('none')

        await th(wrapper, 'name').trigger('click')
        expect(prefs.prefs.sortColumn).toBe('name')
        expect(prefs.prefs.sortDirection).toBe('desc')
        expect(th(wrapper, 'name').attributes('aria-sort')).toBe('descending')

        await th(wrapper, 'name').trigger('click')
        expect(prefs.prefs.sortDirection).toBe('asc')
    })

    it('starts a newly sorted column ascending, whatever the direction before', async () => {
        // Default: Progress, descending.
        const wrapper = mountHeader()
        await th(wrapper, 'ratio').trigger('click')
        expect(usePrefsStore().prefs.sortColumn).toBe('ratio')
        expect(usePrefsStore().prefs.sortDirection).toBe('asc')
    })

    it.each(['Enter', ' '])(
        'sorts on %j, and keeps the key from scrolling the page',
        async (key) => {
            const wrapper = mountHeader()
            const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
            th(wrapper, 'name').element.dispatchEvent(event)
            await wrapper.vm.$nextTick()
            expect(event.defaultPrevented).toBe(true)
            expect(usePrefsStore().prefs.sortColumn).toBe('name')
            expect(usePrefsStore().prefs.sortDirection).toBe('asc')

            th(wrapper, 'name').element.dispatchEvent(
                new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
            )
            expect(usePrefsStore().prefs.sortDirection).toBe('desc')
        }
    )

    it('leaves other keys alone', async () => {
        const wrapper = mountHeader()
        const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true })
        th(wrapper, 'name').element.dispatchEvent(event)
        expect(event.defaultPrevented).toBe(false)
        expect(usePrefsStore().prefs.sortColumn).toBe('progress')
    })

    describe('the sort icon', () => {
        it('sits on the sort column alone, and points the sort direction', async () => {
            const wrapper = mountHeader()
            expect(sortIcons(wrapper)).toEqual({ progress: 'desc' })

            usePrefsStore().set('sortDirection', 'asc')
            await wrapper.vm.$nextTick()
            expect(sortIcons(wrapper)).toEqual({ progress: 'asc' })
        })

        it('moves to a newly sorted column', async () => {
            const wrapper = mountHeader()
            await th(wrapper, 'name').trigger('click')
            expect(sortIcons(wrapper)).toEqual({ name: 'asc' })
        })

        it('is hidden from assistive technology, which reads aria-sort instead', () => {
            const wrapper = mountHeader()
            expect(th(wrapper, 'progress').get('.tt-sort-icon').attributes('aria-hidden')).toBe(
                'true'
            )
        })

        it('carries each of its classes once', () => {
            const wrapper = mountHeader()
            const classes = th(wrapper, 'progress')
                .get('.tt-sort-icon')
                .attributes('class')!
                .split(/\s+/)
            expect(classes.sort()).toEqual(['pi', 'pi-sort-amount-down', 'tt-sort-icon'])
        })
    })

    describe("an icon column's header", () => {
        it('draws an icon, and keeps its title for screen readers', () => {
            const wrapper = mountHeader()
            const privateTh = th(wrapper, 'private')
            expect(privateTh.classes()).toContain('is-icon')
            const icon = privateTh.get('i.tt-header-icon')
            expect(icon.classes()).toEqual(expect.arrayContaining(['pi', 'pi-lock']))
            expect(icon.attributes('aria-hidden')).toBe('true')
            // The title stays, for the header's accessible name.
            expect(privateTh.get('.tt-title').text()).toBe('Private')

            const ratioTh = th(wrapper, 'ratio')
            expect(ratioTh.classes()).not.toContain('is-icon')
            expect(ratioTh.find('.tt-header-icon').exists()).toBe(false)
        })

        it('draws an icon in a right-aligned icon column', () => {
            const wrapper = mountHeader()
            const seedersTh = th(wrapper, 'seeders')
            expect(seedersTh.classes()).toEqual(expect.arrayContaining(['is-icon', 'align-right']))
            expect(seedersTh.get('i.tt-header-icon').classes()).toEqual(
                expect.arrayContaining(['pi', 'pi-user-plus'])
            )
            expect(seedersTh.get('.tt-title').text()).toBe('Total Seeders')
        })

        it('names the column in a tooltip on hover', async () => {
            const wrapper = mountHeader()
            await th(wrapper, 'private').get('.tt-header-icon').trigger('mouseenter')
            await vi.waitFor(() => expect(document.querySelector('.p-tooltip')).not.toBeNull())
            expect(document.querySelector('.p-tooltip')!.textContent).toBe('Private')
            wrapper.unmount()
        })

        it('keeps aria-sort and the sort icon on a sorted icon column', () => {
            usePrefsStore().set('sortColumn', 'seeders')
            usePrefsStore().set('sortDirection', 'asc')
            const wrapper = mountHeader()
            const seedersTh = th(wrapper, 'seeders')
            expect(seedersTh.find('.tt-header-icon').exists()).toBe(true)
            expect(seedersTh.attributes('aria-sort')).toBe('ascending')
            expect(sortIcons(wrapper)).toEqual({ seeders: 'asc' })
        })
    })

    // LOOM-143: the handles a column's edge is dragged by.
    describe('the resize handles', () => {
        const handle = (wrapper: VueWrapper, id: ColumnId) => th(wrapper, id).find('.tt-resizer')

        // The last column is resized too: with Name filling it is drawn at its stored width. Its
        // handle is marked, so its line can stay hidden at rest.
        it('sit in every header, hidden from assistive technology, the last one marked', () => {
            const wrapper = mountHeader()
            const withHandle = wrapper
                .findAll('thead th')
                .filter((cell) => cell.find('.tt-resizer').exists())
                .map((cell) => cell.attributes('data-column'))
            expect(withHandle).toEqual(['name', 'progress', 'private', 'seeders', 'ratio'])
            for (const id of withHandle) {
                const h = handle(wrapper, id as ColumnId)
                expect(h.attributes('aria-hidden')).toBe('true')
                expect(h.find('.tt-resizer-line').exists()).toBe(true)
            }
            const lastOnes = wrapper
                .findAll('.tt-resizer.is-last')
                .map((h) => h.element.closest('th')!.dataset.column)
            expect(lastOnes).toEqual(['ratio'])
        })

        it('mark the handle of a new last column after the columns change', async () => {
            const wrapper = mountHeader()
            await wrapper.setProps({ columns: columnsOf('ratio', 'name') })
            const lastOnes = wrapper
                .findAll('.tt-resizer.is-last')
                .map((h) => h.element.closest('th')!.dataset.column)
            expect(lastOnes).toEqual(['name'])
        })

        it('hand a press on one to the grid, with its column', () => {
            const wrapper = mountHeader()
            const event = new PointerEvent('pointerdown', { bubbles: true, button: 0 })
            handle(wrapper, 'progress').element.dispatchEvent(event)
            const header = wrapper.getComponent(TorrentTableHeader)
            expect(header.emitted('resizeStart')).toEqual([['progress', event]])
        })

        it('sort nothing on a click, which ends a drag', async () => {
            const wrapper = mountHeader()
            await handle(wrapper, 'name').trigger('click')
            expect(usePrefsStore().prefs.sortColumn).toBe('progress')
            expect(usePrefsStore().prefs.sortDirection).toBe('desc')
        })

        it('mark the one being dragged', async () => {
            const wrapper = mountHeader()
            const marked = () =>
                wrapper
                    .findAll('.tt-resizer.is-resizing')
                    .map((h) => h.element.closest('th')!.dataset.column)
            expect(marked()).toEqual([])
            await wrapper.setProps({ resizing: 'private' })
            expect(marked()).toEqual(['private'])
        })
    })

    // A header dragged to a new place: SortableJS drags the cells of the header row.
    describe('a column reorder', () => {
        const STORED: ColumnPref[] = [
            { id: 'name', width: 300, enabled: true },
            { id: 'hash', width: 100, enabled: false },
            { id: 'eta', width: 100, enabled: true },
            { id: 'ratio', width: 80, enabled: true }
        ]
        beforeEach(() => usePrefsStore().set('columns', STORED))

        const ids = () => usePrefsStore().prefs.columns.map((c) => c.id)
        // The column ids in the order the headers are drawn.
        const drawn = (wrapper: VueWrapper) =>
            wrapper.findAll('thead th').map((cell) => cell.attributes('data-column'))

        // A pointer drag of the header at from to index to, as SortableJS performs it: it picks the
        // cell, moves the cell's node itself, then reports the indexes.
        async function drag(wrapper: VueWrapper, from: number, to: number) {
            const row = wrapper.get<HTMLElement>('thead tr').element
            const cells = () => Array.from(row.querySelectorAll('th'))
            const item = cells()[from]
            const event = (e: Partial<Omit<DraggableEvent, 'item'>> & { item: HTMLElement }) =>
                e as DraggableEvent
            sortable.options!.onChoose!(event({ item, from: row, oldIndex: from }))
            sortable.options!.onStart!(event({ item, from: row, oldIndex: from }))
            row.insertBefore(item, cells().filter((c) => c !== item)[to] ?? null)
            sortable.options!.onUpdate!(
                event({ item, from: row, to: row, oldIndex: from, newIndex: to })
            )
            sortable.options!.onEnd!(
                event({ item, from: row, to: row, oldIndex: from, newIndex: to })
            )
            await nextTick()
        }

        it('lets the headers be dragged, but not by a resize handle', () => {
            const wrapper = mountFromPrefs()
            expect(unref(sortable.target as Ref<HTMLElement>)).toBe(wrapper.get('thead tr').element)
            // A press on a handle stays the resize's: SortableJS neither starts a drag nor
            // cancels it. On a touch screen a drag waits for a long press, so a swipe scrolls.
            expect(sortable.options).toMatchObject({
                filter: '.tt-resizer',
                preventOnFilter: false,
                delay: 500,
                delayOnTouchOnly: true
            })
        })

        it('stores the new order, a hidden column keeping its slot', async () => {
            const wrapper = mountFromPrefs()
            const set = vi.spyOn(usePrefsStore(), 'set')
            await drag(wrapper, 0, 2)
            expect(set).toHaveBeenCalledTimes(1)
            expect(ids()).toEqual(['eta', 'hash', 'ratio', 'name'])
            expect(drawn(wrapper)).toEqual(['eta', 'ratio', 'name'])
            // The stored widths go with their columns.
            expect(usePrefsStore().prefs.columns.find((c) => c.id === 'name')!.width).toBe(300)
        })

        // SortableJS moved the node; the header puts it back, so Vue draws the saved order.
        it('draws the saved order after several drops', async () => {
            const wrapper = mountFromPrefs()
            await drag(wrapper, 2, 0)
            expect(drawn(wrapper)).toEqual(['ratio', 'name', 'eta'])
            await drag(wrapper, 0, 2)
            expect(drawn(wrapper)).toEqual(['name', 'eta', 'ratio'])
            await drag(wrapper, 1, 2)
            expect(drawn(wrapper)).toEqual(['name', 'ratio', 'eta'])
            expect(ids()).toEqual(['name', 'hash', 'ratio', 'eta'])
        })

        // Vue moves the cell's node to its new place, which drops the focus.
        it('gives the moved header the focus back', async () => {
            const wrapper = mountFromPrefs()
            ;(th(wrapper, 'name').element as HTMLElement).focus()
            await drag(wrapper, 0, 2)
            expect(document.activeElement).toBe(th(wrapper, 'name').element)
        })

        // Where SortableJS emulates the drag with pointer events (a touch screen), the release
        // clicks the header it ends on.
        it('sorts nothing on the click that ends a drag', async () => {
            const wrapper = mountFromPrefs()
            await drag(wrapper, 0, 2)
            await th(wrapper, 'name').trigger('click')
            expect(usePrefsStore().prefs.sortColumn).toBe('progress')

            await new Promise((resolve) => setTimeout(resolve))
            await th(wrapper, 'name').trigger('click')
            expect(usePrefsStore().prefs.sortColumn).toBe('name')
        })
    })

    it('wraps long titles when the prefs say so', async () => {
        const wrapper = mountHeader()
        expect(wrapper.get('thead').classes()).not.toContain('wrap-header')
        usePrefsStore().set('wrapHeader', true)
        await wrapper.vm.$nextTick()
        expect(wrapper.get('thead').classes()).toContain('wrap-header')
    })
})
