import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import { queryKeys } from '@/composables/queryKeys'
import { TorrentStatus, type Torrent } from '@/lib/types'
import { DETAIL_WIDTH_DEFAULT, DETAIL_WIDTH_MAX, useUiStore } from '@/stores/ui'
import TorrentDetailPanel from '../TorrentDetailPanel.vue'

const mocks = vi.hoisted(() => ({ getTorrents: vi.fn() }))
// One phone flag for the whole test, which it can flip while the panel is open.
const viewport = await vi.hoisted(async () => {
    const { ref } = await import('vue')
    return { mobile: ref(false) }
})

vi.mock('@/composables/useBreakpoints', async () => {
    const { computed, ref } = await import('vue')
    return {
        useBreakpoints: () => ({
            isMobile: viewport.mobile,
            isTablet: ref(false),
            isDesktop: computed(() => !viewport.mobile.value)
        })
    }
})

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    getTorrents: mocks.getTorrents
}))

const ROW: Torrent = { id: 3, name: 'Debian', status: TorrentStatus.Download, percent_done: 0.5 }

function pointer(type: string, clientX: number, buttons = 1) {
    return new PointerEvent(type, { pointerId: 1, button: 0, buttons, clientX })
}

const mounted: VueWrapper[] = []

function mountPanel() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    queryClient.setQueryData(queryKeys.torrents, [ROW])
    const wrapper = mount(TorrentDetailPanel, {
        props: { id: 3 },
        attachTo: document.body,
        global: {
            // The phone's Drawer reports its close once its leave transition is over.
            stubs: { transition: false },
            plugins: [createPinia(), PrimeVue, ToastService, [VueQueryPlugin, { queryClient }]]
        }
    })
    mounted.push(wrapper)
    return wrapper
}

