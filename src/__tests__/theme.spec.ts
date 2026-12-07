import { expect, it } from 'vitest'
import { parseTheme, parseMode, DEFAULT_THEME, DEFAULT_MODE, THEMES } from '@/theme'

it('falls back to defaults for unknown values', () => {
    expect(parseTheme('nope')).toBe(DEFAULT_THEME)
    expect(parseTheme(null)).toBe(DEFAULT_THEME)
    expect(parseMode('bright')).toBe(DEFAULT_MODE)
})

it('keeps known values', () => {
    expect(parseTheme(THEMES[1].name)).toBe(THEMES[1].name)
    expect(parseMode('dark')).toBe('dark')
})
