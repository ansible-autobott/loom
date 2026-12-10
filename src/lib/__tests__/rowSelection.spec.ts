import { describe, it, expect } from 'vitest'
import {
    clickSelect,
    keySelect,
    type ClickModifiers,
    type KeyModifiers,
    type SelectionState
} from '../rowSelection'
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

// The result of a key press with its selection in display order, or null for a key it leaves alone.
const press = (
    from: SelectionState,
    key: string,
    mods: KeyModifiers = {},
    { ids = IDS, pageSize = 2 }: { ids?: TorrentId[]; pageSize?: number } = {}
) => {
    const next = keySelect(from, key, mods, { ids, pageSize })
    if (next === null) return null
    return {
        selection: ids.filter((i) => next.selection.has(i)),
        anchorId: next.anchorId,
        cursorId: next.cursorId
    }
}

type KeyCase = [
    string,
    SelectionState,
    string,
    KeyModifiers,
    TorrentId[],
    TorrentId | null,
    TorrentId | null
]

describe('keySelect', () => {
    // A page is 2 rows here.
    it.each<KeyCase>([
        // name, before, key, modifiers, selection after, anchor after, cursor after
        ['Down selects the next row alone', state([1, 2, 3], 1, 3), 'ArrowDown', {}, [4], 4, 4],
        ['Up selects the row above alone', state([3], 3), 'ArrowUp', {}, [2], 2, 2],
        ['Down on the last row keeps it, alone', state([5, 6], 5, 6), 'ArrowDown', {}, [6], 6, 6],
        ['Up on the first row keeps it, alone', state([1, 2], 2, 1), 'ArrowUp', {}, [1], 1, 1],
        ['Home selects the first row alone', state([4], 4), 'Home', {}, [1], 1, 1],
        ['End selects the last row alone', state([2], 2), 'End', {}, [6], 6, 6],
        ['PageDown moves a page down', state([2], 2), 'PageDown', {}, [4], 4, 4],
        ['PageUp moves a page up', state([5], 5), 'PageUp', {}, [3], 3, 3],
        ['PageDown stops on the last row', state([5], 5), 'PageDown', {}, [6], 6, 6],
        ['PageUp stops on the first row', state([2], 2), 'PageUp', {}, [1], 1, 1],
        ['an unselected cursor moves and selects', state([5], 5, 2), 'ArrowDown', {}, [3], 3, 3],
        [
            'Shift+Down extends from the anchor',
            state([2, 3], 2, 3),
            'ArrowDown',
            { shift: true },
            [2, 3, 4],
            2,
            4
        ],
        [
            'Shift+Up past the anchor turns the range round',
            state([2], 2, 2),
            'ArrowUp',
            { shift: true },
            [1, 2],
            2,
            1
        ],
        [
            'Shift+Up back to the anchor selects it alone',
            state([2, 3], 2, 3),
            'ArrowUp',
            { shift: true },
            [2],
            2,
            2
        ],
        [
            'Shift+Home extends to the first row',
            state([4], 4),
            'Home',
            { shift: true },
            [1, 2, 3, 4],
            4,
            1
        ],
        [
            'Shift+End extends to the last row',
            state([4], 4),
            'End',
            { shift: true },
            [4, 5, 6],
            4,
            6
        ],
        [
            'Shift+PageDown extends a page',
            state([1], 1),
            'PageDown',
            { shift: true },
            [1, 2, 3],
            1,
            3
        ],
        ['Shift+PageUp extends a page', state([6], 6), 'PageUp', { shift: true }, [4, 5, 6], 6, 4],
        [
            'Shift replaces a scattered selection with the range',
            state([1, 3, 6], 3),
            'ArrowDown',
            { shift: true },
            [3, 4],
            3,
            4
        ],
        [
            'Shift whose anchor row is gone selects the target alone, the new anchor',
            state([3], 9, 3),
            'ArrowDown',
            { shift: true },
            [4],
            4,
            4
        ],
        [
            'Shift with no anchor selects the target alone, the new anchor',
            state([], null, 3),
            'End',
            { shift: true },
            [6],
            6,
            6
        ],
        ['Ctrl+Down acts as Down', state([1, 3], 1, 3), 'ArrowDown', { ctrl: true }, [4], 4, 4],
        ['Ctrl+Up acts as Up', state([3], 3), 'ArrowUp', { ctrl: true }, [2], 2, 2],
        ['Ctrl+Home acts as Home', state([3], 3), 'Home', { ctrl: true }, [1], 1, 1],
        ['Ctrl+End acts as End', state([3], 3), 'End', { ctrl: true }, [6], 6, 6],
        [
            'Ctrl+Shift+Down acts as Shift+Down',
            state([2], 2),
            'ArrowDown',
            { ctrl: true, shift: true },
            [2, 3],
            2,
            3
        ],
        [
            'Ctrl+Shift+Home acts as Shift+Home',
            state([3], 3),
            'Home',
            { ctrl: true, shift: true },
            [1, 2, 3],
            3,
            1
        ],
        [
            'Ctrl+Shift+End acts as Shift+End',
            state([3], 3),
            'End',
            { ctrl: true, shift: true },
            [3, 4, 5, 6],
            3,
            6
        ],
        ['Space selects the cursor row alone', state([1, 2], 1, 4), ' ', {}, [4], 4, 4],
        [
            'Shift+Space extends from the anchor to the cursor',
            state([2], 2, 5),
            ' ',
            { shift: true },
            [2, 3, 4, 5],
            2,
            5
        ],
        [
            'Ctrl+Space adds the cursor row, and moves the anchor',
            state([1], 1, 4),
            ' ',
            { ctrl: true },
            [1, 4],
            4,
            4
        ],
        [
            'Ctrl+Space takes the cursor row out, and moves the anchor',
            state([1, 4], 1, 4),
            ' ',
            { ctrl: true },
            [1],
            4,
            4
        ],
        [
            'Ctrl+A selects every row, the anchor and cursor stay',
            state([2], 2, 3),
            'a',
            { ctrl: true },
            [1, 2, 3, 4, 5, 6],
            2,
            3
        ],
        [
            'Ctrl+A with Caps Lock selects every row',
            state([], null, null),
            'A',
            { ctrl: true },
            [1, 2, 3, 4, 5, 6],
            null,
            null
        ]
    ])('%s', (_, before, key, mods, selection, anchorId, cursorId) => {
        expect(press(before, key, mods)).toEqual({ selection, anchorId, cursorId })
    })

    it.each<[string, string, KeyModifiers]>([
        ['Left', 'ArrowLeft', {}],
        ['Right', 'ArrowRight', {}],
        ['Escape', 'Escape', {}],
        ['Enter', 'Enter', {}],
        ['Tab', 'Tab', {}],
        ['Delete', 'Delete', {}],
        ['A without Ctrl', 'a', {}],
        ['Shift+A without Ctrl', 'A', { shift: true }],
        // The browser's shortcut: tab search in Chrome, the add-ons manager in Firefox.
        ['Ctrl+Shift+A', 'A', { ctrl: true, shift: true }],
        ['Ctrl+Shift+A with Caps Lock', 'a', { ctrl: true, shift: true }]
    ])('leaves %s to the caller', (_, key, mods) => {
        expect(press(state([2], 2), key, mods)).toBeNull()
    })

    it('selects every id, drawn or not', () => {
        const ids = Array.from({ length: 2000 }, (_, i) => i + 1)
        expect(
            keySelect(state([7], 7), 'a', { ctrl: true }, { ids, pageSize: 20 })?.selection
        ).toEqual(new Set(ids))
    })

    it('moves and ranges over the display order, whatever the ids', () => {
        // A re-sorted list: the anchor (2) is now below the cursor (6).
        const ids = [3, 6, 1, 2, 5, 4]
        expect(press(state([6, 1, 2], 2, 6), 'ArrowDown', {}, { ids })).toEqual({
            selection: [1],
            anchorId: 1,
            cursorId: 1
        })
        expect(press(state([2], 2, 2), 'ArrowUp', { shift: true }, { ids })).toEqual({
            selection: [1, 2],
            anchorId: 2,
            cursorId: 1
        })
        expect(press(state([2], 2, 2), 'Home', { shift: true }, { ids })).toEqual({
            selection: [3, 6, 1, 2],
            anchorId: 2,
            cursorId: 3
        })
    })

    it.each([
        ['a page of 1', 1, 3],
        ['a page of 4', 4, 6],
        ['a page below 1, taken as 1', 0, 3]
    ])('PageDown moves by %s', (_, pageSize, cursorId) => {
        expect(press(state([2], 2), 'PageDown', {}, { pageSize })?.cursorId).toBe(cursorId)
    })

    it.each(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'])(
        '%s with no cursor among the rows selects the first row',
        (key) => {
            expect(press(state([9], 9, 9), key)).toEqual({
                selection: [1],
                anchorId: 1,
                cursorId: 1
            })
            expect(press(state([], null, null), key)).toEqual({
                selection: [1],
                anchorId: 1,
                cursorId: 1
            })
        }
    )

    it('Home and End need no cursor', () => {
        expect(press(state([], null, null), 'End')).toEqual({
            selection: [6],
            anchorId: 6,
            cursorId: 6
        })
    })

    it.each<[string, KeyModifiers]>([
        ['Space', {}],
        ['Shift+Space', { shift: true }],
        ['Ctrl+Space', { ctrl: true }]
    ])('%s with no cursor among the rows changes nothing', (_, mods) => {
        const before = state([2], 2, 9)
        expect(keySelect(before, ' ', mods, { ids: IDS, pageSize: 2 })).toEqual(before)
    })

    it.each(['ArrowDown', 'Home', 'End', 'PageUp', ' '])(
        '%s with no rows changes nothing',
        (key) => {
            const before = state([], null, null)
            expect(keySelect(before, key, {}, { ids: [], pageSize: 2 })).toEqual(before)
        }
    )

    it('Ctrl+A with no rows selects none', () => {
        expect(press(state([3], 3), 'a', { ctrl: true }, { ids: [] })).toEqual({
            selection: [],
            anchorId: 3,
            cursorId: 3
        })
    })

    it('leaves the state it was given alone', () => {
        const before = state([1, 2], 1, 2)
        keySelect(before, 'ArrowDown', { shift: true }, { ids: IDS, pageSize: 2 })
        keySelect(before, ' ', { ctrl: true }, { ids: IDS, pageSize: 2 })
        keySelect(before, 'a', { ctrl: true }, { ids: IDS, pageSize: 2 })
        expect(before).toEqual(state([1, 2], 1, 2))
    })
})
