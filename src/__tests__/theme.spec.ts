import { expect, it } from 'vitest'
import { parseMode, DEFAULT_MODE } from '@/theme'

it('falls back to the default mode for an unknown value', () => {
    expect(parseMode('bright')).toBe(DEFAULT_MODE)
    expect(parseMode(null)).toBe(DEFAULT_MODE)
})

it('keeps a known mode', () => {
    expect(parseMode('dark')).toBe('dark')
})
