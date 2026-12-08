import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { Plugin } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import type { Peer, Torrent, TrackerStat } from '@/lib/types'
import { resetCountryCache } from '@/lib/geo'
import { usePrefsStore } from '@/stores/prefs'
import PeersTab from '../PeersTab.vue'
import TrackersTab from '../TrackersTab.vue'

const mocks = vi.hoisted(() => ({ setTorrents: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    setTorrents: mocks.setTorrents
}))

const peer = (address: string, down: number, extra: Partial<Peer> = {}): Peer =>
    ({
        address,
        client_name: 'qB',
        progress: 0.5,
        rate_to_client: down,
        rate_to_peer: 0,
        is_encrypted: false,
        flag_str: 'D',
        ...extra
    }) as Peer

const tracker = (tier: number, announce: string, extra: Partial<TrackerStat> = {}): TrackerStat =>
    ({
        id: tier,
        tier,
        announce,
        last_announce_result: 'Success',
        last_announce_time: 0,
        next_announce_time: 0,
        seeder_count: 5,
        leecher_count: -1,
        download_count: 3,
        ...extra
    }) as TrackerStat

let wrapper: VueWrapper
const plugins = (pinia = createPinia()): [Plugin, Plugin, Plugin, [Plugin, unknown]] => [
    PrimeVue,
    ToastService,
    pinia,
    [VueQueryPlugin, { queryClient: new QueryClient() }]
]

beforeEach(() => {
    setActivePinia(createPinia())
    resetCountryCache()
    mocks.setTorrents.mockReset()
    mocks.setTorrents.mockResolvedValue(undefined)
})
afterEach(() => {
    wrapper.unmount()
    vi.unstubAllGlobals()
})

describe('PeersTab', () => {
    const mountPeers = (t: Torrent) => {
        wrapper = mount(PeersTab, { props: { torrent: t }, global: { plugins: plugins() } })
        return wrapper
    }

    it('sorts peers by download rate, fastest first', () => {
        mountPeers({
            id: 1,
            peers: [peer('1.1.1.1', 10), peer('2.2.2.2', 300), peer('3.3.3.3', 20)]
        })
        const addrs = wrapper.findAll('tbody tr').map((r) => r.find('.addr').text())
        expect(addrs).toEqual(['2.2.2.2', '3.3.3.3', '1.1.1.1'])
    })

    // One address can be two peers on two ports; keyed by address alone, their rows collide.
    it('keeps two peers on one address apart', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const peers = (a: number, b: number, x: number) => [
            peer('1.1.1.1', a, { port: 6881, client_name: 'A' }),
            peer('1.1.1.1', b, { port: 6882, client_name: 'B' }),
            peer('2.2.2.2', x, { port: 6881, client_name: 'X' })
        ]
        mountPeers({ id: 1, peers: peers(20, 10, 300) })
        // A re-sort that moves the pair past another peer, so the rows are matched by key.
        await wrapper.setProps({ torrent: { id: 1, peers: peers(500, 400, 1) } })
        const clients = wrapper.findAll('tbody tr').map((r) => r.findAll('td')[1].text())
        expect(clients).toEqual(['A', 'B', 'X'])
        expect(warn.mock.calls.flat().join(' ')).not.toContain('Duplicate keys')
        warn.mockRestore()
    })

    // A named image to assistive tech: an aria-label alone is not read on a bare <i>.
    it('marks an encrypted peer with a lock named Encrypted', () => {
        mountPeers({
            id: 1,
            peers: [peer('1.1.1.1', 2, { is_encrypted: true }), peer('2.2.2.2', 1)]
        })
        const locks = wrapper.findAll('.pi-lock')
        expect(locks).toHaveLength(1)
        expect(locks[0].attributes('role')).toBe('img')
        expect(locks[0].attributes('aria-label')).toBe('Encrypted')
    })

    it('shows a message with no peers', () => {
        mountPeers({ id: 1, peers: [] })
        expect(wrapper.text()).toContain('No peers connected.')
    })

    it('shows no flag and makes no request while lookup is off', async () => {
        const f = vi.fn()
        vi.stubGlobal('fetch', f)
        mountPeers({ id: 1, peers: [peer('1.1.1.1', 1)] })
        await flushPromises()
        expect(f).not.toHaveBeenCalled()
        expect(wrapper.find('.flag').exists()).toBe(false)
    })

    it('shows the flag with the country name when lookup is on', async () => {
        const f = vi.fn().mockResolvedValue({
            ok: true,
            json: () => Promise.resolve([{ ip: '1.1.1.1', country: 'AU', name: 'Australia' }])
        })
        vi.stubGlobal('fetch', f)
        const pinia = createPinia()
        setActivePinia(pinia)
        usePrefsStore().set('peerCountryLookup', true)
        wrapper = mount(PeersTab, {
            props: { torrent: { id: 1, peers: [peer('1.1.1.1', 1)] } },
            global: {
                plugins: plugins(pinia)
            }
        })
        await flushPromises()
        const flag = wrapper.get('.flag')
        expect(flag.attributes('title')).toBe('Australia')
        expect(flag.text()).toBe('\u{1F1E6}\u{1F1FA}')
    })
})

