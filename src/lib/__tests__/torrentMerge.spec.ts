import { describe, it, expect } from 'vitest'
import { mergeTorrents } from '../torrentMerge'

describe('mergeTorrents', () => {
    it('updates changed torrents and keeps untouched ones by reference', () => {
        const a = { id: 1, name: 'a', rate_download: 0 }
        const b = { id: 2, name: 'b' }
        const out = mergeTorrents([a, b], [{ id: 1, rate_download: 5 }], [])
        expect(out.find((t) => t.id === 1)).toEqual({ id: 1, name: 'a', rate_download: 5 })
        expect(out.find((t) => t.id === 2)).toBe(b)
    })

    it('appends unknown ids and drops removed ids', () => {
        const out = mergeTorrents([{ id: 1 }, { id: 2 }], [{ id: 3 }], [2])
        expect(out.map((t) => t.id)).toEqual([1, 3])
    })

    it('returns a new array and does not mutate inputs', () => {
        const prev = [{ id: 1, name: 'a' }]
        const out = mergeTorrents(prev, [{ id: 1, name: 'b' }], [])
        expect(out).not.toBe(prev)
        expect(prev[0].name).toBe('a')
    })

    it('keeps the order of prev', () => {
        const out = mergeTorrents([{ id: 5 }, { id: 1 }, { id: 3 }], [{ id: 1, name: 'x' }], [])
        expect(out.map((t) => t.id)).toEqual([5, 1, 3])
    })
})
