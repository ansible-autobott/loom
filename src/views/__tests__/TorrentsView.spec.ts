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
import TorrentDetailPanel from '@/components/detail/TorrentDetailPanel.vue'
import TorrentContextMenu from '@/components/torrents/TorrentContextMenu.vue'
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

// The phone's sheet moves focus as it slides in and reports its close once it has slid out: a test
// of that runs the transitions, which are stubbed otherwise.
async function mountView({ transitions = false } = {}) {
    const router = createAppRouter()
    await router.push('/')
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = mount(Host, {
        attachTo: document.body,
        global: {
            // The table needs a laid-out box; its own spec covers it. Here only its input matters.
            stubs: { TorrentTable: true, ...(transitions ? { transition: false } : {}) },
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

// The torrent the detail panel shows, or null while it is closed.
const panelId = (wrapper: VueWrapper) => {
    const panel = wrapper.findComponent(TorrentDetailPanel)
    return panel.exists() ? (panel.props('id') as number) : null
}

async function openPanel(wrapper: VueWrapper, id: number, via: 'keyboard' | 'pointer') {
    wrapper.findComponent(TorrentTable).vm.$emit('open', id, via)
    await flushPromises()
}

const keydown = (target: Element, key: string, init: KeyboardEventInit = {}) =>
    target.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
    )

// The pause, in ms, after a selection change before the open panel follows it (LOOM-140).
const FOLLOW_MS = 150

// The panel's pause runs on fake timeouts; the promises flushPromises waits on stay real.
const fakeTimeouts = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

// Lets the watchers see a change first, then lets `ms` pass.
async function wait(ms: number) {
    await flushPromises()
    vi.advanceTimersByTime(ms)
    await flushPromises()
}

// The table's scroll container, which keeps the focus while its rows come and go: the table is a
// stub here, so a stand-in.
function addGrid(wrapper: VueWrapper) {
    const grid = document.createElement('div')
    grid.setAttribute('role', 'grid')
    grid.tabIndex = 0
    wrapper.findComponent(TorrentTable).element.appendChild(grid)
    return grid
}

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
        vi.useRealTimers()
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
        await openPanel(wrapper, 1, 'pointer')
        expect(panelId(wrapper)).toBe(1)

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
        expect(panelId(wrapper)).toBeNull()
    })

    it('leaves focus where it is after a daemon restart with the panel closed', async () => {
        const wrapper = await mountView()
        const row = wrapper.findComponent(TorrentTable).element as HTMLElement
        row.tabIndex = 0
        row.focus()
        row.blur()
        expect(document.activeElement).toBe(document.body)

        mocks.sessionGeneration.mockReturnValue(1)
        await wrapper.queryClient.refetchQueries({ queryKey: queryKeys.torrents })
        await flushPromises()
        expect(document.activeElement).toBe(document.body)
    })

    describe('the detail panel', () => {
        it('opens beside the table, not over it', async () => {
            const wrapper = await mountView()
            expect(panelId(wrapper)).toBeNull()
            await openPanel(wrapper, 2, 'pointer')

            expect(panelId(wrapper)).toBe(2)
            const aside = wrapper.find('aside[aria-label="Torrent details"]')
            expect(aside.find('h2').text()).toBe('debian-13-netinst.iso')
            // Beside the table, in the same row; no dialog.
            const table = wrapper.findComponent(TorrentTable).element
            expect(aside.element.parentElement).toBe(table.closest('.dropzone')!.parentElement)
            expect(document.querySelector('.p-dialog')).toBeNull()
        })

        it('follows a selection of one row after a pause, and keeps its torrent for none or several', async () => {
            const wrapper = await mountView()
            const listView = useListViewStore()
            await openPanel(wrapper, 1, 'pointer')
            fakeTimeouts()

            listView.select([2])
            await wait(FOLLOW_MS - 1)
            expect(panelId(wrapper)).toBe(1)
            await wait(1)
            expect(panelId(wrapper)).toBe(2)

            listView.select([1, 3])
            await wait(FOLLOW_MS)
            expect(panelId(wrapper)).toBe(2)
            listView.clearSelection()
            await wait(FOLLOW_MS)
            expect(panelId(wrapper)).toBe(2)

            listView.select([3])
            await wait(FOLLOW_MS)
            expect(panelId(wrapper)).toBe(3)
        })

        // A held arrow passes row after row: the panel, which fetches its torrent, switches once,
        // where the key stops.
        it('switches once, to the last row, after quick selection changes', async () => {
            const wrapper = await mountView()
            const listView = useListViewStore()
            await openPanel(wrapper, 1, 'pointer')
            fakeTimeouts()

            const shown: (number | null)[] = []
            for (const id of [2, 3, 2, 3]) {
                listView.select([id])
                await wait(FOLLOW_MS / 3)
                shown.push(panelId(wrapper))
            }
            expect(shown).toEqual([1, 1, 1, 1])

            await wait(FOLLOW_MS - FOLLOW_MS / 3 - 1)
            expect(panelId(wrapper)).toBe(1)
            await wait(1)
            expect(panelId(wrapper)).toBe(3)
        })

        // A selection that becomes several rows before the pause ends keeps the panel's torrent.
        it('keeps its torrent when the selection grows before the pause ends', async () => {
            const wrapper = await mountView()
            const listView = useListViewStore()
            await openPanel(wrapper, 1, 'pointer')
            fakeTimeouts()

            listView.select([2])
            await wait(FOLLOW_MS / 3)
            listView.select([2, 3])
            await wait(FOLLOW_MS)
            expect(panelId(wrapper)).toBe(1)
        })

        // Enter selects the cursor row alone, then opens it: the pause after that selection
        // shows the torrent the panel opened on.
        it('shows the torrent opened with Enter once the pause has passed', async () => {
            const wrapper = await mountView()
            const listView = useListViewStore()
            listView.select([1])
            await flushPromises()
            fakeTimeouts()

            listView.select([2])
            await openPanel(wrapper, 2, 'keyboard')
            expect(panelId(wrapper)).toBe(2)
            await wait(FOLLOW_MS)
            expect(panelId(wrapper)).toBe(2)
        })

        // A pause still running when the panel closes opens nothing.
        it('drops the pause when it closes, and does not open again', async () => {
            const wrapper = await mountView()
            const listView = useListViewStore()
            await openPanel(wrapper, 1, 'pointer')
            fakeTimeouts()

            listView.select([2])
            await flushPromises()
            await wrapper.find('button[aria-label="Close details"]').trigger('click')
            expect(panelId(wrapper)).toBeNull()
            await wait(FOLLOW_MS)
            expect(panelId(wrapper)).toBeNull()
        })

        // The pause looks again when it ends: a panel closed by any way meanwhile stays closed.
        it('opens nothing when its pause ends on a closed panel', async () => {
            const wrapper = await mountView()
            const listView = useListViewStore()
            await openPanel(wrapper, 1, 'pointer')
            fakeTimeouts()

            listView.select([2])
            await flushPromises()
            // A close that leaves the pause running.
            const view = wrapper.findComponent(TorrentsView).vm as unknown as {
                detailId: number | null
            }
            view.detailId = null
            await wait(FOLLOW_MS)
            expect(panelId(wrapper)).toBeNull()
        })

        // Real timeouts, watched: an unmounted view keeps nothing running.
        it('drops the pause on unmount', async () => {
            const wrapper = await mountView()
            await openPanel(wrapper, 1, 'pointer')
            const set = vi.spyOn(globalThis, 'setTimeout')
            const clear = vi.spyOn(globalThis, 'clearTimeout')

            useListViewStore().select([2])
            await flushPromises()
            const at = set.mock.calls.findIndex(([, ms]) => ms === FOLLOW_MS)
            expect(at).toBeGreaterThanOrEqual(0)
            const pause = set.mock.results[at].value as ReturnType<typeof setTimeout>
            expect(clear).not.toHaveBeenCalledWith(pause)

            wrapper.unmount()
            mounted.splice(0)
            expect(clear).toHaveBeenCalledWith(pause)
        })

        it('does not open on a selection', async () => {
            const wrapper = await mountView()
            useListViewStore().select([2])
            await flushPromises()
            expect(panelId(wrapper)).toBeNull()
        })

        // A filter that hides the row leaves no row selected: the panel keeps its torrent.
        it('stays open on a torrent the filters hide', async () => {
            const wrapper = await mountView()
            useListViewStore().select([1])
            await openPanel(wrapper, 1, 'pointer')
            await wrapper.find('#topbar-center input').setValue('arch')
            await vi.waitFor(() => expect(tableNames(wrapper)).toEqual(['archlinux-2026.12.iso']))
            expect(panelId(wrapper)).toBe(1)
        })

        it('closes when its torrent leaves the list', async () => {
            const wrapper = await mountView()
            await openPanel(wrapper, 2, 'pointer')

            // A poll's delta: the daemon removed it.
            mocks.getTorrents.mockResolvedValue({ torrents: [], removed: [2] })
            await wrapper.queryClient.refetchQueries({ queryKey: queryKeys.torrents })
            await flushPromises()
            expect(panelId(wrapper)).toBeNull()
        })

        it('closes from its close button', async () => {
            const wrapper = await mountView()
            await openPanel(wrapper, 2, 'pointer')
            await wrapper.find('button[aria-label="Close details"]').trigger('click')
            expect(panelId(wrapper)).toBeNull()
        })

        it('opens from the context menu', async () => {
            const wrapper = await mountView()
            wrapper.findComponent(TorrentContextMenu).vm.$emit('details', 3)
            await flushPromises()
            expect(panelId(wrapper)).toBe(3)
            expect(document.activeElement?.textContent).toBe('archlinux-2026.12.iso')
        })

        it('closes on Escape, but not from a field or for a handled key', async () => {
            const wrapper = await mountView()
            await openPanel(wrapper, 2, 'pointer')
            const table = wrapper.findComponent(TorrentTable).element

            const handled = new KeyboardEvent('keydown', {
                key: 'Escape',
                bubbles: true,
                cancelable: true
            })
            handled.preventDefault()
            table.dispatchEvent(handled)
            await flushPromises()
            expect(panelId(wrapper)).toBe(2)

            const field = document.createElement('input')
            wrapper.find('aside').element.appendChild(field)
            keydown(field, 'Escape')
            await flushPromises()
            expect(panelId(wrapper)).toBe(2)

            keydown(table, 'Escape')
            await flushPromises()
            expect(panelId(wrapper)).toBeNull()
        })

        it('clears the selection and closes on Escape from anywhere in the page', async () => {
            const wrapper = await mountView()
            const listView = useListViewStore()
            listView.select([2])
            await openPanel(wrapper, 2, 'pointer')

            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
            await flushPromises()
            expect(panelId(wrapper)).toBeNull()
            expect(listView.selection.size).toBe(0)

            // From the table's grid, which leaves Escape alone.
            listView.select([2])
            await openPanel(wrapper, 2, 'pointer')
            keydown(addGrid(wrapper), 'Escape')
            await flushPromises()
            expect(panelId(wrapper)).toBeNull()
            expect(listView.selection.size).toBe(0)

            // With the panel closed, Escape still clears a selection.
            listView.select([1, 3])
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
            await flushPromises()
            expect(listView.selection.size).toBe(0)
        })

        // A sheet takes its own Escape (by the key's code) and slides out; the view leaves the key
        // to it, the selection too, as it does a dialog's.
        it('leaves Escape from inside a sheet to the sheet', async () => {
            viewport.mobile = true
            const wrapper = await mountView({ transitions: true })
            const listView = useListViewStore()
            listView.select([2])
            await openPanel(wrapper, 2, 'pointer')
            const sheet = document.querySelector('.p-drawer[aria-label="Torrent details"]')!

            keydown(sheet.querySelector('h2')!, 'Escape', { code: 'Escape' })
            await vi.waitFor(() => expect(panelId(wrapper)).toBeNull())
            expect(listView.selection.size).toBe(1)
        })

        it('leaves the selection to a dialog that takes Escape', async () => {
            await mountView()
            const listView = useListViewStore()
            listView.select([1, 2])
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }))
            await flushPromises()
            expect(document.body.textContent).toContain('Remove torrents')

            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
            await flushPromises()
            expect(listView.selection.size).toBe(2)
        })

        it('leaves Delete to the selection while open, but not from inside the panel', async () => {
            const wrapper = await mountView()
            useListViewStore().select([1, 2])
            await openPanel(wrapper, 2, 'pointer')

            keydown(wrapper.find('aside h2').element, 'Delete')
            await flushPromises()
            expect(document.body.textContent).not.toContain('Remove torrents')

            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }))
            await flushPromises()
            expect(document.body.textContent).toContain('Remove torrents')
            // Remove opens over the panel, which stays.
            expect(panelId(wrapper)).toBe(2)
        })

        // A click on the panel's text focuses the panel itself, not the page: its keys stay its own.
        it('takes focus on a click on its text, and leaves Delete to it', async () => {
            const wrapper = await mountView()
            useListViewStore().select([1, 2])
            await openPanel(wrapper, 2, 'pointer')
            const aside = wrapper.find<HTMLElement>('aside[aria-label="Torrent details"]')
            expect(aside.attributes('tabindex')).toBe('-1')

            aside.element.focus()
            expect(document.activeElement).toBe(aside.element)
            keydown(document.activeElement!, 'Delete')
            await flushPromises()
            expect(document.body.textContent).not.toContain('Remove torrents')
        })

        // The table's own spec has the rows; its stub here stands in for the focused row.
        it('takes focus when opened by keyboard and gives it back on close', async () => {
            const wrapper = await mountView()
            const row = wrapper.findComponent(TorrentTable).element as HTMLElement
            row.tabIndex = 0
            row.focus()

            await openPanel(wrapper, 2, 'keyboard')
            const heading = wrapper.find('aside h2').element
            expect(document.activeElement).toBe(heading)

            keydown(heading, 'Escape')
            await flushPromises()
            expect(panelId(wrapper)).toBeNull()
            expect(document.activeElement).toBe(row)
        })

        // The element focus came from can be gone by then (a header cell, which the phone's layout
        // drops):
        // focus goes to the table's grid instead of the page.
        it("gives focus back to the table's grid once the element it came from is gone", async () => {
            const wrapper = await mountView()
            const grid = addGrid(wrapper)
            const gone = document.createElement('div')
            gone.tabIndex = 0
            wrapper.findComponent(TorrentTable).element.appendChild(gone)
            gone.focus()

            await openPanel(wrapper, 2, 'keyboard')
            const heading = wrapper.find('aside h2').element
            expect(document.activeElement).toBe(heading)
            gone.remove()

            keydown(heading, 'Escape')
            await flushPromises()
            expect(panelId(wrapper)).toBeNull()
            expect(document.activeElement).toBe(grid)
        })

        it('gives focus back to the grid it came from', async () => {
            const wrapper = await mountView()
            const grid = addGrid(wrapper)
            grid.focus()

            await openPanel(wrapper, 2, 'keyboard')
            const heading = wrapper.find('aside h2').element
            expect(document.activeElement).toBe(heading)

            keydown(heading, 'Escape')
            await flushPromises()
            expect(panelId(wrapper)).toBeNull()
            expect(document.activeElement).toBe(grid)
        })

        it('leaves focus in the table when opened by a click', async () => {
            const wrapper = await mountView()
            const row = wrapper.findComponent(TorrentTable).element as HTMLElement
            row.tabIndex = 0
            row.focus()

            await openPanel(wrapper, 2, 'pointer')
            expect(document.activeElement).toBe(row)

            const close = wrapper.find<HTMLButtonElement>('button[aria-label="Close details"]')
            close.element.focus()
            await close.trigger('click')
            expect(document.activeElement).toBe(row)
        })

        it('is a sheet on a phone', async () => {
            viewport.mobile = true
            const wrapper = await mountView()
            await openPanel(wrapper, 2, 'pointer')
            expect(wrapper.find('aside[aria-label="Torrent details"]').exists()).toBe(false)
            expect(document.querySelector('.p-drawer[aria-label="Torrent details"]')).not.toBeNull()
        })

        // The sheet focuses its close button as it slides in, and is gone, focus with it, by the
        // time it reports its close.
        it('takes focus to the sheet heading on a phone and gives it back on close', async () => {
            viewport.mobile = true
            const wrapper = await mountView({ transitions: true })
            const row = wrapper.findComponent(TorrentTable).element as HTMLElement
            row.tabIndex = 0
            row.focus()

            await openPanel(wrapper, 2, 'keyboard')
            const sheet = document.querySelector('.p-drawer[aria-label="Torrent details"]')!
            expect(document.activeElement).toBe(sheet.querySelector('h2'))

            sheet.querySelector<HTMLElement>('.p-drawer-close-button')!.click()
            await vi.waitFor(() => expect(panelId(wrapper)).toBeNull())
            expect(document.activeElement).toBe(row)
        })
    })
})
