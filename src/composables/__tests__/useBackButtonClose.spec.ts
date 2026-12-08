import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { useBackButtonClose } from '../useBackButtonClose'

// The history entry is counted, not kept: a Back is a popstate the test sends.
let pushState: MockInstance<History['pushState']>
let back: MockInstance<History['back']>
const mounted: VueWrapper[] = []

function setup(initial: { open: boolean; enabled: boolean }) {
    const open = ref(initial.open)
    const enabled = ref(initial.enabled)
    const close = vi.fn(() => (open.value = false))
    const Host = defineComponent({
        setup() {
            useBackButtonClose(open, close, enabled)
            return () => null
        }
    })
    mounted.push(mount(Host))
    return { open, enabled, close }
}

const pressBack = () => window.dispatchEvent(new PopStateEvent('popstate'))

describe('useBackButtonClose', () => {
    beforeEach(() => {
        pushState = vi.spyOn(history, 'pushState').mockImplementation(() => {})
        back = vi.spyOn(history, 'back').mockImplementation(() => {})
    })
    afterEach(() => {
        mounted.splice(0).forEach((w) => w.unmount())
        pushState.mockRestore()
        back.mockRestore()
    })

    it('closes on Back while open and enabled', async () => {
        const { open, close } = setup({ open: true, enabled: true })
        expect(pushState).toHaveBeenCalledTimes(1)
        pressBack()
        expect(close).toHaveBeenCalledTimes(1)
        await nextTick()
        expect(open.value).toBe(false)
        // Back took the entry already: nothing more to pop.
        expect(back).not.toHaveBeenCalled()
    })

    it('pops its entry when the UI closes on its own', async () => {
        const { open, close } = setup({ open: true, enabled: true })
        open.value = false
        await nextTick()
        expect(back).toHaveBeenCalledTimes(1)
        // The popstate of that pop is its own.
        pressBack()
        expect(close).not.toHaveBeenCalled()
    })

    it('takes an entry when enabled while open, so Back closes', async () => {
        const { enabled, close } = setup({ open: true, enabled: false })
        expect(pushState).not.toHaveBeenCalled()
        enabled.value = true
        await nextTick()
        expect(pushState).toHaveBeenCalledTimes(1)
        pressBack()
        expect(close).toHaveBeenCalledTimes(1)
    })

    it('gives its entry back when disabled while open, and leaves Back alone', async () => {
        const { enabled, open, close } = setup({ open: true, enabled: true })
        enabled.value = false
        await nextTick()
        expect(back).toHaveBeenCalledTimes(1)
        pressBack()
        pressBack()
        expect(close).not.toHaveBeenCalled()
        expect(open.value).toBe(true)

        enabled.value = true
        await nextTick()
        expect(pushState).toHaveBeenCalledTimes(2)
    })
})
