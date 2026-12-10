import { describe, it, expect, vi, beforeAll, beforeEach, afterAll, afterEach } from 'vitest'
import { defineComponent, h, nextTick, ref, Teleport } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import PrimeVue from 'primevue/config'
import ConfirmationService from 'primevue/confirmationservice'
import Dialog from 'primevue/dialog'
import ToastService from 'primevue/toastservice'
import { RouterView } from 'vue-router'
import { createAppRouter } from '@/router'
import { queryKeys } from '@/composables/queryKeys'
import { HttpError, UnsupportedVersionError } from '@/lib/transmission'
import { useUiStore } from '@/stores/ui'
import App from '@/App.vue'
import UnsupportedVersion from '@/components/shell/UnsupportedVersion.vue'
import { parseColor, tokenColor } from './colors'
import { compileComponentStyles, compileSheet, injectStyles } from './styles'

const mocks = vi.hoisted(() => ({
    getTorrents: vi.fn(),
    getSession: vi.fn(),
    getSessionStats: vi.fn()
}))

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    getTorrents: mocks.getTorrents,
    getSession: mocks.getSession,
    getSessionStats: mocks.getSessionStats
}))

// A view as later tasks write them: it fills the rail and the top bar through the shell's targets.
const TeleportingView = defineComponent({
    setup: () => () => [
        h(Teleport, { to: '#rail', defer: true }, h('p', { class: 'in-rail' }, 'filters')),
        h(Teleport, { to: '#topbar-right', defer: true }, h('p', { class: 'in-topbar' }, 'speeds'))
    ]
})

// A view with a plain dialog (role="dialog", as RemoveDialog), shown while dialogOpen is set.
const dialogOpen = ref(false)
const DialogView = defineComponent({
    setup: () => () => [
        h(Teleport, { to: '#rail', defer: true }, h('p', { class: 'in-rail' }, 'filters')),
        h(
            Dialog,
            {
                visible: dialogOpen.value,
                'onUpdate:visible': (v: boolean) => (dialogOpen.value = v),
                modal: true,
                header: 'Probe'
            },
            () => 'probe'
        )
    ]
})

// Every app is attached to the document (teleports resolve there), so each test unmounts its own
// and starts from an empty body: a leftover #rail would answer another test's query.
const mounted: VueWrapper[] = []

async function mountApp(path = '/') {
    const router = createAppRouter()
    router.addRoute({ path: '/probe', component: TeleportingView })
    router.addRoute({ path: '/dialog', component: DialogView })
    // A view as Settings is: no rail beside it, and its own title on the phone's sheet.
    router.addRoute({
        path: '/railless',
        component: TeleportingView,
        meta: { railless: true, sheetTitle: 'Settings' }
    })
    await router.push(path)
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = mount(App, {
        attachTo: document.body,
        global: {
            // The real transition, so the sheet's after-hide fires as in the browser.
            stubs: { transition: false },
            plugins: [
                createPinia(),
                PrimeVue,
                ToastService,
                ConfirmationService,
                [VueQueryPlugin, { queryClient }],
                router
            ]
        }
    })
    mounted.push(wrapper)
    await flushPromises()
    return { wrapper, router, queryClient }
}

function emulateMobile() {
    vi.spyOn(window, 'matchMedia').mockImplementation(
        (query: string) =>
            ({
                matches: query.includes('max-width'),
                media: query,
                addEventListener: () => {},
                removeEventListener: () => {}
            }) as unknown as MediaQueryList
    )
}

