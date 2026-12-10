import { describe, it, expect, vi, afterEach, beforeEach, onTestFinished } from 'vitest'
import { h, type Component } from 'vue'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import PrimeVue from 'primevue/config'
import ConfirmationService from 'primevue/confirmationservice'
import ConfirmDialog from 'primevue/confirmdialog'
import ToastService from 'primevue/toastservice'
import {
    createMemoryHistory,
    createRouter,
    createWebHistory,
    RouterView,
    type Router,
    type RouteRecordRaw,
    type RouterHistory
} from 'vue-router'
import { queryKeys } from '@/composables/queryKeys'
import type { Session } from '@/lib/types'
import SettingsView from '@/views/SettingsView.vue'
import AboutSettings from '../AboutSettings.vue'
import NetworkSettings from '../NetworkSettings.vue'
import PeersSettings from '../PeersSettings.vue'
import SettingsActions from '../SettingsActions.vue'
import SpeedSettings from '../SpeedSettings.vue'
import TorrentsSettings from '../TorrentsSettings.vue'

const mocks = vi.hoisted(() => ({
    getSession: vi.fn(),
    setSession: vi.fn(),
    testPort: vi.fn(),
    updateBlocklist: vi.fn()
}))
vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    ...mocks
}))

const baseSession = {
    speed_limit_down: 100,
    speed_limit_down_enabled: false,
    speed_limit_up: 50,
    speed_limit_up_enabled: false,
    alt_speed_down: 10,
    alt_speed_up: 10,
    alt_speed_enabled: false,
    alt_speed_time_enabled: false,
    alt_speed_time_begin: 540,
    alt_speed_time_end: 1020,
    alt_speed_time_day: 127,
    peer_limit_global: 200,
    peer_limit_per_torrent: 50,
    peer_port: 51413,
    peer_port_random_on_start: false,
    port_forwarding_enabled: true,
    preferred_transports: ['utp', 'tcp'],
    encryption: 'preferred',
    blocklist_url: '',
    seed_ratio_limit: 2,
    download_queue_size: 5,
    seed_queue_size: 10,
    queue_stalled_minutes: 30,
    idle_seeding_limit: 30,
    script_torrent_done_enabled: false,
    script_torrent_done_filename: '',
    version: '4.1.0',
    rpc_version_semver: '6.0.0',
    config_dir: '/cfg'
} as unknown as Session

let qc: QueryClient
let session: Session

interface MountOptions {
    attachTo?: HTMLElement
    history?: RouterHistory
}

// A settings page as the app draws it: routed (its discard guard hangs on its route), beside the
// shell's confirm dialog (App.vue's), which the guard asks through. The view's way back leads to the
// torrents (/), so that route exists. On a memory history unless the test passes one.
async function mountRouted(
    path: string,
    route: RouteRecordRaw,
    { history = createMemoryHistory(), ...options }: MountOptions = {}
) {
    const router = createRouter({
        history,
        routes: [{ path: '/', component: { render: () => null } }, route]
    })
    await router.push(path)
    qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    qc.setQueryData(queryKeys.session, session)
    const wrapper = mount(
        { render: () => [h(RouterView), h(ConfirmDialog)] },
        {
            ...options,
            global: {
                plugins: [
                    PrimeVue,
                    ToastService,
                    ConfirmationService,
                    createPinia(),
                    router,
                    [VueQueryPlugin, { queryClient: qc }]
                ]
            }
        }
    )
    await flushPromises()
    return { wrapper, router }
}

async function mountSection(component: Component): Promise<VueWrapper> {
    return (await mountRouted('/page', { path: '/page', component })).wrapper
}

// The whole view, beside the top bar's left slot (#topbar-left, as App.vue draws it), where the view
// puts its way back and its title.
function mountView(path: string, options: MountOptions = {}) {
    const topbarLeft = document.createElement('div')
    topbarLeft.id = 'topbar-left'
    document.body.appendChild(topbarLeft)
    onTestFinished(() => topbarLeft.remove())
    return mountRouted(path, { path: '/settings/:section', component: SettingsView }, options)
}

// What the view puts in the top bar's left slot.
const topbarLeft = () => new DOMWrapper(document.querySelector<HTMLElement>('#topbar-left')!)
const backLink = () => topbarLeft().get('[data-test="nav-back"]')

