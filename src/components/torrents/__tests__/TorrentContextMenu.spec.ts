import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import { TorrentStatus, type Torrent } from '@/lib/types'
import { useListViewStore } from '@/stores/listView'
import TorrentContextMenu from '../TorrentContextMenu.vue'

const mocks = vi.hoisted(() => ({ torrentAction: vi.fn(), setTorrents: vi.fn() }))

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    torrentAction: mocks.torrentAction,
    setTorrents: mocks.setTorrents
}))

const TORRENTS: Torrent[] = [
    { id: 1, name: 'a', status: TorrentStatus.Download, bandwidth_priority: 1 },
    { id: 2, name: 'b', status: TorrentStatus.Seed, bandwidth_priority: 1 },
    { id: 3, name: 'c', status: TorrentStatus.Stopped }
]

const mounted: VueWrapper[] = []

function mountMenu(selected: number[]) {
    const pinia = createPinia()
    const wrapper = mount(
        defineComponent({
            setup: () => () => h(TorrentContextMenu, { torrents: TORRENTS, ref: 'menu' })
        }),
        {
            attachTo: document.body,
            global: {
                plugins: [
                    pinia,
                    PrimeVue,
                    ToastService,
                    [VueQueryPlugin, { queryClient: new QueryClient() }]
                ]
            }
        }
    )
    mounted.push(wrapper)
    useListViewStore().select(selected)
    return wrapper
}

async function openMenu(wrapper: VueWrapper) {
    const menu = wrapper.findComponent(TorrentContextMenu)
    ;(menu.vm as unknown as { show: (e: Event) => void }).show(
        new MouseEvent('contextmenu', { clientX: 5, clientY: 6 })
    )
    await nextTick()
    await flushPromises()
    return menu
}

const labels = () =>
    Array.from(document.querySelectorAll('.p-contextmenu-item-label')).map((e) => e.textContent)
const item = (text: string) =>
    Array.from(document.querySelectorAll<HTMLElement>('.p-contextmenu-item-link')).find((e) =>
        e.textContent?.includes(text)
    )!

describe('TorrentContextMenu', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.torrentAction.mockResolvedValue(undefined)
        mocks.setTorrents.mockResolvedValue(undefined)
    })
    afterEach(() => {
        mounted.splice(0).forEach((w) => w.unmount())
        document.body.innerHTML = ''
    })

    it('runs Stop on all selected torrents', async () => {
        const wrapper = mountMenu([1, 3])
        await openMenu(wrapper)
        item('Stop').click()
        await flushPromises()
        expect(mocks.torrentAction).toHaveBeenCalledWith('torrent_stop', [1, 3])
    })

    it('hides Details when more than one torrent is selected', async () => {
        const wrapper = mountMenu([1, 2])
        await openMenu(wrapper)
        expect(labels()).not.toContain('Details')
        expect(labels()).toContain('Start now')
    })

    it('shows Details for one torrent and emits its id', async () => {
        const wrapper = mountMenu([2])
        const menu = await openMenu(wrapper)
        item('Details').click()
        expect(menu.emitted('details')).toEqual([[2]])
    })

    it('checks a priority only when every selected torrent has it', async () => {
        const wrapper = mountMenu([1, 2])
        await openMenu(wrapper)
        item('Priority').click()
        await flushPromises()
        const checked = (t: string) => item(t).querySelector('.pi-check') !== null
        expect(checked('High')).toBe(true)
        expect(checked('Normal')).toBe(false)

        useListViewStore().select([1, 3])
        await flushPromises()
        expect(checked('High')).toBe(false)
    })

    it('sets a priority on the selection', async () => {
        const wrapper = mountMenu([1, 3])
        await openMenu(wrapper)
        item('Priority').click()
        await flushPromises()
        item('Low').click()
        await flushPromises()
        expect(mocks.setTorrents).toHaveBeenCalledWith([1, 3], { bandwidth_priority: -1 })
    })
})
