import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import Select from 'primevue/select'
import type { Torrent } from '@/lib/types'
import GeneralTab from '../GeneralTab.vue'

const mocks = vi.hoisted(() => ({ setTorrents: vi.fn() }))

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    setTorrents: mocks.setTorrents
}))

const base: Torrent = {
    id: 7,
    name: 'Ubuntu',
    hash_string: 'abc123',
    download_limit: 100,
    download_limited: false,
    upload_limit: 50,
    upload_limited: true,
    peer_limit: 20,
    seed_ratio_mode: 0,
    seed_ratio_limit: 2,
    seed_idle_mode: 1,
    seed_idle_limit: 30,
    honors_session_limits: true,
    sequential_download: false
}

let wrapper: VueWrapper

function mountTab(torrent: Partial<Torrent> = {}) {
    wrapper = mount(GeneralTab, {
        props: { torrent: { ...base, ...torrent } },
        global: {
            plugins: [
                createPinia(),
                PrimeVue,
                ToastService,
                [VueQueryPlugin, { queryClient: new QueryClient() }]
            ]
        }
    })
    return wrapper
}

const input = (id: string) => wrapper.get<HTMLInputElement>(`#${id}`)

// A write the test settles by hand.
function deferred() {
    let resolve!: () => void
    let reject!: (err: Error) => void
    const promise = new Promise<void>((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, resolve, reject }
}

async function edit(id: string, value: string) {
    await input(id).setValue(value)
    await input(id).trigger('blur')
}

describe('GeneralTab', () => {
    beforeEach(() => {
        mocks.setTorrents.mockReset()
        mocks.setTorrents.mockResolvedValue(undefined)
    })
    afterEach(() => wrapper.unmount())

    it('shows the facts', () => {
        mountTab()
        expect(wrapper.text()).toContain('abc123')
        expect(wrapper.text()).toContain('Ubuntu')
    })

    it('sets a download limit on blur', async () => {
        mountTab({ download_limited: true })
        await input('limit-down').setValue('500')
        expect(mocks.setTorrents).not.toHaveBeenCalled()
        await input('limit-down').trigger('blur')
        expect(mocks.setTorrents).toHaveBeenCalledWith([7], { download_limit: 500 })
    })

    it('does not commit a value equal to the server value', async () => {
        mountTab({ download_limited: true })
        await input('limit-down').setValue('100')
        await input('limit-down').trigger('blur')
        expect(mocks.setTorrents).not.toHaveBeenCalled()
    })

    it('keeps what is typed while a poll brings new data', async () => {
        mountTab({ download_limited: true })
        await input('limit-down').setValue('500')
        await wrapper.setProps({ torrent: { ...base, download_limited: true, download_limit: 90 } })
        expect(input('limit-down').element.value).toBe('500')
        await input('limit-down').trigger('blur')
        await wrapper.setProps({
            torrent: { ...base, download_limited: true, download_limit: 500 }
        })
        expect(input('limit-down').element.value).toBe('500')
    })

    it('keeps a committed value shown until the server confirms it', async () => {
        mocks.setTorrents.mockReturnValue(new Promise(() => {}))
        mountTab({ download_limited: true })
        await input('limit-down').setValue('500')
        await input('limit-down').trigger('blur')
        expect(input('limit-down').element.value).toBe('500')
        await wrapper.setProps({
            torrent: { ...base, download_limited: true, download_limit: 500 }
        })
        expect(input('limit-down').element.value).toBe('500')
    })

    it('restores the server value when the write fails', async () => {
        const write = deferred()
        mocks.setTorrents.mockReturnValue(write.promise)
        mountTab({ download_limited: true })
        await edit('limit-down', '500')
        await flushPromises()
        expect(input('limit-down').element.value).toBe('500')

        write.reject(new Error('nope'))
        await flushPromises()
        expect(input('limit-down').element.value).toBe('100')
    })

    // Each write clears only what it wrote, however the writes overlap.
    it('restores both controls when overlapping writes settle and the first fails', async () => {
        const first = deferred()
        const second = deferred()
        mocks.setTorrents.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
        mountTab({ download_limited: true, upload_limited: true })
        await edit('limit-down', '500')
        await edit('limit-up', '60')
        expect(input('limit-down').element.value).toBe('500')
        expect(input('limit-up').element.value).toBe('60')

        first.reject(new Error('nope'))
        second.resolve()
        await flushPromises()
        // No poll brought new data, so the server values are still the old ones.
        expect(input('limit-down').element.value).toBe('100')
        expect(input('limit-up').element.value).toBe('50')
    })

    it('keeps a later write of the same field shown when an earlier one settles', async () => {
        const first = deferred()
        const second = deferred()
        mocks.setTorrents.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
        mountTab({ download_limited: true })
        await edit('limit-down', '500')
        await edit('limit-down', '600')

        first.reject(new Error('nope'))
        await flushPromises()
        expect(input('limit-down').element.value).toBe('600')

        second.resolve()
        await flushPromises()
        expect(input('limit-down').element.value).toBe('100')
    })

    it('restores a checkbox when the write fails', async () => {
        mocks.setTorrents.mockRejectedValue(new Error('nope'))
        mountTab()
        await wrapper.get('#limit-down-on').setValue(true)
        await flushPromises()
        expect(input('limit-down-on').element.checked).toBe(false)
        expect(input('limit-down').element.disabled).toBe(true)
    })

    it('enables the limit input as soon as its checkbox is toggled', async () => {
        mocks.setTorrents.mockReturnValue(new Promise(() => {}))
        mountTab()
        await wrapper.get('#limit-down-on').setValue(true)
        expect(input('limit-down').element.disabled).toBe(false)
    })

    it('sends nothing when the current mode is selected again', async () => {
        mountTab()
        await wrapper.findAllComponents(Select)[0]!.vm.$emit('update:modelValue', 0)
        await flushPromises()
        expect(mocks.setTorrents).not.toHaveBeenCalled()
    })

    it('rejects a max peers value below 1', async () => {
        mountTab()
        await input('peer-limit').setValue('0')
        await input('peer-limit').trigger('blur')
        expect(mocks.setTorrents).not.toHaveBeenCalled()
        expect(input('peer-limit').element.value).toBe('20')
    })

    it('enables a speed limit input only while its checkbox is on', () => {
        mountTab()
        expect(input('limit-down').element.disabled).toBe(true)
        expect(input('limit-up').element.disabled).toBe(false)
    })

    it('toggles the download limit through download_limited', async () => {
        mountTab()
        await wrapper.get('#limit-down-on').setValue(true)
        expect(mocks.setTorrents).toHaveBeenCalledWith([7], { download_limited: true })
    })

    it('disables the ratio limit unless the mode is Custom', async () => {
        mountTab({ seed_ratio_mode: 0 })
        expect(input('ratio-limit').element.disabled).toBe(true)
        await wrapper.setProps({ torrent: { ...base, seed_ratio_mode: 1 } })
        expect(input('ratio-limit').element.disabled).toBe(false)
    })

    it('commits a ratio mode change', async () => {
        mountTab()
        await wrapper.findAllComponents(Select)[0]!.vm.$emit('update:modelValue', 2)
        await flushPromises()
        expect(mocks.setTorrents).toHaveBeenCalledWith([7], { seed_ratio_mode: 2 })
    })

    it('enables the idle limit only for Custom', () => {
        mountTab({ seed_idle_mode: 1 })
        expect(input('idle-limit').element.disabled).toBe(false)
    })
})
