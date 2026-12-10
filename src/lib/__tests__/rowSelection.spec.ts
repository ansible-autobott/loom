import { describe, it, expect } from 'vitest'
import { clickSelect, type ClickModifiers, type SelectionState } from '../rowSelection'
import type { TorrentId } from '../types'

// Rows 1 to 6, in display order.
const IDS: TorrentId[] = [1, 2, 3, 4, 5, 6]

const state = (
    selection: TorrentId[],
    anchorId: TorrentId | null = null,
    cursorId: TorrentId | null = anchorId
): SelectionState => ({ selection: new Set(selection), anchorId, cursorId })

// The result with its selection in display order, to compare as a list.
const click = (from: SelectionState, id: TorrentId, mods: ClickModifiers, ids = IDS) => {
    const next = clickSelect(from, id, mods, ids)
    return {
        selection: ids.filter((i) => next.selection.has(i)),
        anchorId: next.anchorId,
        cursorId: next.cursorId
    }
}

describe('clickSelect', () => {
    it.each<[string, SelectionState, TorrentId, ClickModifiers, TorrentId[], TorrentId | null]>([
        // name, before, clicked, modifiers, selection after, anchor after
        ['a plain click selects the row alone', state([1, 2, 5], 2), 4, {}, [4], 4],
        ['a plain click on a selected row selects it alone', state([1, 2], 1), 2, {}, [2], 2],
        ['a plain click with nothing selected', state([]), 3, {}, [3], 3],
        [
            'Ctrl adds an unselected row, and moves the anchor',
            state([1], 1),
            4,
            { ctrl: true },
            [1, 4],
            4
        ],
        [
            'Ctrl takes a selected row out, and moves the anchor',
            state([1, 4], 1),
            1,
            { ctrl: true },
            [4],
            1
        ],
        ['Ctrl takes the only selected row out', state([3], 3), 3, { ctrl: true }, [], 3],
        ['a touch tap adds an unselected row', state([2], 2), 5, { touch: true }, [2, 5], 5],
        ['a touch tap takes a selected row out', state([2, 5], 2), 2, { touch: true }, [5], 2],
        [
            'Shift selects down from the anchor, which stays',
            state([2], 2),
            5,
            { shift: true },
            [2, 3, 4, 5],
            2
        ],
        [
            'Shift selects up from the anchor, which stays',
            state([5], 5),
            2,
            { shift: true },
            [2, 3, 4, 5],
            5
        ],
        ['Shift on the anchor selects it alone', state([1, 2, 3], 2), 2, { shift: true }, [2], 2],
        [
            'Shift replaces the selection with the range',
            state([1, 6, 4], 4),
            3,
            { shift: true },
            [3, 4],
            4
        ],
        ['Shift wins over Ctrl', state([1, 6], 6), 4, { shift: true, ctrl: true }, [4, 5, 6], 6],
        [
            'Shift with no anchor selects the row alone, the new anchor',
            state([]),
            4,
            { shift: true },
            [4],
            4
        ],
        [
            'Shift whose anchor row is gone selects the row alone, the new anchor',
            state([5], 9),
            3,
            { shift: true },
            [3],
            3
        ]
    ])('%s', (_, before, id, mods, selection, anchorId) => {
        expect(click(before, id, mods)).toEqual({ selection, anchorId, cursorId: id })
    })

    it('ranges over the display order, whatever the ids', () => {
        // A re-sorted list: the anchor (2) is now below the clicked row (6).
        const ids = [3, 6, 1, 2, 5, 4]
        expect(click(state([2], 2), 6, { shift: true }, ids)).toEqual({
            selection: [6, 1, 2],
            anchorId: 2,
            cursorId: 6
        })
    })

    it('selects a Shift-clicked row alone when it is not among the rows', () => {
        expect(clickSelect(state([2], 2), 9, { shift: true }, IDS)).toEqual({
            selection: new Set([9]),
            anchorId: 9,
            cursorId: 9
        })
    })

    it('leaves the state it was given alone', () => {
        const before = state([1, 2], 1)
        clickSelect(before, 3, { ctrl: true }, IDS)
        clickSelect(before, 4, { shift: true }, IDS)
        expect(before).toEqual(state([1, 2], 1))
    })
})
