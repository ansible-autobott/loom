import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import { HttpError } from '@/lib/transmission'
import TorrentDetailDialog from '../TorrentDetailDialog.vue'

const mocks = vi.hoisted(() => ({ getTorrents: vi.fn() }))

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    getTorrents: mocks.getTorrents
}))

let wrapper: VueWrapper

function mountDialog() {
    wrapper = mount(TorrentDetailDialog, {
        props: { id: 3 },
        attachTo: document.body,
        global: {
            // PrimeVue binds its Escape listener in the enter transition, which VTU stubs by default.
            stubs: { transition: false },
            plugins: [
                createPinia(),
                PrimeVue,
                ToastService,
                [VueQueryPlugin, { queryClient: new QueryClient() }]
            ]
        }
    })
}

describe('TorrentDetailDialog', () => {
    beforeEach(() => {
        localStorage.clear()
        mocks.getTorrents.mockReset()
        mocks.getTorrents.mockResolvedValue({
            torrents: [{ id: 3, name: 'Debian', percent_done: 0.5, status: 4 }]
        })
    })
    afterEach(() => {
        wrapper.unmount()
        document.body.innerHTML = ''
    })

    it('shows the name, status and progress', async () => {
        mountDialog()
        await flushPromises()
        const text = document.body.textContent ?? ''
        expect(text).toContain('Debian')
        expect(text).toContain('Downloading')
        expect(text).toContain('50.0%')
        expect(text).toContain('General')
    })

    it('says so when the torrent no longer exists', async () => {
        mocks.getTorrents.mockResolvedValue({ torrents: [] })
        mountDialog()
        await flushPromises()
        expect(document.body.textContent).toContain('This torrent no longer exists.')
    })

    it('says why when the first fetch fails', async () => {
        mocks.getTorrents.mockRejectedValue(new HttpError(502))
        mountDialog()
        await flushPromises()
        expect(document.querySelector('.p-dialog .state')?.textContent).toBe('HTTP 502')
    })

    it('closes on Escape and emits close', async () => {
        mountDialog()
        await flushPromises()
        document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))
        await flushPromises()
        expect(wrapper.emitted('close')).toBeTruthy()
    })
})
