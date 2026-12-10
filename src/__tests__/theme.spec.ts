import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import LoomPreset, { parseMode, DEFAULT_MODE } from '@/theme'
import { parseColor, tokenColor } from './colors'
import { compileSheet, injectStyles } from './styles'

it('falls back to the default mode for an unknown value', () => {
    expect(parseMode('bright')).toBe(DEFAULT_MODE)
    expect(parseMode(null)).toBe(DEFAULT_MODE)
})

it('keeps a known mode', () => {
    expect(parseMode('dark')).toBe('dark')
})

// The parts of the preset this spec reads: definePreset types its result loosely.
type Ramp = Record<string, string>
interface Scheme {
    primary?: Ramp
    surface: Ramp
    formField?: Ramp
}
const { semantic } = LoomPreset as unknown as {
    semantic: { primary: Ramp; colorScheme: { light: Scheme; dark: Scheme } }
}

describe('the PrimeVue preset', () => {
    // The Nordic palette's swatches on the ramp: Frost Glow, Harbor Mist, Fjord Slate, the light
    // primary's hover and Nordic Moon.
    it('builds its primary ramp on the palette', () => {
        expect(semantic.primary).toMatchObject({
            200: '#c6dceb',
            400: '#7ea5c1',
            600: '#46677d',
            700: '#34505f',
            950: '#0b1e2a'
        })
    })

    // Aura's own light primary, step 500, takes white ink at only 3.92:1.
    it('takes the light primary from step 600, for white ink at 6.01:1', () => {
        expect(semantic.colorScheme.light.primary).toEqual({
            color: '{primary.600}',
            hoverColor: '{primary.700}',
            activeColor: '{primary.800}',
            contrastColor: '#ffffff'
        })
    })

    describe('beside the canvas tokens of main.scss', () => {
        let removeStyles: () => void
        beforeAll(() => {
            removeStyles = injectStyles(compileSheet('assets/main.scss'))
        })
        afterAll(() => removeStyles())

        // Each ramp step a PrimeVue component reads, and the canvas token of the same role.
        const LIGHT: [scheme: 'primary' | 'surface', step: number, token: string][] = [
            ['primary', 600, '--app-primary'],
            ['primary', 700, '--app-primary-hover'],
            ['surface', 0, '--app-surface'],
            ['surface', 50, '--app-surface-raised'],
            ['surface', 100, '--app-background'],
            ['surface', 200, '--app-border'],
            ['surface', 300, '--app-border-strong'],
            ['surface', 500, '--app-dim-text'],
            ['surface', 600, '--app-text-secondary'],
            ['surface', 950, '--app-text-primary']
        ]
        const DARK: typeof LIGHT = [
            ['primary', 400, '--app-primary'],
            ['primary', 200, '--app-primary-hover'],
            ['surface', 200, '--app-text-primary'],
            ['surface', 400, '--app-text-secondary'],
            ['surface', 500, '--app-text-dim'],
            ['surface', 600, '--app-border-strong'],
            ['surface', 700, '--app-border'],
            ['surface', 800, '--app-surface-raised'],
            ['surface', 900, '--app-surface'],
            ['surface', 950, '--app-background']
        ]

        const stepOf = (mode: 'light' | 'dark', scheme: 'primary' | 'surface', step: number) =>
            parseColor(
                (scheme === 'primary' ? semantic.primary : semantic.colorScheme[mode].surface)[
                    step
                ]!
            )

        it.each(LIGHT)('matches light %s.%i to %s', (scheme, step, token) => {
            expect(stepOf('light', scheme, step)).toEqual(tokenColor(token))
        })

        describe('in dark mode', () => {
            beforeAll(() => document.documentElement.classList.add('dark-mode'))
            afterAll(() => document.documentElement.classList.remove('dark-mode'))

            it.each(DARK)('matches dark %s.%i to %s', (scheme, step, token) => {
                expect(stepOf('dark', scheme, step)).toEqual(tokenColor(token))
            })

            // Aura's dark input edge, {surface.600}, set outright (D1), so the edge stays the
            // canvas's whatever the ramp.
            it('draws the dark input edges in the canvas border-strong', () => {
                const { formField } = semantic.colorScheme.dark
                expect(parseColor(formField!.borderColor!)).toEqual(
                    tokenColor('--app-border-strong')
                )
                expect(formField!.hoverBorderColor).toBe('{surface.500}')
            })
        })
    })
})