describe('App', () => {
    beforeEach(() => {
        expect(document.body.innerHTML).toBe('')
        localStorage.clear()
        dialogOpen.value = false
        vi.clearAllMocks()
        mocks.getTorrents.mockResolvedValue({ torrents: [] })
        mocks.getSession.mockResolvedValue({ alt_speed_enabled: false })
        mocks.getSessionStats.mockResolvedValue({ download_speed: 0 })
    })
    afterEach(() => {
        mounted.splice(0).forEach((w) => w.unmount())
        document.body.innerHTML = ''
        vi.restoreAllMocks()
    })

    // The rail runs the window's full height, beside the main column that holds the top bar.
    it('renders the top bar, the rail and the routed view', async () => {
        const { wrapper } = await mountApp()
        const container = wrapper.find('.app-container').element
        const sidebar = wrapper.find('.sidebar').element
        expect(sidebar.parentElement).toBe(container)
        expect(sidebar.nextElementSibling?.classList.contains('main-column')).toBe(true)
        expect(wrapper.find('.main-column > .topbar').exists()).toBe(true)
        expect(wrapper.find('.topbar').text()).not.toContain('loom')
        expect(wrapper.findComponent(RouterView).exists()).toBe(true)
        expect(wrapper.find('h1').text()).toBe('Torrents')
    })

    it('lets views fill the rail and the top bar through teleport targets', async () => {
        const { wrapper } = await mountApp('/probe')
        for (const id of ['topbar-left', 'topbar-center', 'topbar-right', 'rail']) {
            expect(wrapper.find(`#${id}`).exists()).toBe(true)
        }
        expect(wrapper.find('#rail .in-rail').exists()).toBe(true)
        expect(wrapper.find('#topbar-right .in-topbar').exists()).toBe(true)
    })

    // The rail's width comes from the ui store, which places the detail panel by it too.
    it('sets the rail width the ui store draws on the shell', async () => {
        const { wrapper } = await mountApp()
        const style = (wrapper.find('.app-container').element as HTMLElement).style
        expect(style.getPropertyValue('--app-sidebar-width')).toBe('264px')
    })

    it('toggles the rail from the top bar', async () => {
        const { wrapper } = await mountApp()
        expect(wrapper.find('.sidebar').classes()).not.toContain('collapsed')
        await wrapper.find('.topbar-left .rail-toggle').trigger('click')
        expect(wrapper.find('.sidebar').classes()).toContain('collapsed')
        await wrapper.find('.rail-toggle').trigger('click')
        expect(wrapper.find('.sidebar').classes()).not.toContain('collapsed')
    })

    it('shows UnsupportedVersion and no router view when the daemon is too old', async () => {
        mocks.getTorrents.mockRejectedValue(new UnsupportedVersionError('5.4.0', '6.0.0'))
        const { wrapper } = await mountApp()
        expect(wrapper.text()).toContain(
            'Loom needs Transmission 4.1 or later. This daemon reports RPC version 5.4.0.'
        )
        expect(wrapper.findComponent(RouterView).exists()).toBe(false)
        expect(wrapper.find('.topbar').exists()).toBe(false)
        expect(wrapper.find('.sidebar').exists()).toBe(false)
    })

    it('says the version is unknown when the daemon reports none', () => {
        const wrapper = mount(UnsupportedVersion, { props: { version: null } })
        expect(wrapper.text()).toContain(
            'Loom needs Transmission 4.1 or later. This daemon reports RPC version unknown.'
        )
    })

    it('shows the connection banner while lost', async () => {
        mocks.getTorrents.mockRejectedValue(new Error('down'))
        const { wrapper, queryClient } = await mountApp()
        expect(wrapper.find('.connection-banner').exists()).toBe(false)

        await queryClient.refetchQueries({ queryKey: queryKeys.torrents })
        await queryClient.refetchQueries({ queryKey: queryKeys.torrents })
        await flushPromises()
        expect(wrapper.find('.connection-banner').exists()).toBe(true)
        // Non-blocking: the shell is still there.
        expect(wrapper.find('.topbar').exists()).toBe(true)

        mocks.getTorrents.mockResolvedValue({ torrents: [] })
        await queryClient.refetchQueries({ queryKey: queryKeys.torrents })
        await flushPromises()
        expect(wrapper.find('.connection-banner').exists()).toBe(false)
    })

    it('says why the connection is lost', async () => {
        mocks.getTorrents.mockRejectedValue(new HttpError(401))
        const { wrapper, queryClient } = await mountApp()
        await queryClient.refetchQueries({ queryKey: queryKeys.torrents })
        await queryClient.refetchQueries({ queryKey: queryKeys.torrents })
        await flushPromises()
        expect(wrapper.find('.connection-banner').text()).toBe(
            'Transmission rejected the credentials. Retrying…'
        )

        // Steady while the next attempt runs, though the list query drops its error meanwhile.
        mocks.getTorrents.mockReturnValue(new Promise(() => {}))
        void queryClient.refetchQueries({ queryKey: queryKeys.torrents })
        await flushPromises()
        expect(wrapper.find('.connection-banner').text()).toBe(
            'Transmission rejected the credentials. Retrying…'
        )
    })

    it('moves the rail into a drawer that slides in from the left on a phone', async () => {
        emulateMobile()
        const { wrapper } = await mountApp('/probe')
        const ui = useUiStore()
        const sidebar = wrapper.find('.sidebar')
        expect(sidebar.isVisible()).toBe(false)
        expect(sidebar.find('#rail .in-rail').exists()).toBe(true)

        await wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()
        expect(ui.mobileNavOpen).toBe(true)
        // The sheet is portaled to <body>, out of the wrapper.
        expect(document.querySelector('.p-drawer-mask')?.classList.contains('p-drawer-left')).toBe(
            true
        )
        expect(document.querySelector('.p-drawer #rail .in-rail')).not.toBeNull()
        expect(sidebar.find('#rail').exists()).toBe(false)

        ui.closeMobileNav()
        await vi.waitFor(() => expect(document.querySelector('.p-drawer-mask')).toBeNull())
        await flushPromises()
        expect(sidebar.find('#rail .in-rail').exists()).toBe(true)
        expect(document.querySelectorAll('#rail')).toHaveLength(1)
    })

    it('keeps the rail in the sheet until the sheet has slid out', async () => {
        emulateMobile()
        const { wrapper } = await mountApp('/probe')
        const ui = useUiStore()
        await wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()

        ui.closeMobileNav()
        await nextTick()
        await nextTick()
        // Leaving: the panel is still drawn, with the rail in it.
        expect(document.querySelector('.p-drawer #rail .in-rail')).not.toBeNull()

        await vi.waitFor(() => expect(document.querySelector('.p-drawer-mask')).toBeNull())
        await flushPromises()
        expect(wrapper.find('.sidebar #rail .in-rail').exists()).toBe(true)
    })

    it('closes the sheet on a tap on the mask, not on one inside the sheet', async () => {
        emulateMobile()
        const { wrapper } = await mountApp('/probe')
        const ui = useUiStore()
        await wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()

        // Inside the sheet: the event bubbles to the mask, but the sheet stays open.
        document
            .querySelector('.p-drawer')!
            .dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
        await flushPromises()
        expect(ui.mobileNavOpen).toBe(true)
        expect(document.querySelector('.p-drawer #rail .in-rail')).not.toBeNull()

        document
            .querySelector('.p-drawer-mask')!
            .dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
        await vi.waitFor(() => expect(document.querySelector('.p-drawer-mask')).toBeNull())
        await flushPromises()
        expect(ui.mobileNavOpen).toBe(false)
        expect(wrapper.find('.sidebar #rail .in-rail').exists()).toBe(true)
    })

    it('takes the rail back when a phone-sized window grows while the sheet is open', async () => {
        let mobile = true
        const listeners: (() => void)[] = []
        vi.spyOn(window, 'matchMedia').mockImplementation(
            (query: string) =>
                ({
                    get matches() {
                        return mobile && query.includes('max-width')
                    },
                    media: query,
                    addEventListener: (_: string, cb: () => void) => listeners.push(cb),
                    removeEventListener: () => {}
                }) as unknown as MediaQueryList
        )
        const { wrapper } = await mountApp('/probe')
        await wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()
        expect(document.querySelector('.p-drawer #rail')).not.toBeNull()

        mobile = false
        listeners.forEach((cb) => cb())
        await flushPromises()
        expect(document.querySelector('.p-drawer')).toBeNull()
        expect(wrapper.find('.sidebar #rail .in-rail').exists()).toBe(true)
        expect(wrapper.find('.sidebar').isVisible()).toBe(true)
    })

    it('hides the rail on a railless route, keeping #rail, with no rail toggle', async () => {
        const { wrapper, router } = await mountApp('/railless')
        const ui = useUiStore()
        ui.toggleRail()
        await nextTick()
        expect(ui.railCollapsed).toBe(true)

        const sidebar = wrapper.find('.sidebar')
        expect(sidebar.isVisible()).toBe(false)
        expect(sidebar.find('#rail .in-rail').exists()).toBe(true)
        // There is no rail to show or hide.
        expect(wrapper.find('.rail-toggle').exists()).toBe(false)

        await router.push('/probe')
        await flushPromises()
        expect(sidebar.isVisible()).toBe(true)
        expect(sidebar.find('#rail .in-rail').exists()).toBe(true)
        expect(wrapper.find('.rail-toggle').exists()).toBe(true)
    })

    it("heads the phone's sheet with the route's sheet title, Filters by default", async () => {
        emulateMobile()
        const { wrapper, router } = await mountApp('/railless')
        await wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()
        expect(document.querySelector('.p-drawer-title')?.textContent).toBe('Settings')
        expect(document.querySelector('.p-drawer #rail .in-rail')).not.toBeNull()

        // A route change closes the sheet.
        await router.push('/probe')
        await vi.waitFor(() => expect(document.querySelector('.p-drawer-mask')).toBeNull())
        await flushPromises()
        await wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()
        expect(document.querySelector('.p-drawer-title')?.textContent).toBe('Filters')
        expect(document.querySelector('.p-drawer #rail .in-rail')).not.toBeNull()
    })

    // A tap on the entry already open (a settings section in the sheet) is a navigation to the
    // current route: it closes the sheet too.
    it('closes the sheet on a navigation to the current route', async () => {
        emulateMobile()
        const { wrapper, router } = await mountApp('/probe')
        const ui = useUiStore()
        await wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()
        expect(ui.mobileNavOpen).toBe(true)

        await router.push('/probe')
        expect(ui.mobileNavOpen).toBe(false)
    })

    // A navigation a guard stops (a settings page's "Keep editing") leaves the sheet open.
    it('keeps the sheet open on a navigation a guard cancels', async () => {
        emulateMobile()
        const { wrapper, router } = await mountApp('/probe')
        router.beforeEach((to) => to.path !== '/railless')
        const ui = useUiStore()
        await wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()

        await router.push('/railless')
        expect(router.currentRoute.value.path).toBe('/probe')
        expect(ui.mobileNavOpen).toBe(true)
    })

    // The sheet's contents are the view's: once it is gone, a sliding sheet would show the next
    // view's under the old title, or the next title over the old contents.
    it('drops the sheet at once on a move to a route with another sheet title', async () => {
        emulateMobile()
        const { wrapper, router } = await mountApp('/railless')
        await wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()
        expect(document.querySelector('.p-drawer-title')?.textContent).toBe('Settings')

        await router.push('/probe')
        await nextTick()
        expect(document.querySelector('.p-drawer')).toBeNull()
        await flushPromises()
        expect(document.querySelector('.p-drawer')).toBeNull()
        expect(document.querySelectorAll('#rail')).toHaveLength(1)
        expect(wrapper.find('.sidebar #rail .in-rail').exists()).toBe(true)
    })

    it('slides the sheet out on a move between routes with the same sheet title', async () => {
        emulateMobile()
        const { wrapper, router } = await mountApp('/railless')
        router.addRoute({
            path: '/railless-too',
            component: TeleportingView,
            meta: { railless: true, sheetTitle: 'Settings' }
        })
        await wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()

        await router.push('/railless-too')
        await nextTick()
        await nextTick()
        // Leaving: the panel is still drawn, with the rail in it.
        expect(document.querySelector('.p-drawer #rail')).not.toBeNull()

        await vi.waitFor(() => expect(document.querySelector('.p-drawer-mask')).toBeNull())
        await flushPromises()
        expect(document.querySelectorAll('#rail')).toHaveLength(1)
        expect(wrapper.find('.sidebar #rail .in-rail').exists()).toBe(true)
    })

    it('draws Settings with no rail and no rail toggle', async () => {
        const { wrapper } = await mountApp('/settings/speed')
        await vi.waitFor(() => expect(wrapper.find('.settings-view').exists()).toBe(true))
        useUiStore().toggleRail()
        await nextTick()

        const sidebar = wrapper.find('.sidebar')
        expect(sidebar.isVisible()).toBe(false)
        expect(sidebar.find('#rail').exists()).toBe(true)
        expect(wrapper.find('.rail-toggle').exists()).toBe(false)
        expect(wrapper.find('.settings-sidebar-aside').exists()).toBe(true)
    })

    it('puts the settings sidebar in a sheet titled Settings on a phone', async () => {
        emulateMobile()
        const { wrapper } = await mountApp('/settings/speed')
        await vi.waitFor(() => expect(wrapper.find('.settings-view').exists()).toBe(true))
        await flushPromises()
        await wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()
        expect(document.querySelector('.p-drawer-title')?.textContent).toBe('Settings')
        expect(document.querySelector('.p-drawer #rail .settings-sidebar-drawer')).not.toBeNull()
    })

    it('asks through its confirm dialog before a settings change is dropped', async () => {
        const { wrapper, router } = await mountApp('/settings/speed')
        await vi.waitFor(() => expect(wrapper.find('#speed-down').exists()).toBe(true))
        await wrapper.get('#speed-down').setValue('250')

        void router.push('/')
        await flushPromises()
        const box = document.querySelector('[role="alertdialog"]')
        expect(box?.textContent).toContain('Discard changes')
        expect(router.currentRoute.value.path).toBe('/settings/speed')
    })

    // A hardware keyboard's Escape, pressed where the focus is (its code is what PrimeVue reads).
    function pressEscape(target: Element) {
        target.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })
        )
    }

    it('closes the sheet on Escape', async () => {
        emulateMobile()
        const { wrapper } = await mountApp('/probe')
        const ui = useUiStore()
        await wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()
        expect(ui.mobileNavOpen).toBe(true)

        pressEscape(document.querySelector('.p-drawer')!)
        await vi.waitFor(() => expect(document.querySelector('.p-drawer-mask')).toBeNull())
        expect(ui.mobileNavOpen).toBe(false)
    })

    // The settings page's own discard guard, asked from the phone's sheet: a changed Speed page,
    // then a tap on another section in the sheet.
    async function askFromSheet() {
        emulateMobile()
        const app = await mountApp('/settings/speed')
        await vi.waitFor(() => expect(app.wrapper.find('#speed-down').exists()).toBe(true))
        await app.wrapper.get('#speed-down').setValue('250')
        await app.wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()
        document.querySelector<HTMLElement>('.p-drawer [data-test="nav-peers"]')!.click()
        await flushPromises()
        const box = document.querySelector('[role="alertdialog"]')
        expect(box?.textContent).toContain('Discard changes')
        return { ...app, box: box!, ui: useUiStore() }
    }

    const confirmButton = (box: Element, label: string) =>
        Array.from(box.querySelectorAll<HTMLButtonElement>('button')).find(
            (b) => b.textContent?.trim() === label
        )!

    // The draft stays, and so does the sheet it was asked from (LOOM-67).
    it('keeps the sheet open on Keep editing in the settings discard guard', async () => {
        const { wrapper, router, box, ui } = await askFromSheet()

        confirmButton(box, 'Keep editing').click()
        await vi.waitFor(() => expect(document.querySelector('[role="alertdialog"]')).toBeNull())
        await flushPromises()
        expect(router.currentRoute.value.path).toBe('/settings/speed')
        expect(ui.mobileNavOpen).toBe(true)
        expect(document.querySelector('.p-drawer #rail .settings-sidebar-drawer')).not.toBeNull()
        expect(wrapper.get<HTMLInputElement>('#speed-down').element.value).toBe('250')
    })

    it('moves and closes the sheet on Discard in the settings discard guard', async () => {
        const { wrapper, router, box, ui } = await askFromSheet()

        confirmButton(box, 'Discard').click()
        await flushPromises()
        expect(router.currentRoute.value.path).toBe('/settings/peers')
        expect(ui.mobileNavOpen).toBe(false)
        await vi.waitFor(() => expect(document.querySelector('.p-drawer-mask')).toBeNull())
        expect(wrapper.get('.settings-panel .page-head h2').text()).toBe('Peers')
    })

    // The confirm is on top of the sheet: Escape answers it alone (LOOM-68).
    it('closes only the discard confirm on Escape over the sheet', async () => {
        const { wrapper, router, box, ui } = await askFromSheet()

        pressEscape(box)
        await vi.waitFor(() => expect(document.querySelector('[role="alertdialog"]')).toBeNull())
        await flushPromises()
        expect(ui.mobileNavOpen).toBe(true)
        expect(document.querySelector('.p-drawer #rail .settings-sidebar-drawer')).not.toBeNull()
        expect(router.currentRoute.value.path).toBe('/settings/speed')
        expect(wrapper.get<HTMLInputElement>('#speed-down').element.value).toBe('250')
    })

    // An open list in the sheet takes Escape for itself (LOOM-83).
    it('closes only the sort list on Escape in the Filters sheet', async () => {
        emulateMobile()
        const { wrapper } = await mountApp('/')
        const ui = useUiStore()
        await wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()
        document.querySelector<HTMLElement>('.p-drawer .sort-column')!.click()
        await vi.waitFor(() => expect(document.querySelector('.p-select-overlay')).not.toBeNull())

        pressEscape(document.querySelector('.p-drawer .sort-column [role="combobox"]')!)
        await vi.waitFor(() => expect(document.querySelector('.p-select-overlay')).toBeNull())
        await flushPromises()
        expect(ui.mobileNavOpen).toBe(true)
        expect(document.querySelector('.p-drawer-mask')).not.toBeNull()
    })

    // A closed Select stops Escape too (PrimeVue's onEscapeKey), so the sheet must not wait for
    // the key to bubble: Escape on it closes the sheet, as anywhere else in it (LOOM-83).
    it('closes the sheet on Escape with focus on the closed sort Select', async () => {
        emulateMobile()
        const { wrapper } = await mountApp('/')
        const ui = useUiStore()
        await wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()

        pressEscape(document.querySelector('.p-drawer .sort-column [role="combobox"]')!)
        await vi.waitFor(() => expect(document.querySelector('.p-drawer-mask')).toBeNull())
        expect(ui.mobileNavOpen).toBe(false)
    })

    // An expanded rail section is a disclosure, not an open list: Escape on it closes the sheet.
    it('closes the sheet on Escape with focus on an expanded rail section', async () => {
        emulateMobile()
        const { wrapper } = await mountApp('/')
        const ui = useUiStore()
        await wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()
        const toggle = document.querySelector(
            '.p-drawer .rail-section-toggle[aria-expanded="true"]'
        )
        expect(toggle).not.toBeNull()

        pressEscape(toggle!)
        await vi.waitFor(() => expect(document.querySelector('.p-drawer-mask')).toBeNull())
        expect(ui.mobileNavOpen).toBe(false)
    })

    // A plain dialog over the sheet (as RemoveDialog is) answers Escape alone (LOOM-83).
    it('closes only a dialog over the sheet on Escape', async () => {
        emulateMobile()
        const { wrapper } = await mountApp('/dialog')
        const ui = useUiStore()
        await wrapper.find('.mobile-nav-toggle').trigger('click')
        await flushPromises()
        dialogOpen.value = true
        // The sheet is a role="dialog" too: the dialog is found by PrimeVue's class.
        const dialog = () => document.querySelector('.p-dialog')
        await vi.waitFor(() => expect(dialog()).not.toBeNull())

        pressEscape(dialog()!)
        await vi.waitFor(() => expect(dialog()).toBeNull())
        await flushPromises()
        expect(dialogOpen.value).toBe(false)
        expect(ui.mobileNavOpen).toBe(true)
        expect(document.querySelector('.p-drawer-mask')).not.toBeNull()
    })

    it('leaves the scrolling to the settings view on a railless route', async () => {
        const { wrapper, router } = await mountApp('/settings/speed')
        await vi.waitFor(() => expect(wrapper.find('.settings-view').exists()).toBe(true))
        expect(wrapper.find('.main-content').classes()).toContain('main-content--railless')

        await router.push('/')
        await flushPromises()
        expect(wrapper.find('.main-content').classes()).not.toContain('main-content--railless')
    })

    it('uses hash history', async () => {
        const router = createAppRouter()
        expect(router.resolve('/settings/speed').href).toContain('#/settings/speed')

        await router.push('/settings')
        expect(router.currentRoute.value.name).toBe('settings')
        expect(router.currentRoute.value.params.section).toBe('speed')

        await router.push('/no/such/page')
        expect(router.currentRoute.value.name).toBe('torrents')
    })
})

describe("App's styles for the phone's rail sheet", () => {
    let removeStyles: () => void
    beforeAll(() => {
        removeStyles = injectStyles(
            compileSheet('assets/main.scss'),
            compileComponentStyles('App.vue', App)
        )
    })
    afterAll(() => removeStyles())
    afterEach(() => {
        document.body.innerHTML = ''
        document.documentElement.classList.remove('dark-mode')
    })

    // The sort Select in the sheet is a control on the frame: its edge takes the frame's strong
    // border, 3:1 or more on the frame, not the decorative one.
    it.each([false, true])(
        "edges the sort Select in the frame's strong border (dark mode %s)",
        (dark) => {
            document.documentElement.classList.toggle('dark-mode', dark)
            const sheet = document.body.appendChild(document.createElement('div'))
            sheet.classList.add('rail-sheet')
            expect(tokenColor('--p-select-border-color', sheet)).toEqual(
                tokenColor('--app-border-strong', sheet)
            )
            expect(tokenColor('--p-select-border-color', sheet)).toEqual(parseColor('#60859f'))
        }
    )
})
