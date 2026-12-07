import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { Component, Plugin } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import { queryKeys } from '@/composables/queryKeys'
import { resetSpeedHistory, speedSamples } from '@/composables/useSpeedHistory'
import { UNLABELED } from '@/lib/filters'
import type { Session, SessionStats, Torrent } from '@/lib/types'
import { useListViewStore } from '@/stores/listView'
import { usePrefsStore } from '@/stores/prefs'
import DiskUsage from '../DiskUsage.vue'
import FilterList from '../FilterList.vue'
import LabelFilters from '../LabelFilters.vue'
import PriorityFilters from '../PriorityFilters.vue'
import SpeedGraph from '../SpeedGraph.vue'
import TrackerFilters from '../TrackerFilters.vue'

const mocks = vi.hoisted(() => ({ getFreeSpace: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    getFreeSpace: mocks.getFreeSpace
}))

let wrapper: VueWrapper
let qc: QueryClient

function mountWith(component: Component, props: Record<string, unknown> = {}) {
    const plugins: Plugin[] = [
        PrimeVue,
        ToastService,
        createPinia(),
        [VueQueryPlugin, { queryClient: qc }] as never
    ]
    wrapper = mount(component, { props, global: { plugins } })
    return wrapper
}

const session = (extra: Partial<Session> = {}) =>
    ({
        download_dir: '/data',
        alt_speed_enabled: false,
        alt_speed_down: 100,
        alt_speed_up: 50,
        speed_limit_down: 800,
        speed_limit_down_enabled: false,
        speed_limit_up: 400,
        speed_limit_up_enabled: false,
        ...extra
    }) as Session

const t = (id: number, extra: Partial<Torrent> = {}): Torrent => ({ id, ...extra }) as Torrent

beforeEach(() => {
    setActivePinia(createPinia())
    qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    resetSpeedHistory()
    mocks.getFreeSpace.mockReset()
    mocks.getFreeSpace.mockResolvedValue({ path: '/data', size_bytes: 400e9, total_size: 1000e9 })
})
afterEach(() => wrapper.unmount())

describe('FilterList', () => {
    const items = [1, 2, 3, 4, 5].map((n) => ({ key: `k${n}`, label: `Item ${n}`, count: n }))

    it('keeps an active item beyond the limit visible', async () => {
        mountWith(FilterList, { items, active: 'k5', limit: 3 })
        const rows = wrapper.findAll('.filter-row').map((r) => r.find('.filter-label').text())
        expect(rows).toEqual(['Item 1', 'Item 2', 'Item 3', 'Item 5'])
        // The active item is not counted among the hidden ones.
        expect(wrapper.find('.filter-more').text()).toBe('Show 1 more')
    })

    it('shows no toggle when only the active item is hidden', () => {
        mountWith(FilterList, { items: items.slice(0, 4), active: 'k4', limit: 3 })
        expect(wrapper.findAll('.filter-row')).toHaveLength(4)
        expect(wrapper.find('.filter-more').exists()).toBe(false)
    })
})

describe('LabelFilters and TrackerFilters', () => {
    const torrents = [
        t(1, { labels: ['a', 'b'] }),
        t(2, { labels: ['a'] }),
        t(3, { labels: ['c'] }),
        t(4, { labels: ['d'] }),
        t(5, {})
    ]

    it('shows 3 labels and a show-more toggle', async () => {
        const { countBy } = await import('@/lib/filters')
        mountWith(LabelFilters, { counts: countBy(torrents) })
        const rows = wrapper.findAll('.filter-row').map((r) => r.find('.filter-label').text())
        expect(rows).toEqual(['All', 'a', 'b', 'c'])
        const more = wrapper.find('.filter-more')
        expect(more.text()).toBe('Show 2 more')
        await more.trigger('click')
        const all = wrapper.findAll('.filter-row').map((r) => r.find('.filter-label').text())
        expect(all).toEqual(['All', 'a', 'b', 'c', 'd', 'Unlabeled'])
    })

    it('sets and clears the label filter', async () => {
        const { countBy } = await import('@/lib/filters')
        mountWith(LabelFilters, { counts: countBy(torrents) })
        const store = useListViewStore()
        await wrapper.findAll('.filter-row')[1].trigger('click')
        expect(store.filters.label).toBe('a')
        await wrapper.findAll('.filter-row')[0].trigger('click')
        expect(store.filters.label).toBeNull()
        store.setFilter('label', UNLABELED)
        await flushPromises()
        expect(wrapper.find('.filter-row.active').exists()).toBe(true)
    })

    it('lists tracker hosts and clears with All', async () => {
        const { countBy } = await import('@/lib/filters')
        const list = [
            t(1, { trackers: [{ announce: 'http://tracker.one.org/a' }] as never }),
            t(2, { trackers: [{ announce: 'http://two.org/a' }] as never }),
            t(3, { trackers: [{ announce: 'http://two.org/a' }] as never })
        ]
        mountWith(TrackerFilters, { counts: countBy(list) })
        const rows = wrapper.findAll('.filter-row').map((r) => r.text())
        expect(rows).toEqual(['All3', 'two.org2', 'one.org1'])
        const store = useListViewStore()
        await wrapper.findAll('.filter-row')[1].trigger('click')
        expect(store.filters.tracker).toBe('two.org')
        await wrapper.findAll('.filter-row')[0].trigger('click')
        expect(store.filters.tracker).toBeNull()
    })
})

