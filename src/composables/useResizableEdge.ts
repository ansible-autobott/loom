import { onScopeDispose, readonly, ref } from 'vue'

/** A box's resizable edge: where its width lives, its limits and the side the edge is on. */
export interface ResizableEdge {
    // The side of the box the edge is on. A right edge widens the box as it moves right, a left
    // edge as it moves left.
    side: 'left' | 'right'
    min: number
    max: number
    // What an arrow key moves the edge by.
    step: number
    // The width drawn, which a narrow window can draw short of the stored one.
    drawn: () => number
    stored: () => number
    // Sets the stored width (clamped by the owner); `save` keeps it.
    set: (px: number) => void
    save: () => void
    // A drag starts or ends.
    onResizing?: (active: boolean) => void
}

/**
 * Drag and key handling for a resize handle (a `role="separator"` on a box's edge): bind
 * `startResize` to its pointerdown and `onKey` to its keydown; `dragging` is on while this handle
 * is dragged (`onResizing` tells the page). A drag sets the width a pixel at a
 * time and saves once, at its end; each key press is kept. A press or a drag that leaves the drawn
 * width as it was (a narrow window draws the box short of the width asked for) puts the stored
 * width back and saves nothing: a widening no one could see must not change the width chosen.
 */
export function useResizableEdge(edge: ResizableEdge) {
    const dir = edge.side === 'right' ? 1 : -1

    // Where a drag began: its pointer, the x, the width drawn and the width stored then. Only that
    // pointer's moves and release are the drag's. The edge moves from where it is drawn.
    let from: { pointer: number; x: number; width: number; kept: number } | null = null
    const dragging = ref(false)

    function startResize(e: PointerEvent) {
        if (e.button !== 0) return
        from = { pointer: e.pointerId, x: e.clientX, width: edge.drawn(), kept: edge.stored() }
        dragging.value = true
        edge.onResizing?.(true)
        window.addEventListener('pointermove', onMove)
        window.addEventListener('pointerup', onRelease)
        window.addEventListener('pointercancel', onRelease)
    }

    // A move with no button down is a release the window did not hear (outside the browser). A
    // move that has not left the start column moves no edge, and leaves the stored width as it is.
    function onMove(e: PointerEvent) {
        if (!from || e.pointerId !== from.pointer) return
        if (e.buttons === 0) {
            endResize()
            return
        }
        if (e.clientX === from.x && edge.stored() === from.kept) return
        edge.set(from.width + dir * (e.clientX - from.x))
    }

    function onRelease(e: PointerEvent) {
        if (from && e.pointerId === from.pointer) endResize()
    }

    function stopListening() {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onRelease)
        window.removeEventListener('pointercancel', onRelease)
    }

    // A changed stored width is kept if the drawn one moved off `drawn`, and `kept` is put back if it
    // did not. A press that moved nothing keeps nothing, so a device whose user never chose a width
    // keeps none.
    function settle(drawn: number, kept: number) {
        if (edge.stored() === kept) return
        if (edge.drawn() === drawn) edge.set(kept)
        else edge.save()
    }

    function endResize() {
        if (!from) return
        const { width, kept } = from
        from = null
        stopListening()
        dragging.value = false
        edge.onResizing?.(false)
        settle(width, kept)
    }

    // The handle can go mid-drag (the box closes): the drag ends there, as a release would.
    onScopeDispose(endResize)

    // Arrows move the edge by a step, Home and End to the limits; each press is kept. A key held
    // with Ctrl, Alt or Meta is the browser's (Alt+← is Back).
    function onKey(e: KeyboardEvent) {
        if (e.ctrlKey || e.altKey || e.metaKey) return
        let width: number
        switch (e.key) {
            case 'ArrowLeft':
                width = edge.drawn() - dir * edge.step
                break
            case 'ArrowRight':
                width = edge.drawn() + dir * edge.step
                break
            case 'Home':
                width = edge.min
                break
            case 'End':
                width = edge.max
                break
            default:
                return
        }
        e.preventDefault()
        const drawn = edge.drawn()
        const kept = edge.stored()
        edge.set(width)
        settle(drawn, kept)
    }

    return { startResize, onKey, dragging: readonly(dragging) }
}
