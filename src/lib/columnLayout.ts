import type { ColumnId } from './columns'
import { COLUMN_WIDTH_MAX, COLUMN_WIDTH_MIN, type ColumnPref } from './config'

// The torrent table's row height, in px: desktop rows and the phone's stacked rows. The one source:
// the virtualizer places rows by it, and the stylesheet draws them at it (TorrentGrid's
// --row-height).
export const ROW_HEIGHT = 32
export const ROW_HEIGHT_STACKED = 64

interface DrawnColumn {
    id: ColumnId
    width: number
}

// The table fills its box. The stored widths are minimums: every column but one is drawn at its
// own, and that one takes the spare width. It is Name (always enabled) until a Name drag turns
// nameFills off; then it is the last enabled column, whichever that is now. `enabled` is the
// enabled columns in display order.
export function fillerColumn(nameFills: boolean, enabled: readonly { id: ColumnId }[]): ColumnId {
    return nameFills ? 'name' : enabled[enabled.length - 1].id
}

// The table's minimum width, in px: the sum of the enabled columns' widths, so a box narrower than
// that scrolls sideways. A column being dragged counts at its live width.
export function tableMinWidth(enabled: readonly DrawnColumn[], liveWidth?: DrawnColumn): number {
    return enabled.reduce((sum, c) => sum + (c.id === liveWidth?.id ? liveWidth.width : c.width), 0)
}

// The prefs columns after a header drag from dragIndex to dropIndex, both counted over the enabled
// columns as the header draws them. The enabled columns take their new order; a hidden column
// keeps its slot.
export function reorderColumns(
    columns: readonly ColumnPref[],
    dragIndex: number,
    dropIndex: number
): ColumnPref[] {
    const order = columns.filter((c) => c.enabled)
    const [moved] = order.splice(dragIndex, 1)
    order.splice(dropIndex, 0, moved)
    let next = 0
    return columns.map((c) => (c.enabled ? order[next++] : c))
}

export interface ResizeInput {
    // The column dragged.
    id: ColumnId
    // The drag, in px; positive widens.
    delta: number
    // The width the column is drawn at once dropped, in px.
    drawn: number
    // Its stored width.
    stored: number
    // The last enabled column.
    lastId: ColumnId
    nameFills: boolean
}

export interface ResizeResult {
    // The width to store for the dragged column.
    width: number
    // Turn nameFills off: Name stays where it was dropped.
    stopNameFill: boolean
}

// What a column resize stores, or null to store nothing. Only the dragged column is stored. The
// others may be drawn wider than stored (the filler with the spare width in it), and storing that
// would raise their minimums.
// A drag of the filling Name (LOOM-97) stores the width it is drawn at, either way, and turns
// nameFills off, so Name stays where it was dropped and the last column takes the spare width. A
// click on the resizer reports a drag of 0 and changes nothing, so it cannot lock the spare width
// into Name. Nor does a widening drag of a Name drawn wider than COLUMN_WIDTH_MAX (LOOM-104): it
// would store that widest width and shrink Name, so Name keeps filling. Narrowed there, it stores
// COLUMN_WIDTH_MAX. A filling Name moved last has no column to hand the spare width to: it is the
// stretched last column, and keeps filling.
// Any other column, widened, stores its stored width plus the drag, which is its drawn width. A
// stretched last column is not widened (LOOM-77): its stored width plus the drag would draw it no
// wider, and its drawn width would lock the spare into its minimum. A last column drawn at its
// stored width (Name filling, or no spare width left) is widened as any other. Narrowed, a column
// stores what is drawn, unless a stretched column is still drawn wider than stored.
// The width drawn before the drag is the one drawn now less the drag: a column is stretched when
// that is more than a pixel wider than stored. Widths are stored in whole pixels, within limits.
export function resizedWidth({
    id,
    delta,
    drawn,
    stored,
    lastId,
    nameFills
}: ResizeInput): ResizeResult | null {
    const rounded = Math.round(drawn)
    let width: number
    const stopNameFill = id === 'name' && nameFills && lastId !== 'name'
    if (stopNameFill) {
        if (delta === 0) return null
        if (delta > 0 && rounded > COLUMN_WIDTH_MAX) return null
        width = rounded
    } else {
        const stretched = drawn - delta > stored + 1
        if (delta > 0 && stretched) return null
        width = delta > 0 ? stored + Math.round(delta) : Math.min(stored, rounded)
    }
    return { width: Math.min(COLUMN_WIDTH_MAX, Math.max(COLUMN_WIDTH_MIN, width)), stopNameFill }
}
