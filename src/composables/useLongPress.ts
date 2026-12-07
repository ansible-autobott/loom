import { onScopeDispose } from 'vue'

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
    // Set once the press has fired, until the click that ends it.
    let fired = false

    function cancel() {
        clearTimeout(timer)
        timer = undefined
    }

    function onTouchstart(e: TouchEvent) {
        cancel()
        fired = false
        touching = true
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

    function onTouchend() {
        cancel()
        touching = false
    }

    // Some browsers end a long press with a click; it must not count as a tap too.
    function onClickCapture(e: MouseEvent) {
        if (!fired) return
        fired = false
        e.stopPropagation()
        e.preventDefault()
    }

    // Android raises its own context menu on a long press; the timer above is the one source.
    function onContextmenuCapture(e: MouseEvent) {
        if (!touching && !fired) return
        e.stopPropagation()
        e.preventDefault()
    }

    onScopeDispose(cancel)

    return { onTouchstart, onTouchmove, onTouchend, onClickCapture, onContextmenuCapture }
}
