import { describe, it, expect } from 'vitest'
import {
    ROW_HEIGHT,
    ROW_HEIGHT_STACKED,
    fillerColumn,
    reorderColumns,
    resizedWidth,
    tableMinWidth,
    type ResizeInput,
    type ResizeResult
} from '../columnLayout'
import type { ColumnId } from '../columns'
import { COLUMN_WIDTH_MAX, COLUMN_WIDTH_MIN, type ColumnPref } from '../config'

const col = (id: ColumnId, width: number, enabled = true): ColumnPref => ({ id, width, enabled })
const ids = (columns: ColumnPref[]) => columns.map((c) => c.id)

describe('row heights', () => {
    it('are 32 px, and 64 px stacked', () => {
        expect([ROW_HEIGHT, ROW_HEIGHT_STACKED]).toEqual([32, 64])
    })
})

// The stored widths are the narrowest each column is drawn. One column, drawn without a width,
// takes the spare width: Name, or the last enabled column once a Name drag turned that off.
describe('fillerColumn', () => {
    const enabled = [col('name', 300), col('eta', 100), col('ratio', 80)]

    it.each([
        ['Name while Name fills', true, enabled, 'name'],
        ['the last column when Name does not fill', false, enabled, 'ratio'],
        ['Name when Name is the last column', false, [col('eta', 100), col('name', 300)], 'name'],
        ['Name when it fills from the last slot', true, [col('eta', 100), col('name', 300)], 'name']
    ] as const)('is %s', (_, nameFills, columns, filler) => {
        expect(fillerColumn(nameFills, columns)).toBe(filler)
    })
})

describe('tableMinWidth', () => {
    const enabled = [col('name', 300), col('eta', 100), col('ratio', 80)]

    it('is the sum of the stored widths', () => {
        expect(tableMinWidth(enabled)).toBe(480)
    })

    it('counts a live drag width in place of the stored one', () => {
        expect(tableMinWidth(enabled, { id: 'eta', width: 160 })).toBe(540)
    })

    it('ignores a live width of a column not drawn', () => {
        expect(tableMinWidth(enabled, { id: 'hash', width: 500 })).toBe(480)
    })

    it('is 0 with no columns', () => {
        expect(tableMinWidth([])).toBe(0)
    })
})

describe('reorderColumns', () => {
    const PREFS = [
        col('name', 300),
        col('hash', 100, false),
        col('progress', 200),
        col('eta', 80),
        col('ratio', 80)
    ]

    // The indexes count the enabled columns only, as the header draws them.
    it.each([
        ['Name dropped after ETA', 0, 2, ['progress', 'hash', 'eta', 'name', 'ratio']],
        ['Ratio dropped first', 3, 0, ['ratio', 'hash', 'name', 'progress', 'eta']],
        ['ETA dropped last', 2, 3, ['name', 'hash', 'progress', 'ratio', 'eta']],
        ['a drop where it started', 1, 1, ['name', 'hash', 'progress', 'eta', 'ratio']]
    ] as const)('orders the enabled columns after %s', (_, from, to, order) => {
        expect(ids(reorderColumns(PREFS, from, to))).toEqual(order)
    })

    it('keeps a hidden column in its slot, and every width and enabled flag', () => {
        const next = reorderColumns(PREFS, 0, 2)
        expect(next[1]).toBe(PREFS[1])
        expect(next).toEqual([PREFS[2], PREFS[1], PREFS[3], PREFS[0], PREFS[4]])
    })

    it('leaves the given prefs alone', () => {
        const before = [...PREFS]
        reorderColumns(PREFS, 0, 3)
        expect(PREFS).toEqual(before)
    })
})

