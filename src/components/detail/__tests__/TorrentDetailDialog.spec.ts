import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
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

    // The content is TorrentDetail's (its own spec).
    it('shows the torrent', async () => {
        mountDialog()
        await flushPromises()
        expect(document.querySelector('.p-dialog h2')?.textContent).toBe('Debian')
    })

    it('closes on Escape and emits close', async () => {
        mountDialog()
        await flushPromises()
        document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))
        await flushPromises()
        expect(wrapper.emitted('close')).toBeTruthy()
    })
})