describe('TorrentDetailPanel', () => {
    // The sheet's history entry, counted rather than kept: a Back is a popstate the test sends.
    let pushState: MockInstance<History['pushState']>
    let back: MockInstance<History['back']>

    beforeEach(() => {
        localStorage.clear()
        viewport.mobile.value = false
        window.innerWidth = 1920
        window.dispatchEvent(new Event('resize'))
        mocks.getTorrents.mockReset()
        mocks.getTorrents.mockResolvedValue({ torrents: [ROW] })
        pushState = vi.spyOn(history, 'pushState').mockImplementation(() => {})
        back = vi.spyOn(history, 'back').mockImplementation(() => {})
    })
    // The phone flag is shared: no panel may outlive its test.
    afterEach(() => {
        mounted.splice(0).forEach((w) => w.unmount())
        pushState.mockRestore()
        back.mockRestore()
    })

    it('docks beside the list at the width the ui store draws', async () => {
        const wrapper = mountPanel()
        await flushPromises()
        const aside = wrapper.find('aside[aria-label="Torrent details"]')
        expect(aside.exists()).toBe(true)
        expect(aside.attributes('style')).toContain(`width: ${DETAIL_WIDTH_DEFAULT}px`)
        expect(aside.find('h2').text()).toBe('Debian')
    })

    it('closes from its close button', async () => {
        const wrapper = mountPanel()
        await wrapper.find('button[aria-label="Close details"]').trigger('click')
        expect(wrapper.emitted('close')).toHaveLength(1)
    })

    it('widens with ArrowLeft on its edge and keeps the width', async () => {
        const wrapper = mountPanel()
        const ui = useUiStore()
        const handle = wrapper.find('[role="separator"]')
        expect(handle.attributes('aria-label')).toBe('Resize details')
        expect(handle.attributes('aria-valuenow')).toBe(String(DETAIL_WIDTH_DEFAULT))

        await handle.trigger('keydown', { key: 'ArrowLeft' })
        expect(ui.detailWidth).toBe(DETAIL_WIDTH_DEFAULT + 16)
        expect(localStorage.getItem('loom-detail-width')).toBe(String(DETAIL_WIDTH_DEFAULT + 16))
        expect(handle.attributes('aria-valuenow')).toBe(String(DETAIL_WIDTH_DEFAULT + 16))
        expect(wrapper.find('aside').attributes('style')).toContain(
            `width: ${DETAIL_WIDTH_DEFAULT + 16}px`
        )
    })

    // A 900px window with the rail at 264 draws the panel at 318, under its least width: a widening
    // that cannot show keeps the chosen width, and the edge reports a range that holds its value.
    it('keeps its width for a widening the window cannot draw', async () => {
        window.innerWidth = 900
        const wrapper = mountPanel()
        const ui = useUiStore()
        const handle = wrapper.find('[role="separator"]')
        expect(handle.attributes('aria-valuenow')).toBe('318')
        expect(Number(handle.attributes('aria-valuemin'))).toBeLessThanOrEqual(318)
        expect(handle.attributes('aria-valuemax')).toBe('318')

        await handle.trigger('keydown', { key: 'ArrowLeft' })
        expect(ui.detailWidth).toBe(DETAIL_WIDTH_DEFAULT)
        expect(localStorage.getItem('loom-detail-width')).toBeNull()
        expect(handle.attributes('aria-valuenow')).toBe('318')
    })

    // The range's top is the widest the panel can be drawn: half the main column (the window less
    // the rail at 264), up to DETAIL_WIDTH_MAX.
    it('tops its range at the widest the window draws it', async () => {
        window.innerWidth = 1264
        window.dispatchEvent(new Event('resize'))
        const wrapper = mountPanel()
        const handle = wrapper.find('[role="separator"]')
        expect(handle.attributes('aria-valuemax')).toBe('500')

        window.innerWidth = 1920
        window.dispatchEvent(new Event('resize'))
        await wrapper.vm.$nextTick()
        expect(handle.attributes('aria-valuemax')).toBe(String(DETAIL_WIDTH_MAX))
    })

    it('widens on a drag of its edge to the left, the page in resize mode meanwhile', async () => {
        const wrapper = mountPanel()
        const ui = useUiStore()
        const handle = wrapper.find('[role="separator"]')
        handle.element.dispatchEvent(pointer('pointerdown', 1400))
        expect(ui.resizing).toBe(true)
        await nextTick()
        expect(handle.classes()).toContain('dragging')
        window.dispatchEvent(pointer('pointermove', 1300))
        expect(ui.detailWidth).toBe(DETAIL_WIDTH_DEFAULT + 100)
        window.dispatchEvent(pointer('pointerup', 1300, 0))
        expect(ui.resizing).toBe(false)
        await nextTick()
        expect(handle.classes()).not.toContain('dragging')
        expect(localStorage.getItem('loom-detail-width')).toBe(String(DETAIL_WIDTH_DEFAULT + 100))
    })

    it('focuses its heading on request', async () => {
        const wrapper = mountPanel()
        await flushPromises()
        wrapper.vm.focusHeading()
        expect(document.activeElement?.tagName).toBe('H2')
        expect(document.activeElement?.textContent).toBe('Debian')
    })

    describe('on a phone', () => {
        beforeEach(() => {
            viewport.mobile.value = true
        })

        it('is a modal sheet from the right, with no edge', async () => {
            const wrapper = mountPanel()
            await flushPromises()
            expect(wrapper.find('aside').exists()).toBe(false)
            const sheet = document.querySelector('.p-drawer[aria-label="Torrent details"]')!
            expect(sheet.getAttribute('role')).toBe('dialog')
            expect(sheet.getAttribute('aria-modal')).toBe('true')
            expect(sheet.closest('.p-drawer-right')).not.toBeNull()
            expect(sheet.querySelector('h2')?.textContent).toBe('Debian')
            expect(sheet.querySelector('[role="separator"]')).toBeNull()
        })

        it('closes on Back', async () => {
            const wrapper = mountPanel()
            await flushPromises()
            window.dispatchEvent(new PopStateEvent('popstate'))
            await vi.waitFor(() => expect(wrapper.emitted('close')).toHaveLength(1))
        })

        it('closes from the sheet close button', async () => {
            const wrapper = mountPanel()
            await flushPromises()
            document.querySelector<HTMLElement>('.p-drawer .p-drawer-close-button')!.click()
            await vi.waitFor(() => expect(wrapper.emitted('close')).toHaveLength(1))
        })
    })

    // A window resized, or a phone turned, across the phone size while the panel is open: it
    // stays open and changes its form, and Back is the sheet's only while the sheet is drawn.
    describe('across the phone size', () => {
        const sheet = () => document.querySelector('.p-drawer[aria-label="Torrent details"]')

        it('becomes a sheet that Back closes when the window narrows to a phone', async () => {
            const wrapper = mountPanel()
            await flushPromises()
            expect(pushState).not.toHaveBeenCalled()

            viewport.mobile.value = true
            await flushPromises()
            expect(wrapper.find('aside').exists()).toBe(false)
            expect(sheet()?.querySelector('h2')?.textContent).toBe('Debian')
            expect(pushState).toHaveBeenCalledTimes(1)

            window.dispatchEvent(new PopStateEvent('popstate'))
            await vi.waitFor(() => expect(wrapper.emitted('close')).toHaveLength(1))
        })

        it('docks and leaves Back to the page when the window widens, and is a sheet again on narrowing', async () => {
            viewport.mobile.value = true
            const wrapper = mountPanel()
            await flushPromises()
            expect(pushState).toHaveBeenCalledTimes(1)

            viewport.mobile.value = false
            await flushPromises()
            expect(wrapper.find('aside[aria-label="Torrent details"]').exists()).toBe(true)
            // The sheet's history entry goes; the popstate that brings is its own.
            expect(back).toHaveBeenCalledTimes(1)
            window.dispatchEvent(new PopStateEvent('popstate'))
            // Back on the desktop is the page's, not the panel's.
            window.dispatchEvent(new PopStateEvent('popstate'))
            await flushPromises()
            expect(wrapper.emitted('close')).toBeUndefined()

            viewport.mobile.value = true
            await flushPromises()
            expect(pushState).toHaveBeenCalledTimes(2)
            expect(sheet()?.querySelector('h2')?.textContent).toBe('Debian')
        })

        // The old form goes with its focus: focus that was in the panel goes on to the new heading.
        it('keeps focus in the panel as it changes form, either way', async () => {
            const wrapper = mountPanel()
            await flushPromises()
            wrapper.vm.focusHeading()
            expect(document.activeElement?.closest('aside')).not.toBeNull()

            viewport.mobile.value = true
            await flushPromises()
            expect(document.activeElement).toBe(sheet()?.querySelector('h2'))

            viewport.mobile.value = false
            await flushPromises()
            expect(document.activeElement).toBe(wrapper.find('aside h2').element)
        })

        it('finishes a close under way when the window widens', async () => {
            viewport.mobile.value = true
            const wrapper = mountPanel()
            await flushPromises()
            document.querySelector<HTMLElement>('.p-drawer .p-drawer-close-button')!.click()
            await nextTick()

            viewport.mobile.value = false
            await flushPromises()
            expect(wrapper.emitted('close')).toHaveLength(1)
            // Once: the sheet, gone mid-slide, reports nothing later.
            await new Promise((resolve) => setTimeout(resolve, 50))
            expect(wrapper.emitted('close')).toHaveLength(1)
        })
    })
})
