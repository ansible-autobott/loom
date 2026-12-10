import { describe, it, expect } from 'vitest'
import { moveItem } from '../arrays'

describe('moveItem', () => {
    const list = ['a', 'b', 'c', 'd']

    it('moves an item forward', () => {
        expect(moveItem(list, 0, 3)).toEqual(['b', 'c', 'd', 'a'])
    })

    it('moves an item back', () => {
        expect(moveItem(list, 3, 0)).toEqual(['d', 'a', 'b', 'c'])
    })

    it('swaps neighbours', () => {
        expect(moveItem(list, 1, 2)).toEqual(['a', 'c', 'b', 'd'])
    })

    it('returns a new array and leaves the input as it was', () => {
        const next = moveItem(list, 0, 3)
        expect(next).not.toBe(list)
        expect(list).toEqual(['a', 'b', 'c', 'd'])
    })

    it('returns an equal copy when from and to are the same', () => {
        const next = moveItem(list, 2, 2)
        expect(next).toEqual(list)
        expect(next).not.toBe(list)
    })

    it('returns an equal copy for an index out of range', () => {
        expect(moveItem(list, -1, 2)).toEqual(list)
        expect(moveItem(list, 1, 4)).toEqual(list)
        expect(moveItem(list, 4, 0)).toEqual(list)
    })
})
