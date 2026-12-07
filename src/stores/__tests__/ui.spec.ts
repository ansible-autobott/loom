import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { primaryPalettes } from '@/theme'
import { RAIL_WIDTH_DEFAULT, RAIL_WIDTH_MAX, RAIL_WIDTH_MIN, useUiStore } from '../ui'

const mocks = vi.hoisted(() => ({ updatePrimaryPalette: vi.fn() }))

vi.mock('@primeuix/themes', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@primeuix/themes')>()),
    updatePrimaryPalette: mocks.updatePrimaryPalette
}))

const html = () => document.documentElement.classList

function resizeWindow(width: number) {
    window.innerWidth = width
    window.dispatchEvent(new Event('resize'))
}

beforeEach(() => {
    resizeWindow(1920)
    localStorage.clear()
    document.documentElement.className = ''
    mocks.updatePrimaryPalette.mockReset()
    setActivePinia(createPinia())
})

describe('useUiStore', () => {
    it('clamps and persists the rail width', () => {
        const ui = useUiStore()
        expect(ui.railWidth).toBe(RAIL_WIDTH_DEFAULT)

        ui.setRailWidth(9999)
        expect(ui.railWidth).toBe(RAIL_WIDTH_MAX)
        ui.setRailWidth(10)
        expect(ui.railWidth).toBe(RAIL_WIDTH_MIN)
        ui.setRailWidth(NaN)
        expect(ui.railWidth).toBe(RAIL_WIDTH_DEFAULT)

        // Setting the width alone keeps nothing; a drag saves once, at its end.
        ui.setRailWidth(9999)
        expect(localStorage.getItem('loom-rail-width')).toBeNull()
        ui.saveRailWidth()
        expect(localStorage.getItem('loom-rail-width')).toBe('480')
    })

    it('reads a stored rail width, clamped, and the default for a corrupt one', () => {
        localStorage.setItem('loom-rail-width', '300')
        expect(useUiStore().railWidth).toBe(300)

        for (const stored of ['abc', '', '  ', 'Infinity']) {
            localStorage.setItem('loom-rail-width', stored)
            setActivePinia(createPinia())
            expect(useUiStore().railWidth).toBe(RAIL_WIDTH_DEFAULT)
        }

        localStorage.setItem('loom-rail-width', '9000')
        setActivePinia(createPinia())
        expect(useUiStore().railWidth).toBe(RAIL_WIDTH_MAX)
    })

    it('draws the rail no wider than half the window, keeping the stored width', () => {
        const ui = useUiStore()
        ui.setRailWidth(400)
        expect(ui.drawnRailWidth).toBe(400)

        resizeWindow(600)
        expect(ui.drawnRailWidth).toBe(300)
        expect(ui.railWidth).toBe(400)

        resizeWindow(300)
        expect(ui.drawnRailWidth).toBe(RAIL_WIDTH_MIN)

        resizeWindow(1920)
        expect(ui.drawnRailWidth).toBe(400)
    })

    it('collapses the rail and keeps it collapsed on the device', () => {
        const ui = useUiStore()
        expect(ui.railCollapsed).toBe(false)
        ui.toggleRail()
        expect(ui.railCollapsed).toBe(true)
        expect(localStorage.getItem('loom-rail-collapsed')).toBe('true')

        setActivePinia(createPinia())
        expect(useUiStore().railCollapsed).toBe(true)
    })

    it('opens and closes the mobile nav', () => {
        const ui = useUiStore()
        expect(ui.mobileNavOpen).toBe(false)
        ui.openMobileNav()
        expect(ui.mobileNavOpen).toBe(true)
        ui.closeMobileNav()
        expect(ui.mobileNavOpen).toBe(false)
    })

    it('applies mode and theme classes on <html>', () => {
        const ui = useUiStore()
        // jsdom's matchMedia (test-setup) reports a light OS, so auto starts light.
        expect(ui.mode).toBe('auto')
        expect(ui.theme).toBe('glacier')
        expect(html().contains('dark-mode')).toBe(false)
        expect(html().contains('theme-glacier')).toBe(true)

        ui.setMode('dark')
        expect(html().contains('dark-mode')).toBe(true)
        expect(localStorage.getItem('loom-mode')).toBe('dark')

        ui.setMode('light')
        expect(html().contains('dark-mode')).toBe(false)

        ui.setTheme('amber')
        expect(html().contains('theme-amber')).toBe(true)
        expect(html().contains('theme-glacier')).toBe(false)
        expect(localStorage.getItem('loom-theme')).toBe('amber')
    })

    it('swaps the PrimeVue primary palette with the theme', () => {
        const ui = useUiStore()
        expect(mocks.updatePrimaryPalette).toHaveBeenLastCalledWith(primaryPalettes.cyan)
        ui.setTheme('moss')
        expect(mocks.updatePrimaryPalette).toHaveBeenLastCalledWith(primaryPalettes.green)
    })

    it('reads the stored theme and mode, and the defaults for unknown names', () => {
        localStorage.setItem('loom-theme', 'iris')
        localStorage.setItem('loom-mode', 'dark')
        const ui = useUiStore()
        expect(ui.theme).toBe('iris')
        expect(ui.mode).toBe('dark')
        expect(html().contains('dark-mode')).toBe(true)
        expect(html().contains('theme-iris')).toBe(true)

        localStorage.setItem('loom-theme', 'night')
        localStorage.setItem('loom-mode', 'dim')
        setActivePinia(createPinia())
        expect(useUiStore().theme).toBe('glacier')
        expect(useUiStore().mode).toBe('auto')
    })
})
