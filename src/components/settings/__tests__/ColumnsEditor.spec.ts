import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import { usePrefsStore } from '@/stores/prefs'
import ColumnsEditor from '../ColumnsEditor.vue'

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
    return { w, prefs, ids, handle, live }
}

beforeEach(() => {
    localStorage.clear()
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

describe('ColumnsEditor', () => {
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
