import { onScopeDispose, readonly, shallowRef } from 'vue'
import { resizedWidth } from '@/lib/columnLayout'
import type { ColumnId } from '@/lib/columns'
import { COLUMN_WIDTH_MIN } from '@/lib/config'
import { usePrefsStore } from '@/stores/prefs'

/** The width a column is drawn at while its edge is dragged, in px. */
export interface LiveWidth {
    id: ColumnId
    width: number
}

/**
 * A torrent table column's resize by its header handle. Bind `start` to the handle's pointerdown:
 * the handle captures the pointer, so the drag's moves and its release come to the handle, and
 * the drag listens there alone, never on the document. `live` is the dragged column and the width
 * it is drawn at, from its drawn width plus the drag; nothing is stored until the release, when
 * resizedWidth (lib/columnLayout) decides what the prefs keep. A cancelled drag, or one whose
 * capture is lost, stores nothing. `enabled` is the enabled columns in display order.
 */
export function useColumnResize(enabled: () => readonly { id: ColumnId }[]) {
    const prefsStore = usePrefsStore()
    const live = shallowRef<LiveWidth | null>(null)

    // The running drag: its column, its pointer, where the pointer came down, the width the column
    // was drawn at then, and the handle holding the pointer.
    let drag: {
        id: ColumnId
        pointer: number
        x: number
        width: number
        handle: HTMLElement
    } | null = null

    const widthAt = (x: number) => Math.max(COLUMN_WIDTH_MIN, drag!.width + x - drag!.x)

    // The handle sits in its column's header cell, whose drawn width the drag starts from. A drag
    // left running (its handle gone with the pointer held) ends here, storing nothing.
    function start(id: ColumnId, e: PointerEvent) {
        if (e.button !== 0) return
        end()
        const handle = e.currentTarget as HTMLElement
        const width = handle.closest('th')?.offsetWidth ?? 0
        drag = { id, pointer: e.pointerId, x: e.clientX, width, handle }
        handle.setPointerCapture(e.pointerId)
        handle.addEventListener('pointermove', onMove)
        handle.addEventListener('pointerup', onRelease)
        handle.addEventListener('pointercancel', onCancel)
        handle.addEventListener('lostpointercapture', onCancel)
        live.value = { id, width }
    }

    // The drag's listeners live only while it runs; a second pointer's events are not its own.
    const ours = (e: PointerEvent) => e.pointerId === drag?.pointer

    function onMove(e: PointerEvent) {
        if (ours(e)) live.value = { id: drag!.id, width: widthAt(e.clientX) }
    }

    function onCancel(e: PointerEvent) {
        if (ours(e)) end()
    }

    // The column is drawn at its live width once dropped. Only a changed stored width is written.
    function onRelease(e: PointerEvent) {
        if (!ours(e)) return
        const { id, x } = drag!
        const drawn = widthAt(e.clientX)
        end()
        const columns = prefsStore.prefs.columns
        const stored = columns.find((c) => c.id === id)
        if (!stored) return
        const shown = enabled()
        const result = resizedWidth({
            id,
            delta: e.clientX - x,
            drawn,
            stored: stored.width,
            lastId: shown[shown.length - 1].id,
            nameFills: prefsStore.prefs.nameFills
        })
        if (!result || (result.width === stored.width && !result.stopNameFill)) return
        if (result.stopNameFill) prefsStore.set('nameFills', false)
        prefsStore.set(
            'columns',
            columns.map((c) => (c === stored ? { ...c, width: result.width } : c))
        )
    }

    function end() {
        if (!drag) return
        const { handle, pointer } = drag
        drag = null
        handle.removeEventListener('pointermove', onMove)
        handle.removeEventListener('pointerup', onRelease)
        handle.removeEventListener('pointercancel', onCancel)
        handle.removeEventListener('lostpointercapture', onCancel)
        if (handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer)
        live.value = null
    }

    // The table goes mid-drag: the drag ends with it.
    onScopeDispose(end)

    // cancel ends a running drag, storing nothing.
    return { live: readonly(live), start, cancel: end }
}