const input = (w: VueWrapper, id: string) => w.find<HTMLInputElement>(`#${id}`)
const saveButton = (w: VueWrapper) => w.findAll('button').find((b) => b.text() === 'Save')!

// A Save the test settles itself: what the test does next happens while it runs.
function holdSave() {
    let settle!: { resolve: () => void; reject: (err: Error) => void }
    mocks.setSession.mockImplementationOnce(
        (args: Partial<Session>) =>
            new Promise((resolve, reject) => {
                settle = {
                    resolve: () => {
                        session = { ...session, ...args }
                        resolve({})
                    },
                    reject
                }
            })
    )
    return () => settle
}

beforeEach(() => {
    vi.clearAllMocks()
    session = { ...baseSession }
    mocks.getSession.mockImplementation(async () => session)
    mocks.setSession.mockImplementation(async (args: Partial<Session>) => {
        session = { ...session, ...args }
        return {}
    })
})

afterEach(() => {
    vi.unstubAllEnvs()
})

describe('settings', () => {
    it.each([
        {
            page: 'Speed',
            component: SpeedSettings,
            subtitle: 'Bandwidth limits for the Transmission daemon.',
            sections: ['Limits', 'Alternative speeds']
        },
        {
            page: 'Peers',
            component: PeersSettings,
            subtitle: 'Who Transmission connects to.',
            sections: ['Connections', 'Discovery and encryption', 'Blocklist']
        },
        {
            page: 'Network',
            component: NetworkSettings,
            subtitle: 'How peers reach this daemon.',
            sections: ['Listening port', 'Transports']
        },
        {
            page: 'Torrents',
            component: TorrentsSettings,
            subtitle: 'Folders, queues and scripts for new torrents.',
            sections: ['Adding', 'Queues and limits', 'Scripts']
        }
    ])(
        'heads the $page page and titles its sections',
        async ({ page, component, subtitle, sections }) => {
            const w = await mountSection(component)
            expect(w.get('.page-head h2').text()).toBe(page)
            expect(w.get('.page-head-sub').text()).toBe(subtitle)
            expect(w.findAll('.settings-section-title').map((t) => t.text())).toEqual(sections)
        }
    )

    it.each([
        { page: 'Peers', component: PeersSettings, ids: ['blocklist-url'] },
        {
            page: 'Torrents',
            component: TorrentsSettings,
            ids: [
                'download-dir',
                'incomplete-dir',
                'script_torrent_added-file',
                'script_torrent_done-file',
                'script_torrent_done_seeding-file'
            ]
        }
    ])(
        'gives the text fields of the $page page the settings text look',
        async ({ component, ids }) => {
            const w = await mountSection(component)
            for (const id of ids) expect(input(w, id).classes()).toContain('settings-text')
        }
    )

    it('shows About as label/value rows under a plain heading', async () => {
        vi.stubEnv('VITE_APP_VERSION', '1.2.3')
        const w = await mountSection(AboutSettings)
        expect(w.get('h2.set-section-title').text()).toBe('About')
        expect(w.find('.page-head').exists()).toBe(false)
        expect(w.find('.settings-card').exists()).toBe(false)
        const rows = w
            .findAll('.set-row')
            .map((r) => [r.get('.set-row-title').text(), r.get('.set-val').text()])
        expect(rows).toEqual([
            ['Loom version', '1.2.3'],
            ['Transmission version', '4.1.0'],
            ['RPC version', '6.0.0'],
            ['Config folder', '/cfg']
        ])
    })

    it('saves the Speed section through session_set', async () => {
        const w = await mountSection(SpeedSettings)
        expect(saveButton(w).attributes('disabled')).toBeDefined()
        await input(w, 'speed-down').setValue('250')
        expect(saveButton(w).attributes('disabled')).toBeUndefined()
        await saveButton(w).trigger('click')
        await flushPromises()
        expect(mocks.setSession).toHaveBeenCalledWith({ speed_limit_down: 250 })
        // The draft follows the server again.
        expect(saveButton(w).attributes('disabled')).toBeDefined()
        expect(input(w, 'speed-down').element.value).toBe('250')
    })

    // LOOM-84: the daemon's values replace the draft after a Save, except what was typed meanwhile.
    it('keeps a value typed while the Save runs, unsaved', async () => {
        const settle = holdSave()
        const w = await mountSection(SpeedSettings)
        await input(w, 'speed-down').setValue('250')
        await saveButton(w).trigger('click')
        await input(w, 'speed-down').setValue('300')

        settle().resolve()
        await flushPromises()
        expect(mocks.setSession).toHaveBeenCalledWith({ speed_limit_down: 250 })
        expect(input(w, 'speed-down').element.value).toBe('300')
        expect(saveButton(w).attributes('disabled')).toBeUndefined()

        await saveButton(w).trigger('click')
        await flushPromises()
        expect(mocks.setSession).toHaveBeenLastCalledWith({ speed_limit_down: 300 })
    })

    // LOOM-84: typing the value from before the Save back makes the draft clean meanwhile; the
    // refetch after the Save must not take that as leave to copy the saved value over it.
    it('keeps a value typed back to the one from before the Save while it runs', async () => {
        const settle = holdSave()
        const w = await mountSection(SpeedSettings)
        await input(w, 'speed-down').setValue('250')
        await saveButton(w).trigger('click')
        await input(w, 'speed-down').setValue('100')

        settle().resolve()
        await flushPromises()
        expect(mocks.setSession).toHaveBeenCalledWith({ speed_limit_down: 250 })
        expect(input(w, 'speed-down').element.value).toBe('100')
        expect(saveButton(w).attributes('disabled')).toBeUndefined()

        await saveButton(w).trigger('click')
        await flushPromises()
        expect(mocks.setSession).toHaveBeenLastCalledWith({ speed_limit_down: 100 })
    })

    // A failed Save leaves the draft to the user; a clean one follows the daemon again.
    it('follows the daemon after a failed Save when the draft was typed back clean', async () => {
        const settle = holdSave()
        const w = await mountSection(SpeedSettings)
        await input(w, 'speed-down').setValue('250')
        await saveButton(w).trigger('click')
        await input(w, 'speed-down').setValue('100')

        session = { ...session, speed_limit_down: 120 } // changed by another client meanwhile
        settle().reject(new Error('boom'))
        await flushPromises()
        expect(input(w, 'speed-down').element.value).toBe('120')
        expect(saveButton(w).attributes('disabled')).toBeDefined()
    })

    it('keeps the draft over a refetch while dirty and follows it otherwise', async () => {
        const w = await mountSection(SpeedSettings)
        qc.setQueryData(queryKeys.session, { ...session, speed_limit_up: 60 })
        await flushPromises()
        expect(input(w, 'speed-up').element.value).toBe('60')
        await input(w, 'speed-down').setValue('300')
        qc.setQueryData(queryKeys.session, { ...session, speed_limit_up: 70 })
        await flushPromises()
        expect(input(w, 'speed-down').element.value).toBe('300')
        const reset = w.findAll('button').find((b) => b.text() === 'Reset')!
        await reset.trigger('click')
        expect(input(w, 'speed-down').element.value).toBe('100')
        expect(input(w, 'speed-up').element.value).toBe('70')
    })

    it('disables Save and shows a message for an invalid field', async () => {
        const w = await mountSection(SpeedSettings)
        await input(w, 'speed-down').setValue('-5')
        expect(saveButton(w).attributes('disabled')).toBeDefined()
        expect(w.text()).toContain('Enter a whole number of 0 or more')
    })

    it('sets the schedule days from a preset', async () => {
        const w = await mountSection(SpeedSettings)
        await w
            .findAll('button')
            .find((b) => b.text() === 'Weekend')!
            .trigger('click')
        await saveButton(w).trigger('click')
        await flushPromises()
        expect(mocks.setSession).toHaveBeenCalledWith({ alt_speed_time_day: 65 })
    })

    it('saves a schedule time in minutes', async () => {
        const w = await mountSection(SpeedSettings)
        await input(w, 'alt-from').setValue('10:30')
        await saveButton(w).trigger('click')
        await flushPromises()
        expect(mocks.setSession).toHaveBeenCalledWith({ alt_speed_time_begin: 630 })
    })

    it('validates the port', async () => {
        const w = await mountSection(NetworkSettings)
        await input(w, 'peer-port').setValue('70000')
        expect(saveButton(w).attributes('disabled')).toBeDefined()
        expect(w.text()).toContain('1 to 65535')
    })

    it('keeps one transport on', async () => {
        const w = await mountSection(NetworkSettings)
        await input(w, 'transport-utp').setValue(false)
        expect(input(w, 'transport-tcp').attributes('disabled')).toBeDefined()
        await saveButton(w).trigger('click')
        await flushPromises()
        expect(mocks.setSession).toHaveBeenCalledWith({ preferred_transports: ['tcp'] })
    })

    it('tests the port in the Listening port section, beside the port', async () => {
        const w = await mountSection(NetworkSettings)
        const portSection = w.findAll('section.settings-section')[0]!
        expect(portSection.find('#peer-port').exists()).toBe(true)
        expect(portSection.findAll('button').map((b) => b.text())).toContain('Test port')
    })

    it('shows the port test result per protocol', async () => {
        mocks.testPort.mockImplementation(async (p: string) => {
            if (p === 'ipv6') throw new Error('no ipv6')
            return { port_is_open: true }
        })
        const w = await mountSection(NetworkSettings)
        await w
            .findAll('button')
            .find((b) => b.text() === 'Test port')!
            .trigger('click')
        await flushPromises()
        expect(mocks.testPort).toHaveBeenCalledWith('ipv4')
        expect(mocks.testPort).toHaveBeenCalledWith('ipv6')
        expect(w.text()).toContain('IPv4: Open')
        expect(w.text()).toContain('IPv6: Unavailable')
    })

    it('reports the blocklist size or the error', async () => {
        mocks.updateBlocklist.mockResolvedValueOnce({ blocklist_size: 1234 })
        const w = await mountSection(PeersSettings)
        const btn = () => w.findAll('button').find((b) => b.text() === 'Update blocklist')!
        await btn().trigger('click')
        await flushPromises()
        expect(w.text()).toContain('Blocklist updated: 1234 rules')
        mocks.updateBlocklist.mockRejectedValueOnce(new Error('boom'))
        await btn().trigger('click')
        await flushPromises()
        expect(w.text()).toContain('boom')
    })

    it('enables a script filename only with its checkbox', async () => {
        const w = await mountSection(TorrentsSettings)
        expect(input(w, 'script_torrent_done-file').attributes('disabled')).toBeDefined()
        await input(w, 'script_torrent_done-on').setValue(true)
        expect(input(w, 'script_torrent_done-file').attributes('disabled')).toBeUndefined()
        await input(w, 'script_torrent_done-file').setValue('/bin/done.sh')
        await saveButton(w).trigger('click')
        await flushPromises()
        expect(mocks.setSession).toHaveBeenCalledWith({
            script_torrent_done_enabled: true,
            script_torrent_done_filename: '/bin/done.sh'
        })
    })

    it('redirects an unknown section to speed', async () => {
        const { router } = await mountView('/settings/nonsense')
        expect(router.currentRoute.value.path).toBe('/settings/speed')
    })

    // LOOM-141: the way back, then the title, in the top bar; none of them in the page.
    it('puts the way back and the title in the top bar, not in the page', async () => {
        const { wrapper } = await mountView('/settings/speed')
        const slot = Array.from(topbarLeft().element.children)
        expect(slot.map((el) => el.tagName)).toEqual(['A', 'H1'])
        expect(slot[0]!.getAttribute('aria-label')).toBe('Back to torrents')
        expect(slot[1]!.textContent).toBe('Settings')
        expect(wrapper.find('h1').exists()).toBe(false)
        expect(wrapper.find('.settings-head').exists()).toBe(false)
    })

    it('opens the torrents from the way back while nothing is changed', async () => {
        const { router } = await mountView('/settings/speed')
        await backLink().trigger('click')
        await flushPromises()
        expect(router.currentRoute.value.path).toBe('/')
        expect(topbarLeft().element.children).toHaveLength(0)
    })

    it('puts the sidebar beside the page on a desktop', async () => {
        const { wrapper } = await mountView('/settings/peers')
        const aside = wrapper.get('.settings-layout > .settings-sidebar-aside')
        expect(aside.get('[aria-current="page"]').text()).toBe('Peers')
        expect(wrapper.get('.settings-panel .page-head h2').text()).toBe('Peers')
        expect(wrapper.find('.settings-sidebar-drawer').exists()).toBe(false)
    })

    it("puts the sidebar in the phone's drawer (#rail) and none beside the page", async () => {
        const matchMedia = vi.spyOn(window, 'matchMedia').mockImplementation(
            (query: string) =>
                ({
                    matches: query.includes('max-width'),
                    media: query,
                    addEventListener: () => {},
                    removeEventListener: () => {}
                }) as unknown as MediaQueryList
        )
        onTestFinished(() => matchMedia.mockRestore())
        // The shell's teleport target, as App.vue draws it.
        const rail = document.createElement('div')
        rail.id = 'rail'
        document.body.appendChild(rail)
        onTestFinished(() => rail.remove())

        const { wrapper } = await mountView('/settings/network', { attachTo: document.body })
        onTestFinished(() => wrapper.unmount())
        expect(wrapper.find('.settings-sidebar-aside').exists()).toBe(false)
        expect(topbarLeft().get('h1').text()).toBe('Settings')
        const drawer = rail.querySelector('.settings-sidebar-drawer')
        expect(drawer).not.toBeNull()
        expect(drawer!.querySelector('[aria-current="page"]')?.textContent).toBe('Network')
    })
})

