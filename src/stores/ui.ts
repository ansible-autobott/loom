import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { updatePrimaryPalette } from '@primeuix/themes'
import {
    THEMES,
    parseMode,
    parseTheme,
    primaryPalettes,
    type ThemeMode,
    type ThemeName
} from '@/theme'

const MODE_KEY = 'loom-mode'
const THEME_KEY = 'loom-theme'
const RAIL_WIDTH_KEY = 'loom-rail-width'
const RAIL_COLLAPSED_KEY = 'loom-rail-collapsed'

// The rail's width in px is the user's, dragged by its edge (AppRail) and kept per device. The
// limits keep the rail readable at the narrow end and the list roomy at the wide end; the step is
// what an arrow key moves the edge by.
export const RAIL_WIDTH_DEFAULT = 264
export const RAIL_WIDTH_MIN = 200
export const RAIL_WIDTH_MAX = 480
export const RAIL_WIDTH_STEP = 16

// Storage can be blocked or full (private mode); the in-memory value still applies.
function read(key: string): string | null {
    try {
        return localStorage.getItem(key)
    } catch {
        return null
    }
}

function write(key: string, value: string) {
    try {
        localStorage.setItem(key, value)
    } catch {
        // ignored on purpose
    }
}

const prefersDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches === true

// Mode (brightness) and theme (accent), applied as classes on <html>, which index.html also sets
// before the first paint. PrimeVue's primary palette follows the theme.
function themeState() {
    const mode = ref<ThemeMode>(parseMode(read(MODE_KEY)))
    const theme = ref<ThemeName>(parseTheme(read(THEME_KEY)))

    function applyMode() {
        const dark = mode.value === 'dark' || (mode.value === 'auto' && prefersDark())
        document.documentElement.classList.toggle('dark-mode', dark)
    }

    function applyTheme() {
        for (const t of THEMES) {
            document.documentElement.classList.toggle(`theme-${t.name}`, t.name === theme.value)
        }
        const def = THEMES.find((t) => t.name === theme.value)!
        try {
            updatePrimaryPalette(primaryPalettes[def.primary])
        } catch {
            // PrimeVue's theme service is not up yet; the CSS classes still apply.
        }
    }

    function setMode(m: ThemeMode) {
        mode.value = m
        write(MODE_KEY, m)
        applyMode()
    }

    function setTheme(t: ThemeName) {
        theme.value = t
        write(THEME_KEY, t)
        applyTheme()
    }

    // In auto, the OS can flip brightness while the app is open.
    window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
        if (mode.value === 'auto') applyMode()
    })

    applyMode()
    applyTheme()

    return { mode, theme, setMode, setTheme }
}

// What storage holds may not be a width: anything that is not a finite number (an empty string
// would read as 0) is the default, and a number out of range is its nearest limit.
const clampRailWidth = (px: number) =>
    Number.isNaN(px)
        ? RAIL_WIDTH_DEFAULT
        : Math.min(RAIL_WIDTH_MAX, Math.max(RAIL_WIDTH_MIN, Math.round(px)))

function loadRailWidth(): number {
    const stored = read(RAIL_WIDTH_KEY)
    if (stored === null || stored.trim() === '') return RAIL_WIDTH_DEFAULT
    const px = Number(stored)
    return Number.isFinite(px) ? clampRailWidth(px) : RAIL_WIDTH_DEFAULT
}

// The rail: collapsed or not and its width, both kept per device, and the phone's bottom sheet.
function railState() {
    const railCollapsed = ref(read(RAIL_COLLAPSED_KEY) === 'true')
    const railWidth = ref(loadRailWidth())
    const mobileNavOpen = ref(false)

    // The width drawn: the stored one, but no more than half the window, so the list keeps its
    // room. The stored width is not cut, so a window made wider draws it again.
    const viewportWidth = ref(window.innerWidth)
    window.addEventListener('resize', () => (viewportWidth.value = window.innerWidth))
    const drawnRailWidth = computed(() =>
        Math.max(
            RAIL_WIDTH_MIN,
            Math.min(railWidth.value, RAIL_WIDTH_MAX, Math.floor(viewportWidth.value / 2))
        )
    )

    function toggleRail() {
        railCollapsed.value = !railCollapsed.value
        write(RAIL_COLLAPSED_KEY, String(railCollapsed.value))
    }

    // A drag sets the width a pixel at a time and saves once, at its end.
    function setRailWidth(px: number) {
        railWidth.value = clampRailWidth(px)
    }

    function saveRailWidth() {
        write(RAIL_WIDTH_KEY, String(railWidth.value))
    }

    function openMobileNav() {
        mobileNavOpen.value = true
    }

    function closeMobileNav() {
        mobileNavOpen.value = false
    }

    return {
        railCollapsed,
        railWidth,
        drawnRailWidth,
        mobileNavOpen,
        toggleRail,
        setRailWidth,
        saveRailWidth,
        openMobileNav,
        closeMobileNav
    }
}

// A drag of an edge (the rail's, the detail panel's) is on: the shell turns transitions off and
// shows the resize cursor over the whole page.
function dragState() {
    const resizing = ref(false)

    function setResizing(active: boolean) {
        resizing.value = active
    }

    return { resizing, setResizing }
}

export const useUiStore = defineStore('ui', () => ({
    ...themeState(),
    ...railState(),
    ...dragState()
}))
