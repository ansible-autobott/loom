import { describe, it, expect } from 'vitest'
import {
    daysToMask,
    diffSession,
    fieldError,
    maskToDays,
    minutesToTime,
    timeToMinutes,
    transportsFromFlags
} from '../sessionForm'
import type { Session } from '../types'

describe('sessionForm', () => {
    it('sends only changed keys', () =>
        expect(
            diffSession({ peer_port: 1, dht_enabled: true } as Session, {
                peer_port: 2,
                dht_enabled: true
            })
        ).toEqual({ peer_port: 2 }))

    it('compares arrays by value', () => {
        const s = { preferred_transports: ['utp', 'tcp'] } as Session
        expect(diffSession(s, { preferred_transports: ['utp', 'tcp'] })).toEqual({})
        expect(diffSession(s, { preferred_transports: ['tcp'] })).toEqual({
            preferred_transports: ['tcp']
        })
    })

    it('converts schedule days', () => {
        expect(daysToMask(['sat', 'sun'])).toBe(65)
        expect(maskToDays(62)).toEqual(['mon', 'tue', 'wed', 'thu', 'fri'])
        expect(maskToDays(127)).toHaveLength(7)
    })

    it('converts times', () => {
        expect(minutesToTime(540)).toBe('09:00')
        expect(minutesToTime(1050)).toBe('17:30')
        expect(timeToMinutes('17:30')).toBe(1050)
    })

    it('orders transports and never turns both off', () => {
        expect(transportsFromFlags(true, true)).toEqual(['utp', 'tcp'])
        expect(transportsFromFlags(false, true)).toEqual(['tcp'])
        expect(transportsFromFlags(false, false)).toEqual(['utp', 'tcp'])
    })

    it('validates ports, counts and ratios', () => {
        expect(fieldError(51413, 'port')).toBeNull()
        expect(fieldError(0, 'port')).not.toBeNull()
        expect(fieldError(65536, 'port')).not.toBeNull()
        expect(fieldError('', 'count')).not.toBeNull()
        expect(fieldError(1.5, 'count')).not.toBeNull()
        expect(fieldError(0, 'count')).toBeNull()
        expect(fieldError(1.5, 'ratio')).toBeNull()
        expect(fieldError(-1, 'ratio')).not.toBeNull()
    })
})
