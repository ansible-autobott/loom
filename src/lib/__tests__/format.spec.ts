import { describe, it, expect } from 'vitest'
import {
    formatBytes,
    formatSpeed,
    formatEta,
    formatDate,
    formatRatio,
    formatPercent
} from '../format'

describe('formatBytes', () => {
    it('formats each unit', () => {
        expect(formatBytes(0)).toBe('0 B')
        expect(formatBytes(512)).toBe('512 B')
        expect(formatBytes(1500)).toBe('1.5 kB')
        expect(formatBytes(150_000_000)).toBe('150 MB')
        expect(formatBytes(2_000_000_000)).toBe('2.00 GB')
        expect(formatBytes(3_500_000_000_000)).toBe('3.50 TB')
    })
    it('rounds before carrying', () => {
        expect(formatBytes(99_950)).toBe('100 kB')
        expect(formatBytes(999_960)).toBe('1.0 MB')
        expect(formatBytes(999_996_000_000)).toBe('1.00 TB')
    })
})

describe('formatSpeed', () => {
    it('never uses B/s', () => {
        expect(formatSpeed(0)).toBe('0 kB/s')
        expect(formatSpeed(500)).toBe('0.5 kB/s')
        expect(formatSpeed(1_200_000)).toBe('1.2 MB/s')
        expect(formatSpeed(250_000)).toBe('250 kB/s')
        expect(formatSpeed(49)).toBe('0 kB/s')
    })
})

describe('formatEta', () => {
    it('handles special values', () => {
        expect(formatEta(-1)).toBe('')
        expect(formatEta(-2)).toBe('∞')
    })
    it('formats durations', () => {
        expect(formatEta(42)).toBe('42s')
        expect(formatEta(125)).toBe('2m 5s')
        expect(formatEta(3725)).toBe('1h 2m')
        expect(formatEta(90_000)).toBe('1d 1h')
    })
})

describe('formatRatio', () => {
    it('formats ratios', () => {
        expect(formatRatio(-1)).toBe('—')
        expect(formatRatio(-2)).toBe('∞')
        expect(formatRatio(1.234)).toBe('1.23')
    })
})

describe('formatPercent', () => {
    it('formats fractions', () => {
        expect(formatPercent(0.823)).toBe('82.3%')
        expect(formatPercent(1)).toBe('100%')
        expect(formatPercent(0)).toBe('0.0%')
        expect(formatPercent(0.99999)).toBe('99.9%')
    })
})

describe('formatDate', () => {
    it('returns empty for never', () => {
        expect(formatDate(0, true)).toBe('')
        expect(formatDate(-5, false)).toBe('')
    })
    it('has no AM/PM in 24h mode', () => {
        expect(formatDate(1_700_000_000, true)).not.toMatch(/AM|PM/i)
        expect(formatDate(1_700_000_000, true)).not.toBe('')
    })
})
