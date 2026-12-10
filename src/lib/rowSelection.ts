import type { TorrentId } from './types'

// The torrent grid's selection rules, by row id: every poll may re-sort the rows, so an index
// would point at another torrent after it.

export interface SelectionState {
    selection: ReadonlySet<TorrentId>
    // The row a Shift range runs from: the last row clicked, plain or with Ctrl.
    anchorId: TorrentId | null
    // The keyboard cursor's row.
    cursorId: TorrentId | null
}

export interface ClickModifiers {
    // Ctrl, or Meta on a Mac.
    ctrl?: boolean
    shift?: boolean
    // A tap of a finger, in the desktop layout.
    touch?: boolean
}

// The selection after a click of the row `id`; `ids` are the rows in display order. The clicked
// row becomes the cursor.
// - A plain click selects the row alone, and makes it the anchor.
// - Ctrl (or Meta) toggles the row in or out, and makes it the anchor, as Explorer does.
// - A tap toggles too: on a touch screen it is the only way to select more than one row.
// - Shift selects the rows from the anchor to this one, in display order, in place of the
//   selection; the anchor stays. With no anchor among the rows, it selects this row alone and makes
//   it the anchor.
export function clickSelect(
    state: SelectionState,
    id: TorrentId,
    { ctrl = false, shift = false, touch = false }: ClickModifiers,
    ids: readonly TorrentId[]
): SelectionState {
    if (shift) {
        const from = state.anchorId === null ? -1 : ids.indexOf(state.anchorId)
        const to = ids.indexOf(id)
        if (from < 0 || to < 0) return alone(id)
        const range = ids.slice(Math.min(from, to), Math.max(from, to) + 1)
        return { selection: new Set(range), anchorId: state.anchorId, cursorId: id }
    }
    if (ctrl || touch) {
        const selection = new Set(state.selection)
        if (!selection.delete(id)) selection.add(id)
        return { selection, anchorId: id, cursorId: id }
    }
    return alone(id)
}

// The row selected alone: the anchor and the cursor.
function alone(id: TorrentId): SelectionState {
    return { selection: new Set([id]), anchorId: id, cursorId: id }
}