// One resize: the column dragged, the drag in px (+ widens), its width drawn once dropped, its
// stored width, the last enabled column, and nameFills. The other columns are never stored.
describe('resizedWidth', () => {
    const resize = (
        id: ColumnId,
        delta: number,
        drawn: number,
        stored: number,
        lastId: ColumnId = 'ratio',
        nameFills = true
    ): ResizeInput => ({ id, delta, drawn, stored, lastId, nameFills })
    const store = (width: number, stopNameFill = false): ResizeResult => ({ width, stopNameFill })

    it.each<[string, ResizeInput, ResizeResult | null]>([
        [
            'a widened column, at its stored width plus the drag',
            resize('eta', 80, 180, 100),
            store(180)
        ],
        [
            'a column widened by a fraction of a pixel, rounded',
            resize('eta', 30.5, 131, 100),
            store(131)
        ],
        ['a narrowed column, at its drawn width', resize('ratio', -20, 60, 80), store(60)],
        [
            'a narrowed column drawn at a fraction, rounded',
            resize('eta', -10, 89.6, 100),
            store(90)
        ],
        [
            'a drag back to where it started, at its stored width',
            resize('eta', 0, 100, 100),
            store(100)
        ],

        // LOOM-97: a drag of the filling Name keeps it where it was dropped. It stores what is
        // drawn, either way, and the last column takes the spare width from then on.
        [
            'a widened Name drawn at its stored width, plus the drag',
            resize('name', 20, 320, 300),
            store(320, true)
        ],
        [
            'a narrowed filling Name, at its drawn width',
            resize('name', -100, 800, 300),
            store(800, true)
        ],
        [
            'a widened filling Name, at its drawn width',
            resize('name', 50, 950, 300),
            store(950, true)
        ],
        // A click on the resizer reports a drag of 0: it must not lock the spare width into Name.
        ['nothing for a click on a filling Name', resize('name', 0, 920, 300), null],

        // LOOM-104: a filling Name drawn wider than the widest width. Storing that widest width
        // would shrink Name on a widening drag, so the drag is ignored; narrowed, it stores the
        // widest width.
        [
            'nothing for a widened Name drawn past the widest width',
            resize('name', 50, COLUMN_WIDTH_MAX + 250, 300),
            null
        ],
        [
            'the widest width for a narrowed Name drawn past it',
            resize('name', -50, COLUMN_WIDTH_MAX + 150, 300),
            store(COLUMN_WIDTH_MAX, true)
        ],

        // LOOM-77: the stretched last column is drawn with the spare width in it. Storing what is
        // drawn would lock that spare into its narrowest width; the stored width plus the drag
        // would draw it no wider.
        [
            'nothing for a widened stretched last column',
            resize('ratio', 20, 920, 80, 'ratio', false),
            null
        ],
        [
            'nothing for a widened last column still stretched',
            resize('ratio', 50, 550, 80, 'ratio', false),
            null
        ],
        [
            'the stored width of a narrowed last column still drawn wider',
            resize('ratio', -100, 800, 80, 'ratio', false),
            store(80)
        ],
        [
            'the stored width of a narrowed Name moved last',
            resize('name', -100, 800, 300, 'name', false),
            store(300)
        ],

        // Moved last, a filling Name has no column to hand the spare width to: it follows the
        // stretched last column's rules, and keeps filling.
        [
            'the stored width of a narrowed filling Name moved last',
            resize('name', -100, 800, 300, 'name'),
            store(300)
        ],
        [
            'nothing for a widened filling Name moved last',
            resize('name', 50, 950, 300, 'name'),
            null
        ],

        // The limits.
        [
            'the narrowest width for a drag past it',
            resize('eta', -70, 30, 100),
            store(COLUMN_WIDTH_MIN)
        ],
        [
            'the widest width for a narrowed Name in a very wide window',
            resize('name', -100, 1200, 300),
            store(COLUMN_WIDTH_MAX, true)
        ],
        [
            'the widest width for a drag past it',
            resize('name', 900, 1900, COLUMN_WIDTH_MAX, 'ratio', false),
            store(COLUMN_WIDTH_MAX)
        ]
    ])('stores %s', (_, input, result) => {
        expect(resizedWidth(input)).toEqual(result)
    })
})
