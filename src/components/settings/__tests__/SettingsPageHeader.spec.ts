import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import SettingsPageHeader from '@/components/settings/SettingsPageHeader.vue'

describe('SettingsPageHeader', () => {
    it("shows the page's icon chip, its title as an h2, and the line under it", () => {
        const w = mount(SettingsPageHeader, {
            props: {
                title: 'Speed',
                subtitle: 'Bandwidth limits for the Transmission daemon.',
                icon: 'pi pi-gauge'
            }
        })
        expect(w.element.tagName).toBe('HEADER')
        expect(w.get('h2').text()).toBe('Speed')
        expect(w.get('.page-head-sub').text()).toBe('Bandwidth limits for the Transmission daemon.')
        const icon = w.get('.app-icon i')
        expect(icon.classes()).toEqual(expect.arrayContaining(['pi', 'pi-gauge']))
        expect(icon.attributes('aria-hidden')).toBe('true')
        expect(w.find('.space-avatar').exists()).toBe(false)
        expect(w.find('.page-head-end').exists()).toBe(false)
    })

    it('puts what acts on the whole page at its end', () => {
        const w = mount(SettingsPageHeader, {
            props: { title: 'Speed' },
            slots: { default: '<button data-test="end">Apply</button>' }
        })
        expect(w.get('.page-head-end [data-test="end"]').text()).toBe('Apply')
        expect(w.find('.page-head-sub').exists()).toBe(false)
        expect(w.find('.app-icon').exists()).toBe(false)
    })
})
