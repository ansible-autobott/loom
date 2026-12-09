import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

// PrimeVue's primary ramp: the cyan the canvas's --app-primary tokens in assets/main.scss are
// drawn from. Keep the two in sync.
const PRIMARY_RAMP = {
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
} as const

// The brightness the user picks (see stores/ui.ts): light, dark, or auto, which tracks the OS.
export type ThemeMode = 'light' | 'dark' | 'auto'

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
        primary: { ...PRIMARY_RAMP }
    }
})

export default CustomTheme
