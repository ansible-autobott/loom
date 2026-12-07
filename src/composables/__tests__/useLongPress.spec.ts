import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { useLongPress } from '../useLongPress'

function mountPressable(onLongPress: (e: TouchEvent) => void, onClick = vi.fn()) {
    return mount(
        defineComponent({
            setup() {
                const press = useLongPress(onLongPress)
                return () =>
                    h(
                        'div',
                        {
                            class: 'area',
                            onTouchstart: press.onTouchstart,
                            onTouchmove: press.onTouchmove,
                            onTouchend: press.onTouchend,
                            onTouchcancel: press.onTouchend,
                            onClickCapture: press.onClickCapture,
                            onContextmenuCapture: press.onContextmenuCapture
                        },
                        [h('span', { class: 'inner', onClick }), h('span', { class: 'other' })]
                    )
            }
        })
    )
}

const at = (x: number, y: number) => ({ touches: [{ clientX: x, clientY: y }] })

describe('useLongPress', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it('fires once the finger has rested for 500 ms', async () => {
        const fired = vi.fn()
        const wrapper = mountPressable(fired)
        await wrapper.find('.inner').trigger('touchstart', at(10, 10))
        vi.advanceTimersByTime(499)
        expect(fired).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(fired).toHaveBeenCalledTimes(1)
        expect(fired.mock.calls[0][0].type).toBe('touchstart')
    })

    it('does not fire when the finger lifts early', async () => {
        const fired = vi.fn()
        const wrapper = mountPressable(fired)
        await wrapper.find('.inner').trigger('touchstart', at(10, 10))
        vi.advanceTimersByTime(300)
        await wrapper.find('.inner').trigger('touchend')
        vi.advanceTimersByTime(500)
        expect(fired).not.toHaveBeenCalled()
    })

    it('lets the finger wander up to 10 px, and cancels past that', async () => {
        const fired = vi.fn()
        const wrapper = mountPressable(fired)
        const inner = wrapper.find('.inner')

        await inner.trigger('touchstart', at(10, 10))
        await inner.trigger('touchmove', at(16, 18))
        vi.advanceTimersByTime(500)
        expect(fired).toHaveBeenCalledTimes(1)

        await inner.trigger('touchend')
        await inner.trigger('touchstart', at(10, 10))
        await inner.trigger('touchmove', at(10, 21))
        vi.advanceTimersByTime(500)
        expect(fired).toHaveBeenCalledTimes(1)
    })

    it('ignores a press of two fingers', async () => {
        const fired = vi.fn()
        const wrapper = mountPressable(fired)
        await wrapper.find('.inner').trigger('touchstart', {
            touches: [
                { clientX: 0, clientY: 0 },
                { clientX: 50, clientY: 50 }
            ]
        })
        vi.advanceTimersByTime(500)
        expect(fired).not.toHaveBeenCalled()
    })

    it('swallows the click that ends a long press, but not a later tap', async () => {
        const click = vi.fn()
        const wrapper = mountPressable(vi.fn(), click)
        const inner = wrapper.find('.inner')

        await inner.trigger('touchstart', at(10, 10))
        vi.advanceTimersByTime(500)
        await inner.trigger('touchend')
        await inner.trigger('click')
        expect(click).not.toHaveBeenCalled()

        await inner.trigger('touchstart', at(10, 10))
        await inner.trigger('touchend')
        await inner.trigger('click')
        expect(click).toHaveBeenCalledTimes(1)
    })

    it("swallows the browser's own context menu during a press", async () => {
        const wrapper = mountPressable(vi.fn())
        const inner = wrapper.find('.inner')
        const outside = vi.fn()
        wrapper.element.addEventListener('contextmenu', outside)

        await inner.trigger('touchstart', at(10, 10))
        await inner.trigger('contextmenu')
        expect(outside).not.toHaveBeenCalled()

        // A mouse's right click, with no finger down, is left alone.
        await inner.trigger('touchend')
        await inner.trigger('contextmenu')
        expect(outside).toHaveBeenCalledTimes(1)
    })

    it('lets a mouse right-click through once the press is over, with no click to end it', async () => {
        const click = vi.fn()
        const wrapper = mountPressable(vi.fn(), click)
        const inner = wrapper.find('.inner')
        const outside = vi.fn()
        wrapper.element.addEventListener('contextmenu', outside)

        await inner.trigger('touchstart', at(10, 10))
        vi.advanceTimersByTime(500)
        await inner.trigger('touchend')
        // No click follows; a while later the mouse is used.
        vi.advanceTimersByTime(700)
        await inner.trigger('contextmenu')
        await inner.trigger('contextmenu')
        expect(outside).toHaveBeenCalledTimes(2)
        await inner.trigger('click')
        expect(click).toHaveBeenCalledTimes(1)
    })

    it('swallows only one context menu after the finger lifts', async () => {
        const wrapper = mountPressable(vi.fn())
        const inner = wrapper.find('.inner')
        const outside = vi.fn()
        wrapper.element.addEventListener('contextmenu', outside)

        await inner.trigger('touchstart', at(10, 10))
        vi.advanceTimersByTime(500)
        await inner.trigger('touchend')
        await inner.trigger('contextmenu')
        await inner.trigger('contextmenu')
        expect(outside).toHaveBeenCalledTimes(1)
    })

    it('sees the finger lift on an element that left the page during the press', async () => {
        const fired = vi.fn()
        const wrapper = mountPressable(fired)
        const inner = wrapper.find('.inner')
        const outside = vi.fn()
        wrapper.element.addEventListener('contextmenu', outside)

        await inner.trigger('touchstart', at(10, 10))
        inner.element.remove()
        // The touchend goes to the detached element and never reaches the bound one.
        inner.element.dispatchEvent(new TouchEvent('touchend', { bubbles: true }))
        vi.advanceTimersByTime(500)
        // The press was really under way: lifting the finger is what stopped it.
        expect(fired).not.toHaveBeenCalled()

        await wrapper.find('.other').trigger('contextmenu')
        expect(outside).toHaveBeenCalledTimes(1)
    })

    it('stops its timer when the component goes away', async () => {
        const fired = vi.fn()
        const wrapper = mountPressable(fired)
        await wrapper.find('.inner').trigger('touchstart', at(10, 10))
        wrapper.unmount()
        vi.advanceTimersByTime(500)
        expect(fired).not.toHaveBeenCalled()
    })
})