describe('PriorityFilters', () => {
    it('sets the priority filter', async () => {
        const { countBy } = await import('@/lib/filters')
        mountWith(PriorityFilters, {
            counts: countBy([t(1, { bandwidth_priority: 1 }), t(2, { bandwidth_priority: 0 })])
        })
        const rows = wrapper.findAll('.filter-row').map((r) => r.text())
        expect(rows).toEqual(['All2', 'High1', 'Normal1', 'Low0'])
        await wrapper.findAll('.filter-row')[1].trigger('click')
        expect(useListViewStore().filters.priority).toBe(1)
        await wrapper.findAll('.filter-row')[3].trigger('click')
        expect(useListViewStore().filters.priority).toBe(-1)
        await wrapper.findAll('.filter-row')[0].trigger('click')
        expect(useListViewStore().filters.priority).toBeNull()
    })
})

describe('SpeedGraph', () => {
    const seed = (s: Partial<Session>) => {
        qc.setQueryData(queryKeys.session, session(s))
        qc.setQueryData(queryKeys.stats, {
            download_speed: 1500,
            upload_speed: 500
        } as SessionStats)
    }
    const y = (sel: string) => Number(wrapper.find(sel).attributes('y1'))

    it('draws the alt limit when alt speeds are on', async () => {
        seed({ alt_speed_enabled: true, alt_speed_down: 100, alt_speed_up: 50 })
        mountWith(SpeedGraph)
        await flushPromises()
        // 100 000 B/s is the scale's top; 50 000 B/s sits at half of the plot.
        const top = y('.limit-down')
        const mid = y('.limit-up')
        const bottom = Number(wrapper.find('svg').attributes('viewBox')!.split(' ')[3])
        expect(top).toBeLessThan(mid)
        expect((bottom - mid) / (bottom - top)).toBeCloseTo(0.5, 1)
    })

    it('draws the plain limit only when it is enabled', async () => {
        seed({ speed_limit_down_enabled: true, speed_limit_down: 800 })
        mountWith(SpeedGraph)
        await flushPromises()
        expect(wrapper.find('.limit-down').exists()).toBe(true)
        expect(wrapper.find('.limit-up').exists()).toBe(false)
    })

    it('draws no limit line when limits are off', async () => {
        seed({})
        mountWith(SpeedGraph)
        await flushPromises()
        expect(wrapper.find('.limit-down').exists()).toBe(false)
        expect(wrapper.find('.limit-up').exists()).toBe(false)
    })

    it('labels the graph and shows the current speeds', async () => {
        seed({})
        mountWith(SpeedGraph)
        await flushPromises()
        expect(wrapper.find('svg').attributes('aria-label')).toBeTruthy()
        expect(wrapper.text()).toContain('1.5 kB/s')
        expect(wrapper.text()).toContain('0.5 kB/s')
    })

    it('swaps the series classes with switchSpeedColors', async () => {
        seed({})
        mountWith(SpeedGraph)
        await flushPromises()
        expect(wrapper.find('.series-down').classes()).toContain('speed-down')
        usePrefsStore().set('switchSpeedColors', true)
        await flushPromises()
        expect(wrapper.find('.series-down').classes()).toContain('speed-up')
    })

    it('plots the samples useSpeedHistory recorded', async () => {
        seed({})
        speedSamples.value = [
            { t: Date.now() - 2000, down: 1000, up: 0 },
            { t: Date.now(), down: 2000, up: 0 }
        ]
        mountWith(SpeedGraph)
        await flushPromises()
        expect(wrapper.find('.series-down .line').attributes('d')).toMatch(/^M[\d.]+,[\d.]+ L/)
    })
})

describe('DiskUsage', () => {
    const mountDisk = async (extra: Partial<Session> = {}) => {
        qc.setQueryData(queryKeys.session, session(extra))
        mountWith(DiskUsage)
        await flushPromises()
    }

    it('shows free and total space with a bar of the used part', async () => {
        await mountDisk()
        expect(wrapper.text()).toContain('400.00 GB free of 1.00 TB')
        expect(wrapper.find('.disk-fill').attributes('style')).toContain('width: 60%')
    })

    it('hides disk usage when the pref is off', async () => {
        const pinia = createPinia()
        setActivePinia(pinia)
        usePrefsStore().set('showDiskUsage', false)
        qc.setQueryData(queryKeys.session, session())
        wrapper = mount(DiskUsage, {
            global: { plugins: [PrimeVue, pinia, [VueQueryPlugin, { queryClient: qc }] as never] }
        })
        await flushPromises()
        expect(wrapper.text()).toBe('')
        expect(mocks.getFreeSpace).not.toHaveBeenCalled()
    })

    it('says so when the free space cannot be read', async () => {
        mocks.getFreeSpace.mockRejectedValue(new Error('nope'))
        await mountDisk()
        expect(wrapper.text()).toContain('Disk usage unavailable')
    })
})
