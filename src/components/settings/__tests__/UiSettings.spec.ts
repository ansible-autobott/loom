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
        expect(section.get('.settings-section-desc').text()).toBe(
            'Which columns the table shows, and their order.'
        )
        expect(table.findAll('th').map((th) => th.text())).toEqual(['Order', 'Show', 'Column'])
        expect(table.get('th .sr-only').text()).toBe('Order')
        expect(table.find('#col-enabled-ratio').exists()).toBe(true)
    })

    // Widths are set by dragging column edges in the table, not here.
    it('sets no column width in the editor', () => {
        const { w } = mountUi()
        const table = w.get('table[aria-label="Columns"]')
        expect(table.findAll('input[type="number"]')).toHaveLength(0)
        expect(table.text()).not.toContain('px')
        expect(w.text()).not.toContain('narrowest width')
    })

    // Drawn as every other settings field: PrimeVue's checkbox.
    it("draws the column checkbox in PrimeVue's look", () => {
        const { w } = mountUi()
        expect(w.get('#col-enabled-ratio').element.closest('.p-checkbox')).not.toBeNull()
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

    // Its section says what its row says: the mode stays.
    it('says the Reset section leaves the mode', () => {
        const { w } = mountUi()
        const section = w
            .findAll('section.settings-section')
            .find((s) => s.find('.settings-section-title').text() === 'Reset')!
        expect(section.get('.settings-section-desc').text()).toBe(
            'Return the preferences on this page to their defaults, except the mode.'
        )
        expect(section.get('.settings-row-desc').text()).toBe(
            'Restores every preference on this page to its default. The mode is not reset.'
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

    it('shows the geojs note next to peer country lookup', () => {
        const { w } = mountUi()
        expect(w.text()).toContain('Sends peer IP addresses to get.geojs.io.')
    })

    // One palette is left, so Appearance holds the mode alone.
    it('shows the mode as the only Appearance row', () => {
        const { w } = mountUi()
        const section = w
            .findAll('section.settings-section')
            .find((s) => s.find('.settings-section-title').text() === 'Appearance')!
        expect(section.get('.settings-section-desc').text()).toBe('Brightness.')
        expect(section.findAll('.settings-row-name').map((n) => n.text())).toEqual(['Mode'])
        expect(w.find('[role="radiogroup"][aria-label="Theme"]').exists()).toBe(false)
    })

    it('picks a mode', async () => {
        const { w } = mountUi()
        const ui = useUiStore()
        await w.get('[data-test="mode-dark"]').trigger('click')
        expect(ui.mode).toBe('dark')
    })

    it('resets to defaults after a second click, leaving the mode', async () => {
        vi.useFakeTimers()
        const { w, prefs } = mountUi()
        const ui = useUiStore()
        ui.setMode('dark')
        prefs.set('notation24h', false)
        prefs.set('nameFills', false)
        const btn = () => w.get('[data-test="reset-prefs"]')
        await btn().trigger('click')
        expect(btn().text()).toBe('Click again to reset')
        expect(prefs.prefs.notation24h).toBe(false)
        await btn().trigger('click')
        expect(prefs.prefs.notation24h).toBe(true)
        expect(prefs.prefs.nameFills).toBe(true)
        expect(ui.mode).toBe('dark')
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
