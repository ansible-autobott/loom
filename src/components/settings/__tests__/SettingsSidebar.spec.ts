import { describe, it, expect } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import SettingsSidebar from '@/components/settings/SettingsSidebar.vue'
import { useUiStore } from '@/stores/ui'

const Blank = defineComponent({ render: () => null })

async function mountSidebar(path: string, props: { variant?: 'aside' | 'drawer' } = {}) {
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
    return mount(SettingsSidebar, { props, global: { plugins: [router, pinia] } })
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