// An unsaved draft is not dropped without asking (LOOM-57): the shell's confirm dialog asks first.
describe('settings discard guard', () => {
    const confirmBox = () => document.querySelector<HTMLElement>('[role="alertdialog"]')
    const confirmButton = (label: string) =>
        Array.from(confirmBox()?.querySelectorAll<HTMLButtonElement>('button') ?? []).find(
            (b) => b.textContent?.trim() === label
        )!
    const gone = () => vi.waitFor(() => expect(confirmBox()).toBeNull())

    // A Speed page with a changed field, in the whole view.
    async function dirtySpeed() {
        const view = await mountView('/settings/speed', { attachTo: document.body })
        await input(view.wrapper, 'speed-down').setValue('250')
        return view
    }

    const pageTitle = (w: VueWrapper) => w.get('.settings-panel .page-head h2').text()

    it('switches sections without asking while nothing is changed', async () => {
        const { wrapper, router } = await mountView('/settings/speed', {
            attachTo: document.body
        })
        await wrapper.get('[data-test="nav-peers"]').trigger('click')
        await flushPromises()
        expect(confirmBox()).toBeNull()
        expect(router.currentRoute.value.path).toBe('/settings/peers')
    })

    it('asks before a section switch drops a change; Keep editing stays', async () => {
        const { wrapper, router } = await dirtySpeed()
        await wrapper.get('[data-test="nav-peers"]').trigger('click')
        await flushPromises()
        expect(confirmBox()?.textContent).toContain(
            'Your changes to these settings are not saved. Discard them?'
        )

        confirmButton('Keep editing').click()
        await gone()
        await flushPromises()
        expect(router.currentRoute.value.path).toBe('/settings/speed')
        expect(pageTitle(wrapper)).toBe('Speed')
        expect(input(wrapper, 'speed-down').element.value).toBe('250')
    })

    it('switches sections on Discard', async () => {
        const { wrapper, router } = await dirtySpeed()
        await wrapper.get('[data-test="nav-peers"]').trigger('click')
        await flushPromises()

        confirmButton('Discard').click()
        await flushPromises()
        expect(router.currentRoute.value.path).toBe('/settings/peers')
        expect(pageTitle(wrapper)).toBe('Peers')
    })

    it('asks before leaving Settings with a change', async () => {
        const { router } = await dirtySpeed()
        await backLink().trigger('click')
        await flushPromises()
        expect(confirmBox()).not.toBeNull()
        expect(router.currentRoute.value.path).toBe('/settings/speed')

        confirmButton('Discard').click()
        await flushPromises()
        expect(router.currentRoute.value.path).toBe('/')
    })

    // LOOM-69: a second guarded navigation (Back, say) while the dialog asks replaces the question;
    // the first one is settled as kept, so its navigation ends instead of hanging.
    it('settles the first question when a second navigation asks again', async () => {
        const { wrapper, router } = await dirtySpeed()
        let firstSettled = false
        void router.push('/settings/peers').then(() => (firstSettled = true))
        await flushPromises()
        expect(confirmBox()).not.toBeNull()

        const second = router.push('/settings/network')
        await flushPromises()
        expect(firstSettled).toBe(true)

        confirmButton('Discard').click()
        await second
        await flushPromises()
        expect(router.currentRoute.value.path).toBe('/settings/network')
        expect(pageTitle(wrapper)).toBe('Network')
    })

    // A Speed page with a changed field, reached through Network and Peers on jsdom's own history,
    // so the browser's Back moves through them.
    async function dirtySpeedOnWebHistory() {
        const history = createWebHistory()
        onTestFinished(() => {
            history.destroy()
            window.history.replaceState(null, '', '/')
        })
        const view = await mountView('/settings/network', { attachTo: document.body, history })
        await view.router.push('/settings/peers')
        await view.router.push('/settings/speed')
        await input(view.wrapper, 'speed-down').setValue('250')
        return view
    }

    // jsdom traverses its history in tasks of its own; a few rounds of them let every Back, and
    // any move made after it, land.
    async function traversed() {
        for (let i = 0; i < 5; i++) {
            await new Promise((resolve) => setTimeout(resolve, 0))
            await flushPromises()
        }
    }

    // LOOM-69 with the browser's Back, on jsdom's own history: the dialog blocks clicks, so Back
    // and Forward are how a second navigation starts. Settling the first question must not move
    // the browser's history (vue-router puts an aborted Back's entry back), or the address no
    // longer matches the page.
    it('keeps the address on the page when a second Back asks again', async () => {
        const { wrapper, router } = await dirtySpeedOnWebHistory()

        window.history.back()
        await traversed()
        expect(confirmBox()).not.toBeNull()
        expect(window.location.pathname).toBe('/settings/peers')

        window.history.back()
        await traversed()
        expect(window.location.pathname).toBe('/settings/network')
        // The first Back has ended without taking the page to Peers: the second one still asks.
        expect(router.currentRoute.value.path).toBe('/settings/speed')
        expect(confirmBox()).not.toBeNull()

        confirmButton('Discard').click()
        await traversed()
        expect(router.currentRoute.value.path).toBe('/settings/network')
        expect(pageTitle(wrapper)).toBe('Network')
        expect(window.location.pathname).toBe('/settings/network')
    })

    // LOOM-92: Keep editing after the browser's Back has vue-router put back only the last step
    // of the history it moved; after two Backs the address would stay on Peers under Speed.
    it.each([1, 2])('keeps the address on the page on Keep editing after %i Back', async (n) => {
        const { wrapper, router } = await dirtySpeedOnWebHistory()
        for (let i = 0; i < n; i++) {
            window.history.back()
            await traversed()
        }
        expect(confirmBox()).not.toBeNull()

        confirmButton('Keep editing').click()
        await gone()
        await traversed()
        expect(window.location.pathname).toBe('/settings/speed')
        expect(router.currentRoute.value.path).toBe('/settings/speed')
        expect(pageTitle(wrapper)).toBe('Speed')
        expect(input(wrapper, 'speed-down').element.value).toBe('250')
        expect(confirmBox()).toBeNull()
    })

    // The page, the route and the address are all on Speed, with the change still there.
    function expectOnSpeed(wrapper: VueWrapper, router: Router) {
        expect(window.location.pathname).toBe('/settings/speed')
        expect(router.currentRoute.value.path).toBe('/settings/speed')
        expect(pageTitle(wrapper)).toBe('Speed')
        expect(input(wrapper, 'speed-down').element.value).toBe('250')
    }

    // LOOM-92: closing the dialog keeps the changes, as Keep editing does, and so the history too.
    // Its × and Escape both close it through the dialog's close (Escape needs its transition).
    it.each([1, 2])(
        'keeps the address on the page on closing the dialog after %i Back',
        async (n) => {
            const { wrapper, router } = await dirtySpeedOnWebHistory()
            for (let i = 0; i < n; i++) {
                window.history.back()
                await traversed()
            }
            confirmBox()!.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click()
            await gone()
            await traversed()
            expectOnSpeed(wrapper, router)
        }
    )

    // LOOM-92: once the history is moved back to the page, the next Back is the person's own, and a
    // kept one is moved back again.
    it('handles a Back after a kept Back as any other', async () => {
        const { wrapper, router } = await dirtySpeedOnWebHistory()
        for (let round = 0; round < 2; round++) {
            window.history.back()
            await traversed()
            window.history.back()
            await traversed()
            confirmButton('Keep editing').click()
            await gone()
            await traversed()
            expectOnSpeed(wrapper, router)
        }

        window.history.back()
        await traversed()
        expect(window.location.pathname).toBe('/settings/peers')
        expect(confirmBox()).not.toBeNull()
        confirmButton('Discard').click()
        await traversed()
        expect(router.currentRoute.value.path).toBe('/settings/peers')
        expect(pageTitle(wrapper)).toBe('Peers')
        expect(window.location.pathname).toBe('/settings/peers')
    })

    // LOOM-92: a Forward back onto the page is no move away: it does not ask, and the question the
    // Back asked goes, as that Back is undone.
    it('drops the question of a Back on a Forward back onto the page', async () => {
        const { wrapper, router } = await dirtySpeedOnWebHistory()
        window.history.back()
        await traversed()
        expect(confirmBox()).not.toBeNull()

        window.history.forward()
        await traversed()
        await gone()
        expectOnSpeed(wrapper, router)

        window.history.back()
        await traversed()
        expect(confirmBox()).not.toBeNull()
        expect(window.location.pathname).toBe('/settings/peers')
        confirmButton('Keep editing').click()
        await gone()
        await traversed()
        expectOnSpeed(wrapper, router)
    })

    // LOOM-92: a navigation of the app's own that asks while a Back has the history off the page:
    // vue-router does not move the history back for it, so the guard does.
    it('keeps the address on the page on Keep editing a push made while a Back asked', async () => {
        const { wrapper, router } = await dirtySpeedOnWebHistory()
        window.history.back()
        await traversed()
        void router.push('/settings/network')
        await traversed()
        expect(confirmBox()).not.toBeNull()

        confirmButton('Keep editing').click()
        await gone()
        await traversed()
        expectOnSpeed(wrapper, router)

        window.history.back()
        await traversed()
        expect(window.location.pathname).toBe('/settings/peers')
        confirmButton('Keep editing').click()
        await gone()
        await traversed()
        expectOnSpeed(wrapper, router)
    })

    // LOOM-92: a push to the very address a waiting Back shows looks like that Back once kept, so
    // the guard waits for a move of vue-router's that never comes. The person's next Back is still
    // their own: it asks, and keeping it puts the address back on the page. The address between the
    // two Backs is left unchecked on purpose: it is off the page there, a known mismatch the app
    // cannot reach (LOOM-95, won't fix).
    it("leaves the person's next Back alone while it waits for a move that does not come", async () => {
        const { wrapper, router } = await dirtySpeedOnWebHistory()
        window.history.back()
        await traversed()
        void router.push('/settings/peers')
        await traversed()
        confirmButton('Keep editing').click()
        await gone()
        await traversed()

        window.history.back()
        await traversed()
        expect(confirmBox()).not.toBeNull()
        confirmButton('Keep editing').click()
        await gone()
        await traversed()
        expectOnSpeed(wrapper, router)
    })

    // LOOM-92: a page gone before vue-router's move lands leaves the history to vue-router.
    it('does not move the history once the page is gone', async () => {
        const { wrapper, router } = await dirtySpeedOnWebHistory()
        window.history.back()
        await traversed()
        window.history.back()
        await traversed()
        const go = vi.spyOn(router.options.history, 'go')
        confirmButton('Keep editing').click()
        await flushPromises()
        expect(go).toHaveBeenCalledTimes(1)
        wrapper.unmount()
        await traversed()
        expect(go).toHaveBeenCalledTimes(1)
    })

    // The change is being saved (LOOM-70): the switch waits for the Save instead of asking.
    it('switches sections without asking once a running Save has succeeded', async () => {
        const settle = holdSave()
        const { wrapper, router } = await dirtySpeed()
        await saveButton(wrapper).trigger('click')
        await wrapper.get('[data-test="nav-peers"]').trigger('click')
        await flushPromises()
        expect(confirmBox()).toBeNull()
        expect(router.currentRoute.value.path).toBe('/settings/speed')

        settle().resolve()
        await flushPromises()
        expect(confirmBox()).toBeNull()
        expect(router.currentRoute.value.path).toBe('/settings/peers')
        expect(pageTitle(wrapper)).toBe('Peers')
    })

    // LOOM-82: leaving Settings waits for the Save too.
    it('leaves Settings without asking once a running Save has succeeded', async () => {
        const settle = holdSave()
        const { wrapper, router } = await dirtySpeed()
        await saveButton(wrapper).trigger('click')
        await backLink().trigger('click')
        await flushPromises()
        expect(confirmBox()).toBeNull()
        expect(router.currentRoute.value.path).toBe('/settings/speed')
        // LOOM-81: the way back shows it is on its way.
        expect(backLink().attributes('aria-busy')).toBe('true')
        expect(backLink().find('.pi-spinner').exists()).toBe(true)

        settle().resolve()
        await flushPromises()
        expect(confirmBox()).toBeNull()
        expect(router.currentRoute.value.path).toBe('/')
    })

    // LOOM-84: Reset has no clear meaning while a Save runs, so it waits for the Save to end.
    it('disables Reset while a Save runs and ends clean once it succeeds', async () => {
        const settle = holdSave()
        const { wrapper, router } = await dirtySpeed()
        const reset = () => wrapper.findAll('button').find((b) => b.text() === 'Reset')!
        expect(reset().attributes('disabled')).toBeUndefined()
        await saveButton(wrapper).trigger('click')
        expect(reset().attributes('disabled')).toBeDefined()

        settle().resolve()
        await flushPromises()
        expect(input(wrapper, 'speed-down').element.value).toBe('250')
        expect(saveButton(wrapper).attributes('disabled')).toBeDefined()
        expect(reset().attributes('disabled')).toBeDefined()
        await wrapper.get('[data-test="nav-peers"]').trigger('click')
        await flushPromises()
        expect(confirmBox()).toBeNull()
        expect(router.currentRoute.value.path).toBe('/settings/peers')
    })

    // LOOM-84: a reset that still reaches the form while a Save runs leaves the draft alone.
    it('ignores a reset asked for while a Save runs', async () => {
        const settle = holdSave()
        const { wrapper, router } = await dirtySpeed()
        await saveButton(wrapper).trigger('click')
        wrapper.findComponent(SettingsActions).vm.$emit('reset')
        await flushPromises()
        expect(input(wrapper, 'speed-down').element.value).toBe('250')

        settle().resolve()
        await flushPromises()
        expect(input(wrapper, 'speed-down').element.value).toBe('250')
        expect(saveButton(wrapper).attributes('disabled')).toBeDefined()
        await wrapper.get('[data-test="nav-peers"]').trigger('click')
        await flushPromises()
        expect(confirmBox()).toBeNull()
        expect(router.currentRoute.value.path).toBe('/settings/peers')
    })

    // LOOM-81: the section the switch waits to open shows it is on its way.
    it('marks the row a switch waits on as busy until the Save settles', async () => {
        const settle = holdSave()
        const { wrapper } = await dirtySpeed()
        const row = () => wrapper.get('[data-test="nav-peers"]')
        await saveButton(wrapper).trigger('click')
        await row().trigger('click')
        await flushPromises()
        expect(row().attributes('aria-busy')).toBe('true')
        expect(row().find('.pi-spinner').exists()).toBe(true)
        expect(wrapper.get('[data-test="nav-network"]').attributes('aria-busy')).toBeUndefined()

        settle().resolve()
        await flushPromises()
        expect(row().attributes('aria-busy')).toBeUndefined()
        expect(row().find('.pi-spinner').exists()).toBe(false)
    })

    it('asks before a switch made while a Save ran, once the Save has failed', async () => {
        const settle = holdSave()
        const { wrapper, router } = await dirtySpeed()
        await saveButton(wrapper).trigger('click')
        await wrapper.get('[data-test="nav-peers"]').trigger('click')
        await flushPromises()
        expect(confirmBox()).toBeNull()

        settle().reject(new Error('boom'))
        await flushPromises()
        expect(confirmBox()?.textContent).toContain(
            'Your changes to these settings are not saved. Discard them?'
        )
        expect(router.currentRoute.value.path).toBe('/settings/speed')
        expect(wrapper.get('[data-test="nav-peers"]').attributes('aria-busy')).toBeUndefined()

        confirmButton('Keep editing').click()
        await gone()
        await flushPromises()
        expect(router.currentRoute.value.path).toBe('/settings/speed')
        expect(input(wrapper, 'speed-down').element.value).toBe('250')
    })

    it('has the browser ask before closing the tab only while a change is unsaved', async () => {
        const { wrapper } = await mountView('/settings/speed')
        const unload = () => {
            const e = new Event('beforeunload', { cancelable: true })
            window.dispatchEvent(e)
            return e.defaultPrevented
        }
        expect(unload()).toBe(false)
        await input(wrapper, 'speed-down').setValue('250')
        expect(unload()).toBe(true)
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'Reset')!
            .trigger('click')
        expect(unload()).toBe(false)
        await input(wrapper, 'speed-down').setValue('250')
        wrapper.unmount()
        expect(unload()).toBe(false)
    })
})
