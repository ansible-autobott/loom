import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { nextTick, unref, type Ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import type { DraggableEvent, UseDraggableOptions } from 'vue-draggable-plus'
import { COLUMNS } from '@/lib/columns'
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
        global: {
            // The real transition, so the menu reports its show and hide as in the browser.
            stubs: { transition: false },
            plugins: [PrimeVue, pinia]
        },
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

const labelOf = (id: string) => COLUMNS.find((c) => c.id === id)!.label

// The grips' shared menu, drawn into the body while it is open.
const menu = () => document.querySelector<HTMLElement>('.p-menu')
const menuItem = (label: string) =>
    Array.from(document.querySelectorAll<HTMLElement>('.p-menu-item')).find(
        (li) => li.textContent?.trim() === label
    )!
const menuLabels = () =>
    Array.from(document.querySelectorAll('.p-menu-item')).map((li) => li.textContent?.trim())

// Opens the menu of a column's grip with a click and waits for it to show. The menu's portal
// draws itself a tick after the mount; opened in that same tick, it would skip its enter
// transition (and its show), which no user can do.
async function openMenu(grip: ReturnType<ReturnType<typeof mountEditor>['handle']>) {
    await nextTick()
    await grip.trigger('click')
    await vi.waitFor(() => expect(grip.attributes('aria-expanded')).toBe('true'))
}

// Picks an item of the open menu with a click and waits for the menu to close.
async function pick(label: string) {
    menuItem(label).querySelector<HTMLElement>('.p-menu-item-content')!.click()
    await vi.waitFor(() => expect(menu()).toBeNull())
    await nextTick()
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
    sortable.options!.onStart!(event({ item, from: tbody, oldIndex: from }))
    if (from !== to) {
        tbody.insertBefore(item, rows().filter((r) => r !== item)[to] ?? null)
    }
    sortable.options!.onUpdate!(
        event({ item, from: tbody, to: tbody, oldIndex: from, newIndex: to })
    )
    sortable.options!.onEnd!(event({ item, from: tbody, to: tbody, oldIndex: from, newIndex: to }))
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
        for (const h of handles) {
            expect(h.element.tagName).toBe('BUTTON')
            expect(h.attributes('type')).toBe('button')
            expect(h.attributes('aria-describedby')).toBe('col-order-help')
            // First in its row.
            expect(h.element.closest('td')).toBe(h.element.closest('tr')!.firstElementChild)
        }
    })

    it('opens a menu of moves from the grip', async () => {
        const { ids, handle } = mountEditor()
        const grip = handle(ids()[1])
        expect(grip.attributes('aria-haspopup')).toBe('menu')
        expect(grip.attributes('aria-expanded')).toBe('false')
        expect(menu()).toBeNull()

        await openMenu(grip)
        expect(menuLabels()).toEqual(['Move up', 'Move down'])
        expect(menu()!.querySelector('[role="menu"]')!.getAttribute('aria-label')).toBe(
            `Move ${labelOf(ids()[1])}`
        )
        for (const id of ids().filter((id) => id !== ids()[1])) {
            expect(handle(id).attributes('aria-expanded')).toBe('false')
        }
    })

    it('moves a column down from the menu, announces it and focuses its grip again', async () => {
        const { prefs, ids, handle, live } = mountEditor()
        const set = vi.spyOn(prefs, 'set')
        const n = ids().length
        const [first, second] = ids()

        await openMenu(handle(first))
        await pick('Move down')
        expect(ids().slice(0, 2)).toEqual([second, first])
        expect(set).toHaveBeenCalledTimes(1)
        expect(live()).toBe(`Name moved to position 2 of ${n}.`)
        expect(document.activeElement).toBe(handle(first).element)
        expect(handle(first).attributes('aria-expanded')).toBe('false')
    })

    it('moves a column up from the menu', async () => {
        const { ids, handle, live } = mountEditor()
        const n = ids().length
        const [first, second, third] = ids()

        await openMenu(handle(third))
        await pick('Move up')
        expect(ids().slice(0, 3)).toEqual([first, third, second])
        expect(live()).toBe(`${labelOf(third)} moved to position 2 of ${n}.`)
        expect(document.activeElement).toBe(handle(third).element)
    })

    it('disables Move up on the first row and Move down on the last', async () => {
        const { prefs, ids, handle, live } = mountEditor()
        const before = ids()

        await openMenu(handle(before[0]))
        expect(menuItem('Move up').getAttribute('aria-disabled')).toBe('true')
        expect(menuItem('Move down').getAttribute('aria-disabled')).toBe('false')
        menuItem('Move up').querySelector<HTMLElement>('.p-menu-item-content')!.click()
        await nextTick()
        expect(prefs.prefs.columns.map((c) => c.id)).toEqual(before)

        await openMenu(handle(before[before.length - 1]))
        expect(menuItem('Move up').getAttribute('aria-disabled')).toBe('false')
        expect(menuItem('Move down').getAttribute('aria-disabled')).toBe('true')
        menuItem('Move down').querySelector<HTMLElement>('.p-menu-item-content')!.click()
        await nextTick()
        expect(ids()).toEqual(before)
        expect(live()).toBe('')
    })

    it('closes the menu on a second click of its grip', async () => {
        const { ids, handle } = mountEditor()
        const grip = handle(ids()[0])
        await openMenu(grip)
        await grip.trigger('click')
        await vi.waitFor(() => expect(menu()).toBeNull())
        expect(grip.attributes('aria-expanded')).toBe('false')
    })

    // The menu moves to the other row: a pick there moves that row, not the first one.
    it('opens the menu of another grip clicked while it is open', async () => {
        const { ids, handle } = mountEditor()
        const [first, second, third] = ids()
        await openMenu(handle(first))
        await openMenu(handle(third))
        expect(handle(first).attributes('aria-expanded')).toBe('false')
        expect(document.querySelectorAll('.p-menu')).toHaveLength(1)

        await pick('Move up')
        expect(ids().slice(0, 3)).toEqual([first, third, second])
    })

    // SortableJS can end a pointer drag with a click on the grip; that click is the drop's.
    it('does not open the menu for the click that ends a drag', async () => {
        const { ids, handle } = mountEditor()
        const before = ids()
        const item = handle(before[0]).element.closest('tr')!
        const tbody = item.parentElement!
        const event = { item, from: tbody, to: tbody, oldIndex: 0 } as unknown as DraggableEvent

        sortable.options!.onStart!(event)
        await handle(before[0]).trigger('click')
        sortable.options!.onEnd!(event)
        await handle(before[0]).trigger('click')
        await new Promise((resolve) => setTimeout(resolve, 20))
        expect(menu()).toBeNull()
        expect(handle(before[0]).attributes('aria-expanded')).toBe('false')

        // A click of its own, once the drop is over, opens it.
        await openMenu(handle(before[0]))
    })

    // A native drag makes no click, so nothing else would close a menu left open.
    it('closes the open menu when a drag starts', async () => {
        const { ids, handle } = mountEditor()
        const before = ids()
        const grip = handle(before[0])
        const item = grip.element.closest('tr')!
        const tbody = item.parentElement!
        const event = { item, from: tbody, to: tbody, oldIndex: 0 } as unknown as DraggableEvent

        await openMenu(grip)
        sortable.options!.onStart!(event)
        await vi.waitFor(() => expect(menu()).toBeNull())
        expect(grip.attributes('aria-expanded')).toBe('false')

        sortable.options!.onEnd!(event)
        await new Promise((resolve) => setTimeout(resolve, 20))
        await openMenu(grip)
    })

    // Shown to everyone, as a title would not be to a keyboard, and read with each handle.
    it('shows how to reorder below the table', () => {
        const { w } = mountEditor()
        const help = w.get('#col-order-help')
        expect(help.text()).toBe(
            'Drag a row by its handle, or click the handle for Move up and Move down. With the handle focused, the up and down arrow keys move the row too.'
        )
        expect(help.classes()).not.toContain('sr-only')
        expect(help.element.closest('.table-card')).toBeNull()
        expect(help.element.previousElementSibling).toBe(w.get('.table-card').element)
    })

    it('announces politely', () => {
        const { w } = mountEditor()
        expect(w.get('[data-test="col-order-live"]').attributes('aria-live')).toBe('polite')
    })
})
