import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import PrimeVue from 'primevue/config'
import Select from 'primevue/select'
import ToastService from 'primevue/toastservice'
import { createAppRouter } from '@/router'
import { queryKeys } from '@/composables/queryKeys'
import { HttpError } from '@/lib/transmission'
import { TorrentStatus, type Torrent } from '@/lib/types'
import { usePrefsStore } from '@/stores/prefs'
import { useListViewStore } from '@/stores/listView'
import TorrentDetailDialog from '@/components/detail/TorrentDetailDialog.vue'
import TorrentTable from '@/components/torrents/TorrentTable.vue'
import TorrentsView from '../TorrentsView.vue'

const mocks = vi.hoisted(() => ({
    getTorrents: vi.fn(),
    getSession: vi.fn(),
    getSessionStats: vi.fn(),
    setSession: vi.fn(),
    sessionGeneration: vi.fn()
}))

const viewport = vi.hoisted(() => ({ mobile: false }))

vi.mock('@/composables/useBreakpoints', async () => {
    const { ref } = await import('vue')
    return {
        useBreakpoints: () => ({
            isMobile: ref(viewport.mobile),
            isTablet: ref(false),
            isDesktop: ref(!viewport.mobile)
        })
    }
})

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    getTorrents: mocks.getTorrents,
    getSession: mocks.getSession,
    getSessionStats: mocks.getSessionStats,
    setSession: mocks.setSession,
    sessionGeneration: mocks.sessionGeneration
}))

const TORRENTS: Torrent[] = [
    { id: 1, name: 'ubuntu-24.04.iso', status: TorrentStatus.Download, percent_done: 0.5 },
    { id: 2, name: 'debian-13-netinst.iso', status: TorrentStatus.Seed, percent_done: 1 },
    { id: 3, name: 'archlinux-2026.12.iso', status: TorrentStatus.Stopped, percent_done: 0.2 }
]

const SESSION = {
    alt_speed_enabled: false,
    alt_speed_down: 50,
    alt_speed_up: 20,
    alt_speed_time_enabled: true,
    alt_speed_time_begin: 1320,
    alt_speed_time_end: 390
}

// The shell's teleport targets around the view, as App.vue draws them.
const Host = defineComponent({
    setup: () => () =>
        h('div', [
            h('div', { id: 'topbar-left' }),
            h('div', { id: 'topbar-center' }),
            h('div', { id: 'topbar-right' }),
            h('div', { id: 'rail' }),
            h(TorrentsView)
        ])
})

const mounted: VueWrapper[] = []

async function mountView() {
    const router = createAppRouter()
    await router.push('/')
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = mount(Host, {
        attachTo: document.body,
        global: {
            // The table needs a laid-out box; its own spec covers it. Here only its input matters.
            stubs: { TorrentTable: true },
            plugins: [
                createPinia(),
                PrimeVue,
                ToastService,
                [VueQueryPlugin, { queryClient }],
                router
            ]
        }
    })
    mounted.push(wrapper)
    await flushPromises()
    return Object.assign(wrapper, { queryClient })
}

const tableNames = (wrapper: VueWrapper) =>
    (wrapper.findComponent(TorrentTable).props('torrents') as Torrent[]).map((t) => t.name)

