import { describe, it, expect } from 'vitest'
import { formatTrackerList, parseTrackerList } from '../trackerList'

describe('trackerList', () => {
    it('round-trips tiers', () => {
        expect(formatTrackerList(parseTrackerList('a\n\n\nb\nc\n'))).toBe('a\n\nb\nc')
    })

    it('trims lines and drops empty ones', () => {
        expect(parseTrackerList('  a  \r\n\r\n \r\n b ')).toEqual([['a'], ['b']])
    })

    it('treats empty text as no tiers', () => {
        expect(parseTrackerList('  \n\n')).toEqual([])
        expect(formatTrackerList([])).toBe('')
    })
})
