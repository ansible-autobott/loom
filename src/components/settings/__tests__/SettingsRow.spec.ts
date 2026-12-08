import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import SettingsRow from '@/components/settings/SettingsRow.vue'

describe('SettingsRow', () => {
    it('shows the name and what it does, then its control, with the attributes on the row', () => {
        const w = mount(SettingsRow, {
            props: { name: 'Download limit', desc: 'Caps the total download speed.' },
            attrs: { 'data-test': 'setting-speed_limit_down' },
            slots: { default: '<button data-test="control">Pick</button>' }
        })
        const row = w.get('[data-test="setting-speed_limit_down"]')
        expect(row.classes()).toContain('settings-row')
        expect(row.get('.settings-row-name').text()).toBe('Download limit')
        expect(row.get('.settings-row-desc').text()).toBe('Caps the total download speed.')
        // The control comes after the text, in the row's control box.
        const children = Array.from(row.element.children)
        expect(children).toHaveLength(2)
        expect(children[0].classList.contains('settings-row-text')).toBe(true)
        expect(children[1].classList.contains('settings-row-control')).toBe(true)
        expect(children[1].querySelector('[data-test="control"]')).not.toBeNull()
        expect(row.classes()).not.toContain('stacked')
    })

    it('labels the control by its name, and puts a wide control under the text', () => {
        const w = mount(SettingsRow, {
            props: { name: 'Name', labelFor: 'the-input', stacked: true },
            slots: { default: '<input id="the-input" />' }
        })
        expect(w.get('label').attributes('for')).toBe('the-input')
        expect(w.get('label').text()).toBe('Name')
        expect(w.classes()).toContain('stacked')
        expect(w.find('.settings-row-desc').exists()).toBe(false)
    })

    it('takes a rich description from the desc slot over the desc prop', () => {
        const w = mount(SettingsRow, {
            props: { name: 'Blocklist', desc: 'Plain text' },
            slots: { desc: 'Rules from <a href="https://example.org">a list</a>' }
        })
        const desc = w.get('.settings-row-desc')
        expect(desc.text()).toBe('Rules from a list')
        expect(desc.get('a').attributes('href')).toBe('https://example.org')
    })

    it('says an invalid value in an alert under the control, and nothing when valid', async () => {
        const w = mount(SettingsRow, {
            props: { name: 'Listening port', error: null },
            slots: { default: '<input id="peer-port" />' }
        })
        expect(w.find('[role="alert"]').exists()).toBe(false)

        await w.setProps({ error: 'Must be between 1 and 65535' })
        const alert = w.get('.settings-row-control [role="alert"]')
        expect(alert.text()).toBe('Must be between 1 and 65535')
    })
})
