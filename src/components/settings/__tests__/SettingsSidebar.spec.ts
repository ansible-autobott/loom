import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { parseColor } from '@/__tests__/colors'
import { compileComponentStyles, compileSheet, injectStyles } from '@/__tests__/styles'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import SettingsSidebar from '@/components/settings/SettingsSidebar.vue'
import { useUiStore } from '@/stores/ui'

const Blank = defineComponent({ render: () => null })

async function mountSidebar(
    path: string,
    props: { variant?: 'aside' | 'drawer' } = {},
    attachTo?: Element
) {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/', component: Blank },
            { path: '/settings/:section', component: Blank }
        ]
    })
    await router.push(path)
    const pinia = createPinia()
    setActivePinia(pinia)
    return mount(SettingsSidebar, { props, attachTo, global: { plugins: [router, pinia] } })
}

const SECTIONS = ['speed', 'peers', 'network', 'torrents', 'ui', 'about']

describe('SettingsSidebar', () => {
    it('lists the six sections under the Transmission and Loom groups', async () => {
        const w = await mountSidebar('/settings/speed')
        expect(w.get('nav').attributes('aria-label')).toBe('Settings')
        expect(w.findAll('.nav-group').map((g) => g.text())).toEqual(['Transmission', 'Loom'])

        const groups = w.findAll('[role="group"]')
        const labels = groups.map((g) => g.findAll('.nav-item').map((a) => a.text()))
        expect(labels).toEqual([
            ['Speed', 'Peers', 'Network', 'Torrents'],
            ['User interface', 'About']
        ])
        // Each group is named by its label.
        for (const g of groups) {
            expect(w.get(`#${g.attributes('aria-labelledby')}`).classes()).toContain('nav-group')
        }
        expect(
            groups.flatMap((g) => g.findAll('.nav-item').map((a) => a.attributes('href')))
        ).toEqual(SECTIONS.map((s) => `/settings/${s}`))
    })

    it('marks the open section only', async () => {
        const w = await mountSidebar('/settings/network')
        const current = w.findAll('[aria-current="page"]')
        expect(current).toHaveLength(1)
        expect(current[0]!.text()).toBe('Network')
        expect(current[0]!.classes()).toContain('active')
        expect(w.findAll('.nav-item.active')).toHaveLength(1)
    })

    it('starts with a way back to the torrents, above the groups', async () => {
        const w = await mountSidebar('/settings/ui')
        const back = w.get('nav').element.firstElementChild!
        expect(back.textContent).toBe('Back to torrents')
        expect(back.getAttribute('href')).toBe('/')
        expect(back.getAttribute('aria-current')).toBeNull()
    })

    // LOOM-81: a navigation waiting for a Save marks the row that leads where it goes.
    it('marks the row a navigation waits on as busy, the way back too', async () => {
        const w = await mountSidebar('/settings/speed')
        const back = w.get('[data-test="nav-back"]')
        expect(back.attributes('aria-busy')).toBeUndefined()

        useUiStore().setNavAwaitingSave('/')
        await w.vm.$nextTick()
        expect(back.attributes('aria-busy')).toBe('true')
        expect(back.get('i').classes()).toEqual(['pi', 'pi-spinner', 'pi-spin'])
        expect(w.findAll('[aria-busy]')).toHaveLength(1)

        useUiStore().setNavAwaitingSave(null)
        await w.vm.$nextTick()
        expect(back.attributes('aria-busy')).toBeUndefined()
        expect(back.get('i').classes()).toEqual(['pi', 'pi-arrow-left'])
    })

    it('takes its variant as a class, aside by default', async () => {
        const aside = await mountSidebar('/settings/speed')
        expect(aside.get('nav').classes()).toEqual(['settings-sidebar', 'settings-sidebar-aside'])
        const drawer = await mountSidebar('/settings/speed', { variant: 'drawer' })
        expect(drawer.get('nav').classes()).toEqual(['settings-sidebar', 'settings-sidebar-drawer'])
    })
})

describe("SettingsSidebar's styles", () => {
    let removeStyles: () => void
    beforeAll(() => {
        removeStyles = injectStyles(
            compileSheet('assets/main.scss'),
            compileComponentStyles('components/settings/SettingsSidebar.vue', SettingsSidebar)
        )
    })
    afterAll(() => removeStyles())
    afterEach(() => {
        document.body.innerHTML = ''
        document.documentElement.classList.remove('dark-mode')
    })

    /** The sidebar on the open page `ui`, on the canvas or in the phone's drawer (the frame). */
    async function mountStyled(where: 'light' | 'dark' | 'drawer') {
        const parent = document.body.appendChild(document.createElement('div'))
        if (where === 'drawer') parent.classList.add('rail-sheet')
        const variant = where === 'drawer' ? 'drawer' : 'aside'
        const w = await mountSidebar('/settings/ui', { variant }, parent)
        // After the mount: the ui store the sidebar creates applies the stored mode, `auto`, which
        // jsdom resolves to light.
        document.documentElement.classList.toggle('dark-mode', where === 'dark')
        return w
    }

    const colorOf = (el: Element) => parseColor(getComputedStyle(el).color)

    // The coral marks the open page (LOOM-112): the active entry's icon, in the accent's text tone
    // of the place it is drawn in. Its leading bar, an inset box-shadow, is checked by eye.
    it.each([
        ['light', '#a93f2a'],
        ['dark', '#ec6a50'],
        ['drawer', '#f0806a']
    ] as const)("draws the open page's icon in coral (%s)", async (where, coral) => {
        const w = await mountStyled(where)
        expect(colorOf(w.get('[data-test="nav-ui"] i').element)).toEqual(parseColor(coral))
        w.unmount()
    })

    // Its label stays blue, in the primary's text tone: 6.36:1 on the tint, where the plain
    // primary would be 4.47:1.
    it("draws the open page's label in the primary's text tone", async () => {
        const w = await mountStyled('light')
        expect(colorOf(w.get('[data-test="nav-ui"] .nav-label').element)).toEqual(
            parseColor('#34505f')
        )
        w.unmount()
    })

    it('keeps the other entries in the secondary text', async () => {
        const w = await mountStyled('light')
        const speed = w.get('[data-test="nav-speed"]')
        expect(colorOf(speed.element)).toEqual(parseColor('#556570'))
        expect(colorOf(speed.get('i').element)).toEqual(parseColor('#556570'))
        w.unmount()
    })
})
