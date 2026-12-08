import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import { queryKeys } from '@/composables/queryKeys'
import { HttpError } from '@/lib/transmission'
import { TorrentStatus, type Torrent, type TorrentId } from '@/lib/types'
import TorrentDetail from '../TorrentDetail.vue'

const mocks = vi.hoisted(() => ({ getTorrents: vi.fn(), setTorrents: vi.fn() }))

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    getTorrents: mocks.getTorrents,
    setTorrents: mocks.setTorrents
}))

// The list rows the header reads, as the list poll has cached them.
const ROWS: Torrent[] = [
    {
        id: 3,
        name: 'Debian',
        status: TorrentStatus.Download,
        percent_done: 0.5,
        rate_download: 1_200_000,
        rate_upload: 250_000
    },
    {
        id: 4,
        name: 'Ubuntu',
        status: TorrentStatus.Seed,
        percent_done: 1,
        rate_download: 0,
        rate_upload: 500
    }
]

const detail = (id: TorrentId, extra: Partial<Torrent> = {}): Torrent => ({
    ...ROWS.find((t) => t.id === id)!,
    tracker_list: `https://tracker-${id}.example/announce`,
    tracker_stats: [],
    ...extra
})

function mountDetail(id: TorrentId = 3) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    queryClient.setQueryData(queryKeys.torrents, ROWS)
    const wrapper = mount(TorrentDetail, {
        props: { id },
        attachTo: document.body,
        global: {
            plugins: [createPinia(), PrimeVue, ToastService, [VueQueryPlugin, { queryClient }]]
        }
    })
    return Object.assign(wrapper, { queryClient })
}

const tab = (wrapper: ReturnType<typeof mountDetail>, name: string) =>
    wrapper.findAll('[role="tab"]').find((t) => t.text() === name)!

describe('TorrentDetail', () => {
    beforeEach(() => {
        localStorage.clear()
        mocks.getTorrents.mockReset()
        mocks.setTorrents.mockReset()
        mocks.getTorrents.mockImplementation(async (_fields: string[], ids: TorrentId[]) => ({
            torrents: [detail(ids[0])]
        }))
        mocks.setTorrents.mockResolvedValue(undefined)
    })

    it('shows the name, status and progress', async () => {
        const wrapper = mountDetail()
        await flushPromises()
        expect(wrapper.find('h2').text()).toBe('Debian')
        expect(wrapper.text()).toContain('Downloading')
        expect(wrapper.text()).toContain('50.0%')
        expect(wrapper.text()).toContain('General')
    })

    // The header comes from the list row, which the list poll already has.
    it('heads with the list row before the detail has loaded, and as the id changes', async () => {
        mocks.getTorrents.mockReturnValue(new Promise(() => {}))
        const wrapper = mountDetail()
        await flushPromises()
        expect(wrapper.find('h2').text()).toBe('Debian')
        expect(wrapper.find('[role="status"]').text()).toContain('Loading')

        await wrapper.setProps({ id: 4 })
        expect(wrapper.find('h2').text()).toBe('Ubuntu')
        expect(wrapper.text()).toContain('Seeding')
    })

    // The speeds the list row carries, in the table's colours; they follow a change of id too.
    it("heads with the row's down and up speeds", async () => {
        const wrapper = mountDetail()
        await flushPromises()
        const down = () => wrapper.find('[aria-label="Download speed"] + .cell-text')
        const up = () => wrapper.find('[aria-label="Upload speed"] + .cell-text')
        expect(down().text()).toBe('1.2 MB/s')
        expect(down().classes()).toContain('speed-down')
        expect(up().text()).toBe('250 kB/s')
        expect(up().classes()).toContain('speed-up')
        // A bare <i> with a label is not read reliably: each is an image.
        expect(wrapper.get('[aria-label="Download speed"]').attributes('role')).toBe('img')
        expect(wrapper.get('[aria-label="Upload speed"]').attributes('role')).toBe('img')

        await wrapper.setProps({ id: 4 })
        expect(down().text()).toBe('0 kB/s')
        expect(down().classes()).not.toContain('speed-down')
        expect(up().text()).toBe('0.5 kB/s')
    })

    it('says so when the torrent no longer exists', async () => {
        mocks.getTorrents.mockResolvedValue({ torrents: [] })
        const wrapper = mountDetail()
        await flushPromises()
        expect(wrapper.text()).toContain('This torrent no longer exists.')
    })

    it('says why when the first fetch fails', async () => {
        mocks.getTorrents.mockRejectedValue(new HttpError(502))
        const wrapper = mountDetail()
        await flushPromises()
        expect(wrapper.find('.state').text()).toBe('HTTP 502')
    })

    it('focuses its heading on request', async () => {
        const wrapper = mountDetail()
        await flushPromises()
        wrapper.vm.focusHeading()
        expect(document.activeElement).toBe(wrapper.find('h2').element)
    })

    it('keeps the open tab when the torrent changes', async () => {
        const wrapper = mountDetail()
        await flushPromises()
        await tab(wrapper, 'Trackers').trigger('click')
        expect(tab(wrapper, 'Trackers').attributes('aria-selected')).toBe('true')

        await wrapper.setProps({ id: 4 })
        await flushPromises()
        expect(tab(wrapper, 'Trackers').attributes('aria-selected')).toBe('true')
        expect(wrapper.find('[data-testid="edit-trackers"]').exists()).toBe(true)
    })

    // A tab's own state is the torrent's: an edit begun on one must never save onto the next.
    it("drops a tab's open edit when the torrent changes", async () => {
        const wrapper = mountDetail()
        await flushPromises()
        // The next torrent's detail is cached, so the tabs stay up across the change.
        wrapper.queryClient.setQueryData(queryKeys.torrentDetail(4), detail(4))
        await tab(wrapper, 'Trackers').trigger('click')
        await wrapper.find('[data-testid="edit-trackers"]').trigger('click')
        expect(wrapper.find('textarea').element.value).toBe('https://tracker-3.example/announce')

        await wrapper.setProps({ id: 4 })
        await flushPromises()
        expect(wrapper.find('textarea').exists()).toBe(false)
        expect(wrapper.find('[data-testid="save-trackers"]').exists()).toBe(false)
        expect(mocks.setTorrents).not.toHaveBeenCalled()
    })
})
