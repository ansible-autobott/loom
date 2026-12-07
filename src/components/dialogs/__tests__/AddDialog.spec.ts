import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import AddDialog from '../AddDialog.vue'

const mocks = vi.hoisted(() => ({
    addTorrent: vi.fn(),
    getSession: vi.fn(),
    getTorrents: vi.fn()
}))

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    addTorrent: mocks.addTorrent,
    getSession: mocks.getSession,
    getTorrents: mocks.getTorrents
}))

const mounted: VueWrapper[] = []

function mountIt(files: File[] = []) {
    const wrapper = mount(AddDialog, {
        props: { files },
        attachTo: document.body,
        global: {
            plugins: [
                createPinia(),
                PrimeVue,
                ToastService,
                [VueQueryPlugin, { queryClient: new QueryClient() }]
            ]
        }
    })
    mounted.push(wrapper)
    return wrapper
}

const addButton = () =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('.p-dialog-footer button')).find(
        (b) => b.textContent?.trim() === 'Add'
    )!
const textarea = () => document.querySelector<HTMLTextAreaElement>('textarea')!
async function typeLines(text: string) {
    textarea().value = text
    textarea().dispatchEvent(new Event('input', { bubbles: true }))
    await flushPromises()
}
const destination = () => document.querySelector<HTMLInputElement>('.p-autocomplete input')!

describe('AddDialog', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.addTorrent.mockResolvedValue({})
        mocks.getTorrents.mockResolvedValue({
            torrents: [{ id: 1, name: 'x', status: 0, labels: ['known'] }]
        })
        mocks.getSession.mockResolvedValue({ download_dir: '/dl', start_added_torrents: true })
    })
    afterEach(() => {
        mounted.splice(0).forEach((w) => w.unmount())
        document.body.innerHTML = ''
    })

    it('sends one add per entry with paused = !start', async () => {
        const wrapper = mountIt()
        await flushPromises()
        await typeLines('magnet:?xt=urn:btih:x\nhttps://h/t.torrent')
        addButton().click()
        await flushPromises()
        expect(mocks.addTorrent).toHaveBeenCalledTimes(2)
        expect(mocks.addTorrent).toHaveBeenCalledWith({
            filename: 'magnet:?xt=urn:btih:x',
            download_dir: '/dl',
            labels: [],
            paused: false,
            bandwidth_priority: 0
        })
        expect(mocks.addTorrent.mock.calls[1][0].filename).toBe('https://h/t.torrent')
        expect(wrapper.emitted('close')).toHaveLength(1)
    })

    it('adds a label typed but not confirmed with Enter', async () => {
        mountIt()
        await flushPromises()
        await typeLines('magnet:?xt=urn:btih:x')
        const labels = document.querySelector<HTMLInputElement>('input[placeholder="Add a label"]')!
        labels.focus()
        labels.value = 'fresh'
        labels.dispatchEvent(new Event('input', { bubbles: true }))
        await flushPromises()
        addButton().click()
        await flushPromises()
        expect(mocks.addTorrent.mock.calls[0][0].labels).toEqual(['fresh'])
    })

    it('starts paused when Start torrent is unchecked', async () => {
        mountIt()
        await flushPromises()
        await typeLines('magnet:?xt=urn:btih:x')
        document.querySelector<HTMLInputElement>('input[type=checkbox]')!.click()
        await flushPromises()
        addButton().click()
        await flushPromises()
        expect(mocks.addTorrent.mock.calls[0][0].paused).toBe(true)
    })

    it('lists invalid lines and does not send them', async () => {
        mountIt()
        await flushPromises()
        await typeLines('foo\nmagnet:?xt=urn:btih:x')
        expect(document.body.textContent).toContain('foo')
        expect(document.body.textContent).toContain('Not a valid')
        addButton().click()
        await flushPromises()
        expect(mocks.addTorrent).toHaveBeenCalledTimes(1)
    })

    it('disables Add with nothing valid, and with an empty destination', async () => {
        mountIt()
        await flushPromises()
        expect(addButton().disabled).toBe(true)
        await typeLines('foo')
        expect(addButton().disabled).toBe(true)
        await typeLines('magnet:?xt=urn:btih:x')
        expect(addButton().disabled).toBe(false)
        destination().value = '  '
        destination().dispatchEvent(new Event('input', { bubbles: true }))
        await flushPromises()
        expect(addButton().disabled).toBe(true)
    })

    it('sends dropped torrent files as metainfo and rejects other files', async () => {
        mountIt([new File(['hello'], 'a.torrent'), new File(['x'], 'notes.txt')])
        await flushPromises()
        expect(document.body.textContent).toContain('notes.txt')
        addButton().click()
        await vi.waitFor(() => expect(mocks.addTorrent).toHaveBeenCalledTimes(1))
        expect(mocks.addTorrent.mock.calls[0][0]).toMatchObject({
            metainfo: 'aGVsbG8=',
            download_dir: '/dl',
            paused: false
        })
    })

    it('fills the destination from the session when it arrives late, unless edited', async () => {
        let resolve!: (v: unknown) => void
        mocks.getSession.mockReturnValue(new Promise((r) => (resolve = r)))
        mountIt()
        await flushPromises()
        expect(destination().value).toBe('')
        resolve({ download_dir: '/late', start_added_torrents: false })
        await flushPromises()
        expect(destination().value).toBe('/late')
    })

    it('keeps a destination the user edited when the session arrives', async () => {
        let resolve!: (v: unknown) => void
        mocks.getSession.mockReturnValue(new Promise((r) => (resolve = r)))
        mountIt()
        await flushPromises()
        destination().value = '/mine'
        destination().dispatchEvent(new Event('input', { bubbles: true }))
        await flushPromises()
        resolve({ download_dir: '/late', start_added_torrents: true })
        await flushPromises()
        expect(destination().value).toBe('/mine')
    })
})
