import { describe, it, expect, vi, beforeEach, afterEach, beforeAll, afterAll } from 'vitest'
import type { Component, Plugin } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import { parseColor } from '@/__tests__/colors'
import { compileComponentStyles, compileSheet, injectStyles } from '@/__tests__/styles'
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
import RailStats from '../RailStats.vue'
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

describe("FilterList's styles", () => {
    let removeStyles: () => void
    beforeAll(() => {
        removeStyles = injectStyles(
            compileSheet('assets/main.scss'),
            compileComponentStyles('components/rail/FilterList.vue', FilterList)
        )
    })
    afterAll(() => removeStyles())
    afterEach(() => {
        document.body.innerHTML = ''
    })

    const colorOf = (el: Element) => parseColor(getComputedStyle(el).color)

    // In the rail (the frame), the active filter's label and count take the primary's text tone,
    // as the mock draws them, about 6.47:1 on the active tint; the other rows stay in the secondary
    // text.
    it("draws the active filter in the primary's text tone, the others in the secondary", () => {
        const parent = document.body.appendChild(document.createElement('aside'))
        parent.classList.add('sidebar')
        wrapper = mount(FilterList, {
            props: {
                items: [1, 2].map((n) => ({ key: `k${n}`, label: `${n}`, count: n })),
                active: 'k1'
            },
            attachTo: parent
        })
        const [active, other] = wrapper.findAll('.filter-row')
        for (const part of ['.filter-label', '.filter-count']) {
            expect(colorOf(active!.get(part).element), part).toEqual(parseColor('#9fbbd0'))
            expect(colorOf(other!.get(part).element), part).toEqual(parseColor('#c6dceb'))
        }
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
        // Plot is 60 high with a 2 top margin. 100 000 B/s is the scale's top; 50 000 B/s is half.
        expect(y('.limit-down')).toBeCloseTo(2, 5)
        expect(y('.limit-up')).toBeCloseTo(31, 5)
    })

    it('draws the plain limit only when it is enabled', async () => {
        seed({ speed_limit_down_enabled: true, speed_limit_down: 800 })
        mountWith(SpeedGraph)
        await flushPromises()
        expect(wrapper.find('.limit-up').exists()).toBe(false)
        // 800 kB/s = 800 000 B/s sets the scale, so the line sits at the top.
        expect(y('.limit-down')).toBeCloseTo(2, 5)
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

describe('RailStats', () => {
    const seed = () => {
        qc.setQueryData(queryKeys.session, session())
        qc.setQueryData(queryKeys.stats, {
            download_speed: 1500,
            upload_speed: 500
        } as SessionStats)
    }

    it('shows the graph, then the disk line, with no toggle', async () => {
        seed()
        mountWith(RailStats)
        await flushPromises()
        const panel = wrapper.find('.rail-stats')
        const parts = Array.from(panel.element.children).map((c) => c.className)
        expect(parts).toEqual(['speed-graph', 'disk-usage'])
        expect(panel.find('.disk-usage').text()).toContain('400.00 GB free')
        expect(panel.find('button[aria-expanded]').exists()).toBe(false)
    })

    it('shows only the graph when the disk pref is off', async () => {
        const pinia = createPinia()
        setActivePinia(pinia)
        usePrefsStore().set('showDiskUsage', false)
        seed()
        wrapper = mount(RailStats, {
            global: { plugins: [PrimeVue, pinia, [VueQueryPlugin, { queryClient: qc }] as never] }
        })
        await flushPromises()
        const parts = Array.from(wrapper.find('.rail-stats').element.children)
        expect(parts.map((c) => c.className)).toEqual(['speed-graph'])
        expect(mocks.getFreeSpace).not.toHaveBeenCalled()
    })
})
