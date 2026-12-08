import { describe, it, expect } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import SettingsSidebar from '@/components/settings/SettingsSidebar.vue'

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
    return mount(SettingsSidebar, { props, global: { plugins: [router] } })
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

    it('takes its variant as a class, aside by default', async () => {
        const aside = await mountSidebar('/settings/speed')
        expect(aside.get('nav').classes()).toEqual(['settings-sidebar', 'settings-sidebar-aside'])
        const drawer = await mountSidebar('/settings/speed', { variant: 'drawer' })
        expect(drawer.get('nav').classes()).toEqual(['settings-sidebar', 'settings-sidebar-drawer'])
    })
})