describe('TorrentsView', () => {
    beforeEach(() => {
        expect(document.body.innerHTML).toBe('')
        localStorage.clear()
        vi.clearAllMocks()
        viewport.mobile = false
        mocks.getTorrents.mockResolvedValue({ torrents: TORRENTS })
        mocks.getSession.mockResolvedValue(SESSION)
        mocks.getSessionStats.mockResolvedValue({ download_speed: 1_200_000, upload_speed: 0 })
        mocks.setSession.mockResolvedValue(undefined)
        mocks.sessionGeneration.mockReturnValue(0)
    })
    afterEach(() => {
        mounted.splice(0).forEach((w) => w.unmount())
        document.body.innerHTML = ''
        vi.restoreAllMocks()
    })

    it('narrows the table when a status filter is clicked', async () => {
        const wrapper = await mountView()
        expect(tableNames(wrapper)).toHaveLength(3)

        const seeding = wrapper.findAll('#rail button').find((b) => b.text().includes('Seeding'))!
        expect(seeding.text()).toContain('1')
        await seeding.trigger('click')

        expect(tableNames(wrapper)).toEqual(['debian-13-netinst.iso'])
        expect(seeding.attributes('aria-pressed')).toBe('true')
        // Counts stay over the whole list.
        const all = wrapper.findAll('#rail button').find((b) => b.text().includes('All'))!
        expect(all.text()).toContain('3')
    })

    it('narrows by search', async () => {
        const wrapper = await mountView()
        await wrapper.find('#topbar-center input').setValue('arch')
        await vi.waitFor(() => expect(tableNames(wrapper)).toEqual(['archlinux-2026.12.iso']))
    })

    it('toggles alt speeds', async () => {
        const wrapper = await mountView()
        const turtle = wrapper.find('#topbar-right button.turtle')
        expect(turtle.attributes('aria-pressed')).toBe('false')
        expect(turtle.attributes('disabled')).toBeUndefined()

        await turtle.trigger('click')
        await flushPromises()
        expect(mocks.setSession).toHaveBeenCalledWith({ alt_speed_enabled: true })
    })

    it('describes the alt speeds and their schedule in the turtle tooltip', async () => {
        const wrapper = await mountView()
        await wrapper.find('#topbar-right button.turtle').trigger('mouseenter')
        await vi.waitFor(() => expect(document.querySelector('.p-tooltip')).not.toBeNull())
        const text = document.querySelector('.p-tooltip')!.textContent
        expect(text).toContain('50 kB/s')
        expect(text).toContain('20 kB/s')
        expect(text).toContain('22:00–06:30')
    })

    it('disables the turtle until the session has loaded', async () => {
        mocks.getSession.mockReturnValue(new Promise(() => {}))
        const wrapper = await mountView()
        expect(wrapper.find('#topbar-right button.turtle').attributes('disabled')).toBeDefined()
    })

    it('shows speeds from session stats', async () => {
        const wrapper = await mountView()
        expect(wrapper.find('#topbar-right').text()).toContain('1.2 MB/s')
    })

    it('leads the rail with the stats panel, which has no toggle', async () => {
        const wrapper = await mountView()
        const first = wrapper.find('#rail').element.firstElementChild!
        expect(first.classList.contains('rail-stats')).toBe(true)
        expect(first.querySelector('svg[role="img"]')).not.toBeNull()
        expect(first.querySelector('button[aria-expanded]')).toBeNull()
    })

    // The table's headers sort on a desktop.
    it('draws no sort control in the desktop top bar', async () => {
        const wrapper = await mountView()
        expect(wrapper.find('#topbar-left .sort-control').exists()).toBe(false)
    })

    // A phone's table draws no headers: the sort lives in the Filters sheet.
    it('sorts from the sort control in the phone sheet', async () => {
        viewport.mobile = true
        const wrapper = await mountView()
        const prefs = usePrefsStore()
        expect(prefs.prefs.sortDirection).toBe('desc')
        await wrapper.find('#rail .sort-control button.sort-direction').trigger('click')
        expect(prefs.prefs.sortDirection).toBe('asc')

        expect(prefs.prefs.sortColumn).toBe('progress')
        const column = wrapper
            .findAllComponents(Select)
            .find((s) => s.classes('sort-column') && s.element.closest('#rail'))!
        await column.vm.$emit('update:modelValue', 'name')
        expect(prefs.prefs.sortColumn).toBe('name')
    })

    // On a phone the panel leads the sheet and carries the speeds: no second readout under it.
    it('leads the phone sheet with the stats panel, then the sort control', async () => {
        viewport.mobile = true
        const wrapper = await mountView()
        const rail = wrapper.find('#rail').element
        expect(rail.children[0]!.classList.contains('rail-stats')).toBe(true)
        expect(rail.children[1]!.classList.contains('rail-phone-controls')).toBe(true)
        expect(rail.children[0]!.textContent).toContain('1.2 MB/s')
        expect(wrapper.find('#rail .speed-readout').exists()).toBe(false)
        expect(wrapper.find('#rail .sort-control').exists()).toBe(true)
    })

    it('shows a loading state until the first list arrives', async () => {
        mocks.getTorrents.mockReturnValue(new Promise(() => {}))
        const wrapper = await mountView()
        expect(wrapper.find('.torrents-loading').exists()).toBe(true)
        expect(wrapper.findComponent(TorrentTable).exists()).toBe(false)
    })

    it('shows why the first load failed, steadily while it retries', async () => {
        mocks.getTorrents.mockRejectedValue(new HttpError(401))
        const wrapper = await mountView()
        const state = () => ({
            error: wrapper.find('.torrents-error').exists()
                ? wrapper.find('.torrents-error').text()
                : null,
            spinner: wrapper.find('.torrents-loading').exists(),
            table: wrapper.findComponent(TorrentTable).exists()
        })
        const failed = {
            error: 'Transmission rejected the credentials. Retrying…',
            spinner: false,
            table: false
        }
        expect(state()).toEqual(failed)

        // A retry in flight: no spinner, no empty table in between.
        const retry = Promise.withResolvers<never>()
        mocks.getTorrents.mockReturnValue(retry.promise)
        void wrapper.queryClient.refetchQueries({ queryKey: queryKeys.torrents })
        await flushPromises()
        expect(state()).toEqual(failed)

        retry.reject(new HttpError(401))
        await flushPromises()
        expect(state()).toEqual(failed)

        mocks.getTorrents.mockResolvedValue({ torrents: TORRENTS })
        await wrapper.queryClient.refetchQueries({ queryKey: queryKeys.torrents })
        await flushPromises()
        expect(state()).toEqual({ error: null, spinner: false, table: true })
    })

    it('opens Remove for the selection on Delete, but not from a field', async () => {
        const wrapper = await mountView()
        useListViewStore().select([1, 2])

        await wrapper.find('#topbar-center input').trigger('keydown', { key: 'Delete' })
        expect(document.body.textContent).not.toContain('Remove torrents')

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }))
        await flushPromises()
        expect(document.body.textContent).toContain('Remove torrents')
    })

    // After a restart that renumbers inside the old id range, id 1 is another torrent: a kept
    // selection or an open dialog would act on it.
    it('drops the selection and closes the detail after a daemon restart', async () => {
        const wrapper = await mountView()
        const listView = useListViewStore()
        listView.select([1, 2])
        wrapper.findComponent(TorrentTable).vm.$emit('open', 1)
        await flushPromises()
        expect(wrapper.findComponent(TorrentDetailDialog).exists()).toBe(true)

        const renumbered: Torrent[] = [
            { id: 1, name: 'fedora-41.iso', status: TorrentStatus.Seed, percent_done: 1 },
            { id: 2, name: 'mint-22.iso', status: TorrentStatus.Stopped, percent_done: 0 }
        ]
        mocks.getTorrents.mockResolvedValue({ torrents: renumbered, removed: [] })
        mocks.sessionGeneration.mockReturnValue(1)
        await wrapper.queryClient.refetchQueries({ queryKey: queryKeys.torrents })
        await flushPromises()

        expect(tableNames(wrapper).sort()).toEqual(['fedora-41.iso', 'mint-22.iso'])
        expect(listView.selection.size).toBe(0)
        expect(wrapper.findComponent(TorrentDetailDialog).exists()).toBe(false)
    })
})
