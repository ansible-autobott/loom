import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import TorrentSearch from './TorrentSearch.vue'

describe('compact TorrentSearch', () => {
    function make() {
        setActivePinia(createPinia())
        return mount(TorrentSearch, { props: { compact: true }, attachTo: document.body })
    }

    it('is an icon until tapped, then folds back on Escape or an empty blur', async () => {
        const w = make()
        expect(w.find('input').exists()).toBe(false)
        await w.find('button.search-toggle').trigger('click')
        expect(w.find('input').exists()).toBe(true)
        await w.find('input').trigger('blur')
        expect(w.find('input').exists()).toBe(false)

        await w.find('button.search-toggle').trigger('click')
        await w.find('input').trigger('keydown', { key: 'Escape' })
        expect(w.find('input').exists()).toBe(false)
        w.unmount()
    })

    it('stays open on blur while it holds text', async () => {
        const w = make()
        await w.find('button.search-toggle').trigger('click')
        await w.find('input').setValue('abc')
        await w.find('input').trigger('blur')
        expect(w.find('input').exists()).toBe(true)
        w.unmount()
    })
})
