import { describe, it, expect, vi, afterEach, beforeEach, onTestFinished } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { primaryPalettes } from '@/theme'
import {
    DETAIL_WIDTH_DEFAULT,
    DETAIL_WIDTH_MAX,
    DETAIL_WIDTH_MIN,
    RAIL_WIDTH_DEFAULT,
    RAIL_WIDTH_MAX,
    RAIL_WIDTH_MIN,
    useUiStore
} from '../ui'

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

// A new pinia partway through a test, as on a reload. The current store is disposed first, so its
// window listeners go with it.
function newPinia() {
    useUiStore().$dispose()
    setActivePinia(createPinia())
}

// The last store a test makes goes too. With newPinia, every store a test makes takes its window
// listeners with it, so they do not pile up from one test to the next.
afterEach(() => {
    useUiStore().$dispose()
})

describe('useUiStore', () => {
    it('removes its window resize listener when disposed', () => {
        const add = vi.spyOn(window, 'addEventListener')
        const remove = vi.spyOn(window, 'removeEventListener')
        onTestFinished(() => {
            add.mockRestore()
            remove.mockRestore()
        })
        const ui = useUiStore()
        const added = add.mock.calls.find(([type]) => type === 'resize')
        expect(added).toBeDefined()

        ui.$dispose()
        expect(remove).toHaveBeenCalledWith('resize', added![1])
    })

    it('removes its OS colour-scheme listener when disposed', () => {
        const query = {
            matches: false,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn()
        }
        const matchMedia = vi
            .spyOn(window, 'matchMedia')
            .mockImplementation(() => query as unknown as MediaQueryList)
        onTestFinished(() => matchMedia.mockRestore())
        const ui = useUiStore()
        expect(query.addEventListener).toHaveBeenCalledWith('change', expect.any(Function))
        const handler = query.addEventListener.mock.calls[0][1]

        ui.$dispose()
        expect(query.removeEventListener).toHaveBeenCalledWith('change', handler)
    })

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
            newPinia()
            expect(useUiStore().railWidth).toBe(RAIL_WIDTH_DEFAULT)
        }

        localStorage.setItem('loom-rail-width', '9000')
        newPinia()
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

    it('clamps and persists the detail panel width', () => {
        const ui = useUiStore()
        expect(ui.detailWidth).toBe(DETAIL_WIDTH_DEFAULT)
        expect(DETAIL_WIDTH_DEFAULT).toBe(480)

        ui.setDetailWidth(9999)
        expect(ui.detailWidth).toBe(DETAIL_WIDTH_MAX)
        ui.setDetailWidth(10)
        expect(ui.detailWidth).toBe(DETAIL_WIDTH_MIN)
        ui.setDetailWidth(NaN)
        expect(ui.detailWidth).toBe(DETAIL_WIDTH_DEFAULT)

        ui.setDetailWidth(9999)
        expect(localStorage.getItem('loom-detail-width')).toBeNull()
        ui.saveDetailWidth()
        expect(localStorage.getItem('loom-detail-width')).toBe('800')
        // The rail's width is its own.
        expect(localStorage.getItem('loom-rail-width')).toBeNull()
    })

    it('reads a stored detail width, clamped, and the default for a corrupt one', () => {
        localStorage.setItem('loom-detail-width', '500')
        expect(useUiStore().detailWidth).toBe(500)

        for (const stored of ['abc', '', '  ', 'Infinity']) {
            localStorage.setItem('loom-detail-width', stored)
            newPinia()
            expect(useUiStore().detailWidth).toBe(DETAIL_WIDTH_DEFAULT)
        }

        localStorage.setItem('loom-detail-width', '100')
        newPinia()
        expect(useUiStore().detailWidth).toBe(DETAIL_WIDTH_MIN)
    })

    // The main column is the window less the rail as drawn; a hidden rail takes none of it. Half of
    // it is a hard cap, below even the panel's least width.
    it('draws the detail panel no wider than half the main column, keeping the stored width', () => {
        const ui = useUiStore()
        ui.setDetailWidth(700)
        expect(ui.drawnDetailWidth).toBe(700)

        // 1200 - 264 = 936 for the list and the panel.
        resizeWindow(1200)
        expect(ui.drawnDetailWidth).toBe(468)
        expect(ui.detailWidth).toBe(700)

        ui.setRailWidth(400)
        expect(ui.drawnDetailWidth).toBe(400)
        // Hidden, the rail leaves the whole window: 1200 / 2.
        ui.toggleRail()
        expect(ui.drawnDetailWidth).toBe(600)

        // Half the main column wins over the panel's least width: the list keeps its half.
        // 700 with the rail hidden, of which the panel draws 350.
        resizeWindow(700)
        expect(ui.drawnDetailWidth).toBe(350)
        expect(ui.drawnDetailWidth).toBeLessThan(DETAIL_WIDTH_MIN)

        // 768 - 264 = 504 with the rail drawn again, of which the panel draws 252.
        ui.setRailWidth(264)
        ui.toggleRail()
        resizeWindow(768)
        expect(ui.drawnDetailWidth).toBe(252)
        expect(ui.detailWidth).toBe(700)

        resizeWindow(1920)
        expect(ui.drawnDetailWidth).toBe(700)
    })

    it('collapses the rail and keeps it collapsed on the device', () => {
        const ui = useUiStore()
        expect(ui.railCollapsed).toBe(false)
        ui.toggleRail()
        expect(ui.railCollapsed).toBe(true)
        expect(localStorage.getItem('loom-rail-collapsed')).toBe('true')

        newPinia()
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
        newPinia()
        expect(useUiStore().theme).toBe('glacier')
        expect(useUiStore().mode).toBe('auto')
    })
})
