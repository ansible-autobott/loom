import { describe, it, expect } from 'vitest'
import { effectScope, ref } from 'vue'
import { useResizableEdge, type ResizableEdge } from '@/composables/useResizableEdge'

function pointer(type: string, init: { clientX: number; buttons?: number; pointerId?: number }) {
    return new PointerEvent(type, { pointerId: 1, button: 0, buttons: 1, ...init })
}

function key(name: string, init: KeyboardEventInit = {}) {
    return new KeyboardEvent('keydown', { key: name, cancelable: true, ...init })
}

// A box 400px wide whose edge is on its left, as the detail panel's is: a drag to the left and
// ArrowLeft widen it.
function leftEdge(overrides: Partial<ResizableEdge> = {}) {
    const stored = ref(400)
    const saved: number[] = []
    const resizing: boolean[] = []
    const scope = effectScope()
    const edge = scope.run(() =>
        useResizableEdge({
            side: 'left',
            min: 300,
            max: 700,
            step: 16,
            drawn: () => stored.value,
            stored: () => stored.value,
            set: (px) => (stored.value = Math.min(700, Math.max(300, px))),
            save: () => saved.push(stored.value),
            onResizing: (active) => resizing.push(active),
            ...overrides
        })
    )!
    return { edge, stored, saved, resizing, scope }
}

describe('useResizableEdge', () => {
    it('widens a left edge on a drag to the left and saves once, on release', () => {
        const { edge, stored, saved, resizing } = leftEdge()
        edge.startResize(pointer('pointerdown', { clientX: 1000 }))
        expect(resizing).toEqual([true])

        window.dispatchEvent(pointer('pointermove', { clientX: 950 }))
        expect(stored.value).toBe(450)
        window.dispatchEvent(pointer('pointermove', { clientX: 1020 }))
        expect(stored.value).toBe(380)
        expect(saved).toEqual([])

        window.dispatchEvent(pointer('pointerup', { clientX: 1020, buttons: 0 }))
        expect(saved).toEqual([380])
        expect(resizing).toEqual([true, false])

        // The drag is over: later moves do nothing.
        window.dispatchEvent(pointer('pointermove', { clientX: 900 }))
        expect(stored.value).toBe(380)
    })

    it('saves nothing for a press that does not move the edge', () => {
        const { edge, saved, resizing } = leftEdge()
        edge.startResize(pointer('pointerdown', { clientX: 1000 }))
        window.dispatchEvent(pointer('pointermove', { clientX: 1000 }))
        window.dispatchEvent(pointer('pointerup', { clientX: 1000, buttons: 0 }))
        expect(saved).toEqual([])
        expect(resizing).toEqual([true, false])
    })

    it('ignores other buttons and other pointers', () => {
        const { edge, stored, resizing } = leftEdge()
        edge.startResize(new PointerEvent('pointerdown', { pointerId: 1, button: 2, clientX: 0 }))
        expect(resizing).toEqual([])

        edge.startResize(pointer('pointerdown', { clientX: 1000 }))
        window.dispatchEvent(pointer('pointermove', { clientX: 900, pointerId: 2 }))
        expect(stored.value).toBe(400)
    })

    it('ends a drag whose release the window did not hear', () => {
        const { edge, stored, saved, resizing } = leftEdge()
        edge.startResize(pointer('pointerdown', { clientX: 1000 }))
        window.dispatchEvent(pointer('pointermove', { clientX: 950 }))
        window.dispatchEvent(pointer('pointermove', { clientX: 900, buttons: 0 }))
        expect(stored.value).toBe(450)
        expect(saved).toEqual([450])
        expect(resizing).toEqual([true, false])
    })

    it('moves a left edge with the keys and keeps each press', () => {
        const { edge, stored, saved } = leftEdge()
        const left = key('ArrowLeft')
        edge.onKey(left)
        expect(left.defaultPrevented).toBe(true)
        expect(stored.value).toBe(416)
        edge.onKey(key('ArrowRight'))
        edge.onKey(key('ArrowRight'))
        expect(stored.value).toBe(384)

        edge.onKey(key('End'))
        expect(stored.value).toBe(700)
        edge.onKey(key('Home'))
        expect(stored.value).toBe(300)
        expect(saved).toEqual([416, 400, 384, 700, 300])

        // A key held with a modifier is the browser's, and other keys are not the edge's.
        const back = key('ArrowLeft', { altKey: true })
        edge.onKey(back)
        edge.onKey(key('Tab'))
        expect(back.defaultPrevented).toBe(false)
        expect(stored.value).toBe(300)
    })

    it('moves a right edge the other way', () => {
        const { edge, stored } = leftEdge({ side: 'right' })
        edge.onKey(key('ArrowRight'))
        expect(stored.value).toBe(416)
        edge.startResize(pointer('pointerdown', { clientX: 400 }))
        window.dispatchEvent(pointer('pointermove', { clientX: 450 }))
        expect(stored.value).toBe(466)
    })

    it('ends a drag when its scope goes', () => {
        const { edge, stored, saved, resizing, scope } = leftEdge()
        edge.startResize(pointer('pointerdown', { clientX: 1000 }))
        window.dispatchEvent(pointer('pointermove', { clientX: 950 }))
        scope.stop()
        expect(resizing).toEqual([true, false])
        expect(saved).toEqual([450])

        window.dispatchEvent(pointer('pointermove', { clientX: 900 }))
        expect(stored.value).toBe(450)
    })
})
