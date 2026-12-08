import { defineStore } from 'pinia'
import { computed, onScopeDispose, ref, type Ref } from 'vue'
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
const DETAIL_WIDTH_KEY = 'loom-detail-width'

// The rail's width in px is the user's, dragged by its edge (AppRail) and kept per device. The
// limits keep the rail readable at the narrow end and the list roomy at the wide end; the step is
// what an arrow key moves the edge by.
export const RAIL_WIDTH_DEFAULT = 264
export const RAIL_WIDTH_MIN = 200
export const RAIL_WIDTH_MAX = 480
export const RAIL_WIDTH_STEP = 16
// The collapsed rail's width. The shell (App.vue) draws it through --app-sidebar-collapsed-width,
// and the detail panel's cap counts it.
export const RAIL_COLLAPSED_WIDTH = 60

// The torrent detail panel's width in px, dragged by its left edge (TorrentDetailPanel) and kept
// per device, as the rail's is.
export const DETAIL_WIDTH_DEFAULT = 480
export const DETAIL_WIDTH_MIN = 360
export const DETAIL_WIDTH_MAX = 800
export const DETAIL_WIDTH_STEP = 16

interface WidthLimits {
    fallback: number
    min: number
    max: number
}

const RAIL_LIMITS: WidthLimits = {
    fallback: RAIL_WIDTH_DEFAULT,
    min: RAIL_WIDTH_MIN,
    max: RAIL_WIDTH_MAX
}
const DETAIL_LIMITS: WidthLimits = {
    fallback: DETAIL_WIDTH_DEFAULT,
    min: DETAIL_WIDTH_MIN,
    max: DETAIL_WIDTH_MAX
}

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

    // In auto, the OS can flip brightness while the app is open. The listener goes with the store.
    const osScheme = window.matchMedia?.('(prefers-color-scheme: dark)')
    const onOsSchemeChange = () => {
        if (mode.value === 'auto') applyMode()
    }
    osScheme?.addEventListener?.('change', onOsSchemeChange)
    onScopeDispose(() => osScheme?.removeEventListener?.('change', onOsSchemeChange))

    applyMode()
    applyTheme()

    return { mode, theme, setMode, setTheme }
}

// What storage holds may not be a width: anything that is not a finite number (an empty string
// would read as 0) is the default, and a number out of range is its nearest limit.
const clampWidth = (px: number, { fallback, min, max }: WidthLimits) =>
    Number.isNaN(px) ? fallback : Math.min(max, Math.max(min, Math.round(px)))

function loadWidth(key: string, limits: WidthLimits): number {
    const stored = read(key)
    if (stored === null || stored.trim() === '') return limits.fallback
    const px = Number(stored)
    return Number.isFinite(px) ? clampWidth(px, limits) : limits.fallback
}

// The width drawn: the stored one, but no more than `room`, so the list keeps its share. The
// stored width is not cut, so a window made wider draws it again.
const drawnWidth = (stored: number, room: number, { min, max }: WidthLimits) =>
    Math.max(min, Math.min(stored, max, Math.floor(room)))

// The window's width, followed while the store lives.
function windowWidth() {
    const width = ref(window.innerWidth)
    const onResize = () => (width.value = window.innerWidth)
    window.addEventListener('resize', onResize)
    onScopeDispose(() => window.removeEventListener('resize', onResize))
    return width
}

// The rail: collapsed or not and its width, both kept per device, and the phone's bottom sheet.
// It is drawn no wider than half the window (railWidthCap).
function railState(viewportWidth: Ref<number>) {
    const railCollapsed = ref(read(RAIL_COLLAPSED_KEY) === 'true')
    const railWidth = ref(loadWidth(RAIL_WIDTH_KEY, RAIL_LIMITS))
    const mobileNavOpen = ref(false)

    const railWidthCap = computed(() => Math.floor(viewportWidth.value / 2))
    const drawnRailWidth = computed(() =>
        drawnWidth(railWidth.value, railWidthCap.value, RAIL_LIMITS)
    )

    function toggleRail() {
        railCollapsed.value = !railCollapsed.value
        write(RAIL_COLLAPSED_KEY, String(railCollapsed.value))
    }

    // A drag sets the width a pixel at a time and saves once, at its end.
    function setRailWidth(px: number) {
        railWidth.value = clampWidth(px, RAIL_LIMITS)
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
        railWidthCap,
        drawnRailWidth,
        mobileNavOpen,
        toggleRail,
        setRailWidth,
        saveRailWidth,
        openMobileNav,
        closeMobileNav
    }
}

// The detail panel beside the list, drawn no wider than half the main column (the window less the
// rail: detailWidthCap), so the list always keeps at least half of it. That cap wins over the
// panel's least width: a narrow main column draws the panel narrower than DETAIL_WIDTH_MIN. The
// stored width (already within the limits) is not cut.
function detailState(viewportWidth: Ref<number>, rail: ReturnType<typeof railState>) {
    const detailWidth = ref(loadWidth(DETAIL_WIDTH_KEY, DETAIL_LIMITS))

    const detailWidthCap = computed(() => {
        const railDrawn = rail.railCollapsed.value
            ? RAIL_COLLAPSED_WIDTH
            : rail.drawnRailWidth.value
        return Math.floor((viewportWidth.value - railDrawn) / 2)
    })
    const drawnDetailWidth = computed(() => Math.min(detailWidth.value, detailWidthCap.value))

    function setDetailWidth(px: number) {
        detailWidth.value = clampWidth(px, DETAIL_LIMITS)
    }

    function saveDetailWidth() {
        write(DETAIL_WIDTH_KEY, String(detailWidth.value))
    }

    return { detailWidth, detailWidthCap, drawnDetailWidth, setDetailWidth, saveDetailWidth }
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

// The path a navigation waits to open while a settings Save runs (useSessionForm), or null. The
// settings sidebar marks the row that leads there as busy, so a click on it is seen to be taken.
function pendingNavState() {
    const navAwaitingSave = ref<string | null>(null)

    function setNavAwaitingSave(path: string | null) {
        navAwaitingSave.value = path
    }

    return { navAwaitingSave, setNavAwaitingSave }
}

export const useUiStore = defineStore('ui', () => {
    const viewportWidth = windowWidth()
    const rail = railState(viewportWidth)
    return {
        ...themeState(),
        ...rail,
        ...detailState(viewportWidth, rail),
        ...dragState(),
        ...pendingNavState()
    }
})
