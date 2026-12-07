import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

// Selectable accent palettes (PrimeVue primary ramps). The base preset ships
// cyan; the ui store swaps the live primary via `updatePrimaryPalette` when the
// theme changes, and the matching --app-* accent tokens live in assets/main.scss
// under the per-theme class. Keep the two in sync.
export const primaryPalettes = {
    cyan: {
        50: '#ebf7f9',
        100: '#d2ecef',
        200: '#a9dbe1',
        300: '#7fcdd8',
        400: '#5fb9c6',
        500: '#3b9ead',
        600: '#2c8a99',
        700: '#237180',
        800: '#1e5c68',
        900: '#1b4b55',
        950: '#0e2a30'
    },
    amber: {
        50: '#fdf7ea',
        100: '#f9ecc9',
        200: '#f2d792',
        300: '#ebc25b',
        400: '#e0a94e',
        500: '#d1961f',
        600: '#b57c12',
        700: '#90600f',
        800: '#744d10',
        900: '#614011',
        950: '#372105'
    },
    green: {
        50: '#eef6ef',
        100: '#d5ead8',
        200: '#acd5b2',
        300: '#80bf8a',
        400: '#5ea86b',
        500: '#428f50',
        600: '#357a42',
        700: '#2b6336',
        800: '#244f2d',
        900: '#1f4127',
        950: '#0f2414'
    },
    violet: {
        50: '#f3f1fb',
        100: '#e3def6',
        200: '#c7bdec',
        300: '#aa9ce1',
        400: '#9180d6',
        500: '#7663c6',
        600: '#634fb0',
        700: '#513f91',
        800: '#433576',
        900: '#382d60',
        950: '#211a3a'
    },
    rose: {
        50: '#fcf0f3',
        100: '#f8dae2',
        200: '#f0b4c4',
        300: '#e78ba4',
        400: '#dc6987',
        500: '#c94a6c',
        600: '#b03a5a',
        700: '#912e4a',
        800: '#77283f',
        900: '#622337',
        950: '#39101d'
    }
} as const

// The two orthogonal axes the user controls (see stores/ui.ts):
//   mode  = brightness  (light | dark | auto — auto tracks the OS)
//   theme = accent identity (which colour the shell + PrimeVue primary use)
// They compose: any theme works in either mode.
export type ThemeMode = 'light' | 'dark' | 'auto'
export type ThemeName = 'glacier' | 'amber' | 'moss' | 'iris' | 'rose'

export interface ThemeModeDef {
    name: ThemeMode
    label: string
    /** PrimeIcons glyph for the segmented control. */
    icon: string
}

// Auto is the default: honour the OS until the user opts into a fixed mode.
export const MODES: ThemeModeDef[] = [
    { name: 'light', label: 'Light', icon: 'pi pi-sun' },
    { name: 'dark', label: 'Dark', icon: 'pi pi-moon' },
    { name: 'auto', label: 'Auto', icon: 'pi pi-desktop' }
]

export const DEFAULT_MODE: ThemeMode = 'auto'

export interface ThemeDef {
    name: ThemeName
    label: string
    /** Which PrimeVue primary ramp the theme uses. */
    primary: keyof typeof primaryPalettes
    /** Representative accent colour for the settings swatch. */
    swatch: string
}

// Glacier (cool cyan on a fixed petrol chrome) is the default identity; Amber is
// its warm brass sibling (gold accent, espresso chrome), Moss a fern green on a
// forest chrome, Iris a soft violet on an indigo-night chrome and Rose a
// raspberry on a wine chrome. Each re-tints only the
// accent + the chrome frame — the neutral surfaces are shared and follow mode.
export const THEMES: ThemeDef[] = [
    { name: 'glacier', label: 'Glacier', primary: 'cyan', swatch: '#5fb9c6' },
    { name: 'amber', label: 'Amber', primary: 'amber', swatch: '#d99a2b' },
    { name: 'moss', label: 'Moss', primary: 'green', swatch: '#5ea86b' },
    { name: 'iris', label: 'Iris', primary: 'violet', swatch: '#9180d6' },
    { name: 'rose', label: 'Rose', primary: 'rose', swatch: '#dc6987' }
]

export const DEFAULT_THEME: ThemeName = 'glacier'

// A stored theme name, or the default for none and for a name this UI does not know.
export function parseTheme(raw: string | null | undefined): ThemeName {
    return THEMES.find((t) => t.name === raw)?.name ?? DEFAULT_THEME
}

// A stored mode name, or the default (auto) for none and for a name this UI does not know.
export function parseMode(raw: string | null | undefined): ThemeMode {
    return MODES.find((m) => m.name === raw)?.name ?? DEFAULT_MODE
}

// A light customisation of PrimeVue's Aura preset: a calm glacier-cyan primary
// on a tinted slate surface in dark mode. Keep these values in sync with the
// --app-* tokens in assets/main.scss; the bespoke shell reads those, PrimeVue
// components read this.
const CustomTheme = definePreset(Aura, {
    semantic: {
        primary: { ...primaryPalettes.cyan }
    }
})

export default CustomTheme
