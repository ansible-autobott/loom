import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import SettingsCard from '@/components/settings/SettingsCard.vue'

describe('SettingsCard', () => {
    it('holds its rows, and wears the danger colour only when asked', async () => {
        const w = mount(SettingsCard, { slots: { default: '<p data-test="row">Row</p>' } })
        expect(w.classes()).toContain('settings-card')
        expect(w.get('[data-test="row"]').text()).toBe('Row')
        expect(w.classes()).not.toContain('danger')

        await w.setProps({ danger: true })
        expect(w.classes()).toContain('danger')
    })
})