describe('TrackersTab', () => {
    const mountTrackers = (t: Torrent) => {
        wrapper = mount(TrackersTab, { props: { torrent: t }, global: { plugins: plugins() } })
        return wrapper
    }
    const base = (list = 'http://a.org/announce\n\nhttp://b.org/announce'): Torrent => ({
        id: 9,
        tracker_list: list,
        tracker_stats: [tracker(0, 'http://a.org/announce'), tracker(1, 'http://b.org/announce')]
    })

    it('groups rows by tier and renders missing values as a dash', () => {
        mountTrackers(base())
        expect(wrapper.text()).toContain('Tier 1')
        expect(wrapper.text()).toContain('Tier 2')
        expect(wrapper.text()).toContain('a.org')
        expect(wrapper.findAll('tbody tr')[0].text()).toContain('—')
    })

    it('saves the normalized list and leaves edit mode', async () => {
        mountTrackers(base())
        await wrapper.get('[data-testid="edit-trackers"]').trigger('click')
        await wrapper.get('textarea').setValue('  http://x.org/a \n\n\n http://y.org/b\n')
        await wrapper.get('[data-testid="save-trackers"]').trigger('click')
        await flushPromises()
        expect(mocks.setTorrents).toHaveBeenCalledWith([9], {
            tracker_list: 'http://x.org/a\n\nhttp://y.org/b'
        })
        expect(wrapper.find('textarea').exists()).toBe(false)
    })

    it('does not overwrite the textarea while editing', async () => {
        mountTrackers(base())
        await wrapper.get('[data-testid="edit-trackers"]').trigger('click')
        await wrapper.get('textarea').setValue('mine')
        await wrapper.setProps({ torrent: base('http://changed/announce') })
        expect(wrapper.get<HTMLTextAreaElement>('textarea').element.value).toBe('mine')
    })

    it('cancel discards the edit and an empty list can be saved', async () => {
        mountTrackers(base())
        await wrapper.get('[data-testid="edit-trackers"]').trigger('click')
        await wrapper.get('textarea').setValue('mine')
        await wrapper.get('[data-testid="cancel-trackers"]').trigger('click')
        expect(wrapper.find('textarea').exists()).toBe(false)
        expect(mocks.setTorrents).not.toHaveBeenCalled()
        await wrapper.get('[data-testid="edit-trackers"]').trigger('click')
        expect(wrapper.get<HTMLTextAreaElement>('textarea').element.value).toContain('a.org')
        await wrapper.get('textarea').setValue('')
        await wrapper.get('[data-testid="save-trackers"]').trigger('click')
        await flushPromises()
        expect(mocks.setTorrents).toHaveBeenCalledWith([9], { tracker_list: '' })
    })
})
