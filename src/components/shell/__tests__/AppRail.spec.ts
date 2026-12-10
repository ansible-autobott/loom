import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useUiStore, RAIL_WIDTH_DEFAULT, RAIL_WIDTH_MAX, RAIL_WIDTH_MIN } from '@/stores/ui'
import AppRail from '../AppRail.vue'

function mountRail(collapsed = false) {
    const pinia = createPinia()
    setActivePinia(pinia)
    return mount(AppRail, {
        props: { collapsed },
        // isVisible reads the computed style, which needs the element in the document.
        attachTo: document.body,
        slots: { default: '<div class="probe">filters</div>' },
        global: { plugins: [pinia] }
    })
}

function pointer(type: string, init: { clientX: number; buttons?: number }) {
    return new PointerEvent(type, { pointerId: 1, button: 0, buttons: 1, ...init })
}

function resizeWindow(width: number) {
    window.innerWidth = width
    window.dispatchEvent(new Event('resize'))
}

beforeEach(() => {
    localStorage.clear()
    resizeWindow(1920)
})

describe('AppRail', () => {
    it('shows its slot and an edge handle while expanded', () => {
        const wrapper = mountRail()
        expect(wrapper.classes()).not.toContain('collapsed')
        expect(wrapper.find('.probe').isVisible()).toBe(true)
        expect(wrapper.find('[role="separator"]').exists()).toBe(true)
    })

    // Collapsed is hidden: the class draws the rail 0px wide (CSS).
    it('collapses the rail', () => {
        const wrapper = mountRail(true)
        expect(wrapper.classes()).toContain('collapsed')
        // Hidden, not removed: views teleport into what the slot holds.
        expect(wrapper.find('.probe').exists()).toBe(true)
        expect(wrapper.find('.probe').isVisible()).toBe(false)
        expect(wrapper.find('[role="separator"]').exists()).toBe(false)
    })

    it('moves the rail edge with arrow keys', async () => {
        const wrapper = mountRail()
        const ui = useUiStore()
        const handle = wrapper.find('[role="separator"]')

        await handle.trigger('keydown', { key: 'ArrowRight' })
        expect(ui.railWidth).toBe(RAIL_WIDTH_DEFAULT + 16)
        expect(localStorage.getItem('loom-rail-width')).toBe(String(RAIL_WIDTH_DEFAULT + 16))

        await handle.trigger('keydown', { key: 'ArrowLeft' })
        await handle.trigger('keydown', { key: 'ArrowLeft' })
        expect(ui.railWidth).toBe(RAIL_WIDTH_DEFAULT - 16)

        await handle.trigger('keydown', { key: 'End' })
        expect(ui.railWidth).toBe(RAIL_WIDTH_MAX)
        await handle.trigger('keydown', { key: 'Home' })
        expect(ui.railWidth).toBe(RAIL_WIDTH_MIN)
        expect(handle.attributes('aria-valuenow')).toBe(String(RAIL_WIDTH_MIN))

        // A key held with a modifier is the browser's.
        await handle.trigger('keydown', { key: 'ArrowRight', altKey: true })
        expect(ui.railWidth).toBe(RAIL_WIDTH_MIN)
    })

    it('drags the rail edge and keeps the width once the pointer is up', async () => {
        const wrapper = mountRail()
        const ui = useUiStore()

        const handle = wrapper.find('[role="separator"]')
        handle.element.dispatchEvent(pointer('pointerdown', { clientX: 264 }))
        // The drag is the page's: the shell draws the resize cursor everywhere while it lasts. The
        // primary line is the dragged handle's alone.
        expect(ui.resizing).toBe(true)
        await wrapper.vm.$nextTick()
        expect(handle.classes()).toContain('dragging')

        window.dispatchEvent(pointer('pointermove', { clientX: 300 }))
        expect(ui.railWidth).toBe(300)
        expect(localStorage.getItem('loom-rail-width')).toBeNull()

        window.dispatchEvent(pointer('pointerup', { clientX: 300, buttons: 0 }))
        expect(localStorage.getItem('loom-rail-width')).toBe('300')
        expect(ui.resizing).toBe(false)
        await wrapper.vm.$nextTick()
        expect(handle.classes()).not.toContain('dragging')

        // The drag is over: later moves do nothing.
        window.dispatchEvent(pointer('pointermove', { clientX: 400 }))
        expect(ui.railWidth).toBe(300)
    })

    it('keeps nothing for a press that does not move the edge', () => {
        const wrapper = mountRail()
        wrapper
            .find('[role="separator"]')
            .element.dispatchEvent(pointer('pointerdown', { clientX: 264 }))
        window.dispatchEvent(pointer('pointerup', { clientX: 264, buttons: 0 }))
        expect(localStorage.getItem('loom-rail-width')).toBeNull()
    })

    it('moves the edge from where it is drawn in a narrow window', async () => {
        localStorage.setItem('loom-rail-width', '400')
        const wrapper = mountRail()
        const ui = useUiStore()
        resizeWindow(600)
        await wrapper.vm.$nextTick()
        const handle = wrapper.find('[role="separator"]')
        expect(handle.attributes('aria-valuenow')).toBe('300')

        await handle.trigger('keydown', { key: 'ArrowLeft' })
        expect(ui.railWidth).toBe(284)
        expect(localStorage.getItem('loom-rail-width')).toBe('284')
    })

    // The half-window cap draws 300 of the stored 400: a widening it cannot show keeps the width.
    it('keeps the stored width for a widening a narrow window cannot draw', async () => {
        localStorage.setItem('loom-rail-width', '400')
        const wrapper = mountRail()
        const ui = useUiStore()
        resizeWindow(600)
        await wrapper.vm.$nextTick()
        const handle = wrapper.find('[role="separator"]')

        await handle.trigger('keydown', { key: 'ArrowRight' })
        expect(ui.railWidth).toBe(400)
        expect(localStorage.getItem('loom-rail-width')).toBe('400')
        expect(handle.attributes('aria-valuenow')).toBe('300')
    })

    // The range's top is the widest the rail can be drawn: half the window, up to RAIL_WIDTH_MAX.
    it('tops its range at the widest the window draws it', async () => {
        const wrapper = mountRail()
        const handle = wrapper.find('[role="separator"]')
        expect(handle.attributes('aria-valuemax')).toBe(String(RAIL_WIDTH_MAX))

        resizeWindow(800)
        await wrapper.vm.$nextTick()
        expect(handle.attributes('aria-valuemax')).toBe('400')
    })

    it('keeps the stored width for a press that does not move in a narrow window', () => {
        localStorage.setItem('loom-rail-width', '400')
        const wrapper = mountRail()
        const ui = useUiStore()
        resizeWindow(600)
        const handle = wrapper.find('[role="separator"]').element
        handle.dispatchEvent(pointer('pointerdown', { clientX: 300 }))
        // Straight down: no move of the edge.
        window.dispatchEvent(pointer('pointermove', { clientX: 300 }))
        window.dispatchEvent(pointer('pointerup', { clientX: 300, buttons: 0 }))
        expect(ui.railWidth).toBe(400)
        expect(localStorage.getItem('loom-rail-width')).toBe('400')

        // A drag starts from the drawn edge.
        handle.dispatchEvent(pointer('pointerdown', { clientX: 300 }))
        window.dispatchEvent(pointer('pointermove', { clientX: 280 }))
        window.dispatchEvent(pointer('pointerup', { clientX: 280, buttons: 0 }))
        expect(ui.railWidth).toBe(280)
        expect(localStorage.getItem('loom-rail-width')).toBe('280')
    })
})
