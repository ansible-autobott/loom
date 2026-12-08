import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { nextTick, unref, type Ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import type { DraggableEvent, UseDraggableOptions } from 'vue-draggable-plus'
import { usePrefsStore } from '@/stores/prefs'
import ColumnsEditor from '../ColumnsEditor.vue'

// jsdom cannot drag, so SortableJS is left out: the mock keeps what the editor hands it, and
// drag() below does to the DOM what SortableJS does on a drop before calling the editor back.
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

let wrapper: VueWrapper | undefined

function mountEditor() {
    const pinia = createPinia()
    setActivePinia(pinia)
    const prefs = usePrefsStore()
    prefs.init({})
    const w = mount(ColumnsEditor, {
        global: { plugins: [PrimeVue, pinia] },
        attachTo: document.body
    })
    wrapper = w
    const ids = () => prefs.prefs.columns.map((c) => c.id)
    const handle = (id: string) => w.get<HTMLButtonElement>(`[data-test="col-grip-${id}"]`)
    const live = () => w.get('[data-test="col-order-live"]').text()
    // The column ids in the order the rows are drawn.
    const drawn = () =>
        w.findAll('[data-test^="col-grip-"]').map((h) => h.attributes('data-test')!.slice(9))
    return { w, prefs, ids, handle, live, drawn }
}

// A pointer drag of the row at from to index to, as SortableJS performs it: it picks the row,
// moves the row's node itself, then reports the indexes.
async function drag(from: number, to: number) {
    const tbody = wrapper!.get('tbody').element
    const rows = () => Array.from(tbody.querySelectorAll('tr'))
    const item = rows()[from]
    const event = (e: Partial<Omit<DraggableEvent, 'item'>> & { item: HTMLElement }) =>
        e as DraggableEvent
    sortable.options!.onChoose!(event({ item, from: tbody, oldIndex: from }))
    if (from !== to) {
        tbody.insertBefore(item, rows().filter((r) => r !== item)[to] ?? null)
    }
    sortable.options!.onUpdate!(
        event({ item, from: tbody, to: tbody, oldIndex: from, newIndex: to })
    )
    await nextTick()
}

beforeEach(() => {
    localStorage.clear()
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

describe('ColumnsEditor', () => {
    it('lets the rows be dragged by their handle', () => {
        const { w } = mountEditor()
        expect(unref(sortable.target as Ref<HTMLElement>)).toBe(w.get('tbody').element)
        expect(sortable.options).toMatchObject({ handle: '.grip', ghostClass: 'dragging' })
    })

    it('drops a dragged column where it lands', async () => {
        const { prefs, ids, live, drawn } = mountEditor()
        const set = vi.spyOn(prefs, 'set')
        const before = ids()
        const n = before.length
        await drag(0, 3)
        expect(ids()).toEqual([...before.slice(1, 4), before[0], ...before.slice(4)])
        expect(set).toHaveBeenCalledTimes(1)
        expect(drawn()).toEqual(ids())
        expect(live()).toBe(`Name moved to position 4 of ${n}.`)
    })

    // SortableJS moved the node, at the end past the end marker of Vue's list; the editor puts it
    // back, so Vue draws the new order itself and its marker stays after the last row.
    it('draws the rows in the saved order after several drops', async () => {
        const { ids, drawn } = mountEditor()
        const n = ids().length
        await drag(n - 2, n - 1)
        expect(drawn()).toEqual(ids())
        await drag(0, n - 1)
        expect(drawn()).toEqual(ids())
        await drag(n - 1, 0)
        expect(drawn()).toEqual(ids())
        await drag(2, n - 2)
        expect(drawn()).toEqual(ids())
    })

    it('keeps a dropped order over a reload', async () => {
        const { ids } = mountEditor()
        await drag(0, 3)
        const saved = ids()
        wrapper!.unmount()
        wrapper = undefined
        setActivePinia(createPinia())
        const prefs = usePrefsStore()
        prefs.init({})
        expect(prefs.prefs.columns.map((c) => c.id)).toEqual(saved)
    })

    it('ignores a drop in the same place', async () => {
        const { prefs, ids, live, drawn } = mountEditor()
        const set = vi.spyOn(prefs, 'set')
        const before = ids()
        await drag(2, 2)
        expect(set).not.toHaveBeenCalled()
        expect(ids()).toEqual(before)
        expect(drawn()).toEqual(before)
        expect(live()).toBe('')
    })

    it('moves a column with the arrow keys on its handle', async () => {
        const { prefs, ids, handle, live } = mountEditor()
        const n = prefs.prefs.columns.length
        const [first, second] = ids()

        await handle(first).trigger('keydown', { key: 'ArrowDown' })
        expect(ids().slice(0, 2)).toEqual([second, first])
        expect(document.activeElement).toBe(handle(first).element)
        expect(handle(first).attributes('aria-label')).toBe(`Move Name, position 2 of ${n}`)
        expect(live()).toBe(`Name moved to position 2 of ${n}.`)

        await handle(first).trigger('keydown', { key: 'ArrowUp' })
        expect(ids().slice(0, 2)).toEqual([first, second])
        expect(document.activeElement).toBe(handle(first).element)
        expect(live()).toBe(`Name moved to position 1 of ${n}.`)
    })

    it('ignores ArrowUp on the first row and ArrowDown on the last', async () => {
        const { prefs, ids, handle, live } = mountEditor()
        const before = ids()
        await handle(before[0]).trigger('keydown', { key: 'ArrowUp' })
        await handle(before[before.length - 1]).trigger('keydown', { key: 'ArrowDown' })
        expect(ids()).toEqual(before)
        expect(localStorage.getItem('loom-prefs')).toBeNull()
        expect(prefs.prefs.columns.map((c) => c.id)).toEqual(before)
        expect(live()).toBe('')
    })

    it('leaves other keys to the browser', async () => {
        const { ids, handle } = mountEditor()
        const before = ids()
        await handle(before[0]).trigger('keydown', { key: 'Tab' })
        expect(ids()).toEqual(before)
    })

    it('has one handle per row and no up or down buttons', () => {
        const { w, ids } = mountEditor()
        expect(w.findAll('[data-test^="col-up-"]')).toHaveLength(0)
        expect(w.findAll('[data-test^="col-down-"]')).toHaveLength(0)
        const handles = w.findAll('[data-test^="col-grip-"]')
        expect(handles).toHaveLength(ids().length)
        const help = w.get('#col-order-help')
        expect(help.text()).toBe(
            'Drag a row by its handle, or focus the handle and press the up or down arrow key.'
        )
        for (const h of handles) {
            expect(h.element.tagName).toBe('BUTTON')
            expect(h.attributes('type')).toBe('button')
            expect(h.attributes('aria-describedby')).toBe('col-order-help')
            // First in its row.
            expect(h.element.closest('td')).toBe(h.element.closest('tr')!.firstElementChild)
        }
    })

    it('announces politely', () => {
        const { w } = mountEditor()
        expect(w.get('[data-test="col-order-live"]').attributes('aria-live')).toBe('polite')
    })
})
