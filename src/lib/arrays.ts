// A copy of list with the item at from moved to index to; the others keep their order. The input
// is left as it was. An index out of range gives an unchanged copy.
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
    const next = [...list]
    if (from < 0 || from >= list.length || to < 0 || to >= list.length) return next
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    return next
}
