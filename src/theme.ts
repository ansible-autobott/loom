import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

// The Nordic palette's primary ramp, on the hue of Fjord Slate and Harbor Mist: Frost Glow at 200,
// Harbor Mist at 400 (the dark primary), Fjord Slate at 600 (the light primary), the light
// primary's hover at 700 and Nordic Moon at 950; the steps between spaced in lightness. The
// canvas's --app-primary tokens in assets/main.scss are drawn from it; theme.spec.ts holds the two
// in step.
const PRIMARY_RAMP = {
    50: '#eff6fb',
    100: '#deecf6',
    200: '#c6dceb',
    300: '#a1c1d8',
    400: '#7ea5c1',
    500: '#60859f',
    600: '#46677d',
    700: '#34505f',
    800: '#223a49',
    900: '#172b39',
    950: '#0b1e2a'
} as const

// The neutrals of the canvas, as the surface ramps PrimeVue's components read: in light, 0 for
// content, 100 for hover, 200 for borders, 300 for input edges, 500 for muted text and 700 for
// text; in dark, 950 for inputs, 900 for content, 700 for borders, 600 for input edges, 400 for
// muted text and 0 for text. The steps that share a role with an --app-* token hold its value.
const LIGHT_SURFACE = {
    0: '#ffffff', // --app-surface
    50: '#f5f9fc', // --app-surface-raised
    100: '#e8f0f6', // --app-background
    200: '#c6dceb', // --app-border
    300: '#6a8497', // --app-border-strong
    400: '#5d788c',
    500: '#516d80', // --app-dim-text
    600: '#556570', // --app-text-secondary
    700: '#364753',
    800: '#20323e',
    900: '#132632',
    950: '#0b1e2a' // --app-text-primary
} as const

// Step 0 stays white, so PrimeVue's own text in dark mode is white beside the app's Frost Glow.
const DARK_SURFACE = {
    0: '#ffffff',
    50: '#f1f6fa',
    100: '#e0ecf4',
    200: '#c6dceb', // --app-text-primary
    300: '#a9bfcf',
    400: '#8fa6b6', // --app-text-secondary
    500: '#7590a3', // --app-text-dim
    600: '#5a7d94', // --app-border-strong
    700: '#24394a', // --app-border
    800: '#132532', // --app-surface-raised
    900: '#0d1b25', // --app-surface
    950: '#07121a' // --app-background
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

// PrimeVue's Aura preset on the Nordic palette. Keep these values in sync with the --app-*
// tokens in assets/main.scss: the bespoke shell reads those, PrimeVue components read this.
const LoomPreset = definePreset(Aura, {
    semantic: {
        primary: { ...PRIMARY_RAMP },
        colorScheme: {
            light: {
                surface: { ...LIGHT_SURFACE },
                // Aura's light primary, step 500, takes white ink at only 3.92:1; step 600, 6.01:1.
                primary: {
                    color: '{primary.600}',
                    hoverColor: '{primary.700}',
                    activeColor: '{primary.800}',
                    contrastColor: '#ffffff'
                }
            },
            dark: {
                // Aura's dark primary already fits: Harbor Mist (400), its hover 300, and the
                // dark surface (900) for ink, 6.70:1.
                surface: { ...DARK_SURFACE },
                // The input edges in the canvas's --app-border-strong, 3:1 or more on every dark
                // ground (D1); the hover keeps Aura's {surface.500}.
                formField: {
                    borderColor: '#5a7d94'
                }
            }
        }
    }
})

export default LoomPreset
