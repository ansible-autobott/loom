import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import AppTopbar from '../AppTopbar.vue'

function mountTopbar(props: { collapsed?: boolean; mobile?: boolean; railless?: boolean } = {}) {
    return mount(AppTopbar, {
        props: { collapsed: false, mobile: false, ...props },
        slots: { left: '<div id="topbar-left" />' }
    })
}

describe('AppTopbar', () => {
    it('draws no logo', () => {
        const wrapper = mountTopbar()
        expect(wrapper.text()).not.toContain('loom')
        expect(wrapper.find('a').exists()).toBe(false)
    })

    it('puts the rail toggle first in the left slot, before what the view puts there', () => {
        const wrapper = mountTopbar()
        const left = wrapper.find('.topbar-left').element
        expect(left.firstElementChild?.classList.contains('rail-toggle')).toBe(true)
        expect(left.children[1]?.id).toBe('topbar-left')
    })

    it('names what the toggle does and points its chevron that way', () => {
        const shown = mountTopbar({ collapsed: false }).find('.rail-toggle')
        expect(shown.attributes('aria-label')).toBe('Hide sidebar')
        expect(shown.find('i').classes()).toContain('pi-angle-left')

        const hidden = mountTopbar({ collapsed: true }).find('.rail-toggle')
        expect(hidden.attributes('aria-label')).toBe('Show sidebar')
        expect(hidden.find('i').classes()).toContain('pi-angle-right')
    })

    it('asks for the rail to toggle on a click', async () => {
        const wrapper = mountTopbar()
        await wrapper.find('.rail-toggle').trigger('click')
        expect(wrapper.emitted('toggle-rail')).toHaveLength(1)
    })

    it('draws the hamburger in the toggle’s place on a phone', async () => {
        const wrapper = mountTopbar({ mobile: true })
        expect(wrapper.find('.rail-toggle').exists()).toBe(false)
        const left = wrapper.find('.topbar-left').element
        expect(left.firstElementChild?.classList.contains('mobile-nav-toggle')).toBe(true)

        await wrapper.find('.mobile-nav-toggle').trigger('click')
        expect(wrapper.emitted('toggle-rail')).toHaveLength(1)
    })

    it('draws no toggle on a railless route', () => {
        const wrapper = mountTopbar({ railless: true })
        expect(wrapper.find('.rail-toggle').exists()).toBe(false)
        expect(wrapper.find('.mobile-nav-toggle').exists()).toBe(false)
    })

    // A phone's Settings has a sheet of its own, which the hamburger opens.
    it('keeps the hamburger on a railless route on a phone', () => {
        const wrapper = mountTopbar({ mobile: true, railless: true })
        expect(wrapper.find('.mobile-nav-toggle').exists()).toBe(true)
    })
})
