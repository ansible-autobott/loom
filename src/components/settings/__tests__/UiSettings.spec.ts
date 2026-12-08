import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import { usePrefsStore } from '@/stores/prefs'
import { useUiStore } from '@/stores/ui'
import UiSettings from '../UiSettings.vue'

function mountUi() {
    const pinia = createPinia()
    setActivePinia(pinia)
    const prefs = usePrefsStore()
    prefs.init({})
    const w = mount(UiSettings, { global: { plugins: [PrimeVue, pinia] } })
    return { w, prefs }
}

beforeEach(() => {
    localStorage.clear()
})

afterEach(() => {
    vi.useRealTimers()
})

describe('UiSettings', () => {
    it('heads the page and titles its sections', () => {
        const { w } = mountUi()
        expect(w.get('.page-head h2').text()).toBe('User interface')
        expect(w.get('.page-head-sub').text()).toBe(
            'Stored in this browser. Changes apply at once.'
        )
        expect(w.findAll('.settings-section-title').map((t) => t.text())).toEqual([
            'Appearance',
            'Display',
            'Table',
            'Columns',
            'Data',
            'Reset'
        ])
    })

    it('says the table description once, on its section', () => {
        const { w } = mountUi()
        expect(w.text().split('The order the torrent list opens with.')).toHaveLength(2)
    })

    it('shows the columns as a table in their own section', () => {
        const { w } = mountUi()
        const section = w
            .findAll('section.settings-section')
            .find((s) => s.find('.settings-section-title').text() === 'Columns')!
        const table = section.get('table')
        expect(table.findAll('th').map((th) => th.text())).toEqual([
            'Show',
            'Column',
            'Width',
            'Order'
        ])
        expect(table.get('th .sr-only').text()).toBe('Order')
        expect(table.find('#col-enabled-ratio').exists()).toBe(true)
    })

    // Drawn as every other settings field: PrimeVue's checkbox, and a native number input in
    // PrimeVue's text-field look.
    it("draws the column fields in PrimeVue's look", () => {
        const { w } = mountUi()
        expect(w.get('#col-enabled-ratio').element.closest('.p-checkbox')).not.toBeNull()
        expect(w.get('#col-width-eta').classes()).toEqual(
            expect.arrayContaining(['p-inputtext', 'p-component'])
        )
    })

    it('stacks the common paths row', () => {
        const { w } = mountUi()
        const row = w
            .findAll('.settings-row')
            .find((r) => r.get('.settings-row-name').text() === 'Common paths')!
        expect(row.classes()).toContain('stacked')
    })

    it('puts Reset on the danger card', () => {
        const { w } = mountUi()
        expect(w.get('.settings-card.danger').find('[data-test="reset-prefs"]').exists()).toBe(true)
    })

    // Its section says what its row says: theme and mode stay.
    it('says the Reset section leaves theme and mode', () => {
        const { w } = mountUi()
        const section = w
            .findAll('section.settings-section')
            .find((s) => s.find('.settings-section-title').text() === 'Reset')!
        expect(section.get('.settings-section-desc').text()).toBe(
            'Return the preferences on this page to their defaults, except theme and mode.'
        )
    })

    it('applies a pref at once', async () => {
        const { w, prefs } = mountUi()
        expect(prefs.prefs.notation24h).toBe(true)
        await w.get('#pref-notation24h').setValue(false)
        expect(prefs.prefs.notation24h).toBe(false)
    })

    it('enables a column from the editor', async () => {
        const { w, prefs } = mountUi()
        expect(prefs.prefs.columns.find((c) => c.id === 'ratio')!.enabled).toBe(false)
        await w.get('#col-enabled-ratio').setValue(true)
        expect(prefs.prefs.columns.find((c) => c.id === 'ratio')!.enabled).toBe(true)
    })

    it('keeps the Name column enabled', () => {
        const { w } = mountUi()
        const box = w.get<HTMLInputElement>('#col-enabled-name')
        expect(box.element.checked).toBe(true)
        expect(box.element.disabled).toBe(true)
    })

    it('moves a column up and down', async () => {
        const { w, prefs } = mountUi()
        const ids = () => prefs.prefs.columns.map((c) => c.id)
        const [first, second] = ids()
        await w.get(`[data-test="col-down-${first}"]`).trigger('click')
        expect(ids().slice(0, 2)).toEqual([second, first])
        await w.get(`[data-test="col-up-${first}"]`).trigger('click')
        expect(ids().slice(0, 2)).toEqual([first, second])
    })

    // A Name drag in the table turns the fill off (the last column takes the spare width); this
    // switch turns it back on.
    it('lets Name fill the spare space from a switch in its row', async () => {
        const { w, prefs } = mountUi()
        const box = () => w.get<HTMLInputElement>('#col-name-fills')
        expect(box().element.closest('tr')!.querySelector('#col-enabled-name')).not.toBeNull()
        expect(w.get('label[for="col-name-fills"]').text()).toBe('Name fills spare space')
        expect(box().element.checked).toBe(true)

        prefs.set('nameFills', false)
        await w.vm.$nextTick()
        expect(box().element.checked).toBe(false)

        await box().setValue(true)
        expect(prefs.prefs.nameFills).toBe(true)
    })

    it("drops the hint on Name's width", () => {
        const { w } = mountUi()
        expect(w.findAll('.columns-width').filter((i) => i.attributes('aria-describedby'))).toEqual(
            []
        )
        expect(w.text()).not.toContain('narrowest width')
    })

    it('sets a column width within its limits', async () => {
        const { w, prefs } = mountUi()
        await w.get('#col-width-eta').setValue('5000')
        expect(prefs.prefs.columns.find((c) => c.id === 'eta')!.width).toBe(1000)
    })

    it('shows the geojs note next to peer country lookup', () => {
        const { w } = mountUi()
        expect(w.text()).toContain('Sends peer IP addresses to get.geojs.io.')
    })

    it('picks a theme and a mode', async () => {
        const { w } = mountUi()
        const ui = useUiStore()
        await w.get('[data-test="theme-moss"]').trigger('click')
        await w.get('[data-test="mode-dark"]').trigger('click')
        expect(ui.theme).toBe('moss')
        expect(ui.mode).toBe('dark')
    })

    it('resets to defaults after a second click, leaving theme and mode', async () => {
        vi.useFakeTimers()
        const { w, prefs } = mountUi()
        const ui = useUiStore()
        ui.setTheme('moss')
        prefs.set('notation24h', false)
        prefs.set('nameFills', false)
        const btn = () => w.get('[data-test="reset-prefs"]')
        await btn().trigger('click')
        expect(btn().text()).toBe('Click again to reset')
        expect(prefs.prefs.notation24h).toBe(false)
        await btn().trigger('click')
        expect(prefs.prefs.notation24h).toBe(true)
        expect(prefs.prefs.nameFills).toBe(true)
        expect(ui.theme).toBe('moss')
    })

    it('drops the reset confirmation after 3 s', async () => {
        vi.useFakeTimers()
        const { w, prefs } = mountUi()
        prefs.set('notation24h', false)
        await w.get('[data-test="reset-prefs"]').trigger('click')
        await vi.advanceTimersByTimeAsync(3000)
        expect(w.get('[data-test="reset-prefs"]').text()).toBe('Reset to defaults')
        await w.get('[data-test="reset-prefs"]').trigger('click')
        expect(prefs.prefs.notation24h).toBe(false)
    })
})
