import { describe, it, expect } from 'vitest'
import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import TorrentsLink from './TorrentsLink.vue'

const Blank = defineComponent({ render: () => null })

async function mountLink() {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/', component: Blank },
            { path: '/settings/:section', component: Blank }
        ]
    })
    await router.push('/settings/speed')
    const pinia = createPinia()
    setActivePinia(pinia)
    return { w: mount(TorrentsLink, { global: { plugins: [router, pinia] } }), router }
}

describe('TorrentsLink', () => {
    it('leads back to the torrents, named for where it goes', async () => {
        const { w, router } = await mountLink()
        const link = w.get('[data-test="nav-back"]')
        expect(link.attributes('href')).toBe('/')
        expect(link.attributes('aria-label')).toBe('Back to torrents')
        expect(link.attributes('title')).toBe('Back to torrents')
        expect(link.get('i').classes()).toEqual(['pi', 'pi-arrow-left'])
        expect(link.get('i').attributes('aria-hidden')).toBe('true')

        await link.trigger('click')
        await flushPromises()
        expect(router.currentRoute.value.path).toBe('/')
    })

    // LOOM-81: while the way back waits for a Save, it shows a spinner in place of its arrow.
    it('shows it is busy while the way back waits for a Save', async () => {
        const { w } = await mountLink()
        const link = w.get('[data-test="nav-back"]')
        expect(link.attributes('aria-busy')).toBeUndefined()

        useUiStore().setNavAwaitingSave('/settings/peers')
        await w.vm.$nextTick()
        expect(link.attributes('aria-busy')).toBeUndefined()

        useUiStore().setNavAwaitingSave('/')
        await w.vm.$nextTick()
        expect(link.attributes('aria-busy')).toBe('true')
        expect(link.get('i').classes()).toEqual(['pi', 'pi-spinner', 'pi-spin'])

        useUiStore().setNavAwaitingSave(null)
        await w.vm.$nextTick()
        expect(link.attributes('aria-busy')).toBeUndefined()
        expect(link.get('i').classes()).toEqual(['pi', 'pi-arrow-left'])
    })
})
