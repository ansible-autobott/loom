import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import RailSection from '../RailSection.vue'

function mountSection() {
    return mount(RailSection, {
        props: { title: 'Status', storageKey: 'status' },
        slots: { default: '<div class="probe">rows</div>' }
    })
}

beforeEach(() => {
    localStorage.clear()
})

describe('RailSection', () => {
    it('collapses from its header and keeps that on the device', async () => {
        const wrapper = mountSection()
        const toggle = wrapper.find('button')
        expect(toggle.text()).toBe('Status')
        expect(toggle.attributes('aria-expanded')).toBe('true')
        expect(wrapper.find('.probe').exists()).toBe(true)

        await toggle.trigger('click')
        expect(toggle.attributes('aria-expanded')).toBe('false')
        expect(wrapper.find('.probe').exists()).toBe(false)
        expect(localStorage.getItem('loom-section-status')).toBe('collapsed')

        expect(mountSection().find('.probe').exists()).toBe(false)

        await toggle.trigger('click')
        expect(wrapper.find('.probe').exists()).toBe(true)
        expect(localStorage.getItem('loom-section-status')).toBeNull()
    })
})
