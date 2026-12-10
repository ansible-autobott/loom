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

export interface KeyModifiers {
    // Ctrl, or Meta on a Mac.
    ctrl?: boolean
    shift?: boolean
}

export interface KeyContext {
    // The rows in display order, drawn or not.
    ids: readonly TorrentId[]
    // How many rows PageUp and PageDown move: the fully visible rows minus one. Below 1 counts as 1.
    pageSize: number
}

// The selection after a key press on the grid, or null for a key it does not handle (Left, Right,
// Enter, Escape, Tab, Ctrl+Shift+A, ...), which the caller lets pass. `key` is the KeyboardEvent key;
// 'a' or 'A' with Ctrl and without Shift is Ctrl+A.
// - Up, Down, Home, End, PageUp and PageDown move the cursor and select its row alone, which
//   becomes the anchor. With no cursor among the rows, Up, Down and the pages go to the first row.
// - With Shift they select the rows from the anchor to the new cursor row instead, as a Shift+click.
// - Ctrl changes nothing on these keys: Ctrl+Down is Down, Ctrl+Shift+End is Shift+End. A scattered
//   selection is built with Ctrl+click or Ctrl+Space.
// - Space acts on the cursor row as a click: alone, Shift extends from the anchor, Ctrl toggles the
//   row and makes it the anchor.
// - Ctrl+A selects every row; the anchor and the cursor stay. Ctrl+Shift+A is the browser's (tab
//   search in Chrome, the add-ons manager in Firefox), so it is not handled.
// A key with no row to act on (no rows, or Space with no cursor) leaves the state as it is.
export function keySelect(
    state: SelectionState,
    key: string,
    { ctrl = false, shift = false }: KeyModifiers,
    { ids, pageSize }: KeyContext
): SelectionState | null {
    if (key === ' ') {
        if (state.cursorId === null || !ids.includes(state.cursorId)) return state
        return clickSelect(state, state.cursorId, { ctrl, shift }, ids)
    }
    if (key === 'a' || key === 'A') {
        if (!ctrl || shift) return null
        return { selection: new Set(ids), anchorId: state.anchorId, cursorId: state.cursorId }
    }
    const to = moveTarget(key, state.cursorId, ids, Math.max(1, pageSize))
    if (to === undefined) return null
    if (to === null) return state
    return clickSelect(state, to, { shift }, ids)
}

// The row a move key goes to: null when there is no row, undefined when the key is not a move.
function moveTarget(
    key: string,
    cursorId: TorrentId | null,
    ids: readonly TorrentId[],
    page: number
): TorrentId | null | undefined {
    const at = cursorId === null ? -1 : ids.indexOf(cursorId)
    const last = ids.length - 1
    let index: number
    switch (key) {
        case 'ArrowDown':
            index = at < 0 ? 0 : at + 1
            break
        case 'ArrowUp':
            index = at < 0 ? 0 : at - 1
            break
        case 'PageDown':
            index = at < 0 ? 0 : at + page
            break
        case 'PageUp':
            index = at < 0 ? 0 : at - page
            break
        case 'Home':
            index = 0
            break
        case 'End':
            index = last
            break
        default:
            return undefined
    }
    return last < 0 ? null : ids[Math.min(Math.max(index, 0), last)]
}
