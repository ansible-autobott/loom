import { describe, it, expect } from 'vitest'
import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import SettingsLink from './SettingsLink.vue'

const Blank = defineComponent({ render: () => null })

async function mountLink() {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/', component: Blank },
            { path: '/settings', component: Blank }
        ]
    })
    await router.push('/')
    return { w: mount(SettingsLink, { global: { plugins: [router] } }), router }
}

describe('SettingsLink', () => {
    it('leads to the settings, named for where it goes', async () => {
        const { w, router } = await mountLink()
        const link = w.get('a')
        expect(link.attributes('href')).toBe('/settings')
        expect(link.attributes('aria-label')).toBe('Settings')
        expect(link.attributes('title')).toBe('Settings')
        expect(link.get('i').classes()).toEqual(['pi', 'pi-cog'])
        expect(link.get('i').attributes('aria-hidden')).toBe('true')

        await link.trigger('click')
        await flushPromises()
        expect(router.currentRoute.value.path).toBe('/settings')
    })
})
