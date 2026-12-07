import { onScopeDispose } from 'vue'

// How long after the finger lifts a fired press still swallows its trailing click, in ms.
const FIRED_GRACE = 700

export interface LongPressOptions {
    /** How long the finger must rest, in ms. */
    delay?: number
    /** How far the finger may wander, in px, before the press no longer counts. */
    tolerance?: number
}

export interface LongPressHandlers {
    onTouchstart: (e: TouchEvent) => void
    onTouchmove: (e: TouchEvent) => void
    /** Also for touchcancel. */
    onTouchend: () => void
    /** Bind in the capture phase (`@click.capture`). */
    onClickCapture: (e: MouseEvent) => void
    /** Bind in the capture phase (`@contextmenu.capture`). */
    onContextmenuCapture: (e: MouseEvent) => void
}

/**
 * Calls `onLongPress` with the touchstart event once a single finger has rested on the element
 * for `delay` ms without moving more than `tolerance` px. Bind the returned handlers on the
 * element that should answer to the press.
 */
export function useLongPress(
    onLongPress: (event: TouchEvent) => void,
    { delay = 500, tolerance = 10 }: LongPressOptions = {}
): LongPressHandlers {
    let timer: ReturnType<typeof setTimeout> | undefined
    let startX = 0
    let startY = 0
    let touching = false
    // Set once the press has fired, until the click that ends it. Many browsers send no such
    // click, so it also lapses a while after the finger lifts, and a mouse is left alone again.
    let fired = false
    let firedExpiry: ReturnType<typeof setTimeout> | undefined
    // Where the finger came down: its touchend goes there even once the element has left the
    // page (a row a poll removed), when it no longer bubbles to the bound element.
    let pressed: EventTarget | null = null

    function cancel() {
        clearTimeout(timer)
        timer = undefined
    }

    function clearFired() {
        clearTimeout(firedExpiry)
        firedExpiry = undefined
        fired = false
    }

    function onTouchstart(e: TouchEvent) {
        cancel()
        clearFired()
        touching = true
        pressed?.removeEventListener('touchend', onTouchend)
        pressed?.removeEventListener('touchcancel', onTouchend)
        pressed = e.target
        pressed?.addEventListener('touchend', onTouchend)
        pressed?.addEventListener('touchcancel', onTouchend)
        if (e.touches.length !== 1) return
        startX = e.touches[0].clientX
        startY = e.touches[0].clientY
        timer = setTimeout(() => {
            timer = undefined
            fired = true
            onLongPress(e)
        }, delay)
    }

    function onTouchmove(e: TouchEvent) {
        if (timer === undefined) return
        const t = e.touches[0]
        if (!t || Math.hypot(t.clientX - startX, t.clientY - startY) > tolerance) cancel()
    }

    // Bound on the element and on the touch's own target: whichever comes second does nothing.
    function onTouchend() {
        cancel()
        touching = false
        pressed?.removeEventListener('touchend', onTouchend)
        pressed?.removeEventListener('touchcancel', onTouchend)
        pressed = null
        if (fired && firedExpiry === undefined) firedExpiry = setTimeout(clearFired, FIRED_GRACE)
    }

    // Some browsers end a long press with a click; it must not count as a tap too.
    function onClickCapture(e: MouseEvent) {
        if (!fired) return
        clearFired()
        e.stopPropagation()
        e.preventDefault()
    }

    // Android raises its own context menu on a long press; the timer above is the one source.
    // Once the finger is up, only one is swallowed.
    function onContextmenuCapture(e: MouseEvent) {
        if (!touching && !fired) return
        if (!touching) clearFired()
        e.stopPropagation()
        e.preventDefault()
    }

    onScopeDispose(() => {
        cancel()
        clearFired()
        onTouchend()
    })

    return { onTouchstart, onTouchmove, onTouchend, onClickCapture, onContextmenuCapture }
}
