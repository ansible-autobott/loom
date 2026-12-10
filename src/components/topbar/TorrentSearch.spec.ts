import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { parseColor } from '@/__tests__/colors'
import { compileComponentStyles, compileSheet, injectStyles } from '@/__tests__/styles'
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

describe("TorrentSearch's styles", () => {
    let removeStyles: () => void
    beforeAll(() => {
        removeStyles = injectStyles(
            compileSheet('assets/main.scss'),
            compileComponentStyles('components/topbar/TorrentSearch.vue', TorrentSearch)
        )
    })
    afterAll(() => removeStyles())
    afterEach(() => {
        document.body.innerHTML = ''
        document.documentElement.classList.remove('dark-mode')
    })

    // The field is a control on the frame: its edge takes the frame's strong border, 3:1 or more
    // on the frame, not the decorative one.
    it.each([false, true])(
        "edges the field in the frame's strong border (dark mode %s)",
        (dark) => {
            document.documentElement.classList.toggle('dark-mode', dark)
            setActivePinia(createPinia())
            const topbar = document.body.appendChild(document.createElement('header'))
            topbar.classList.add('topbar')
            const w = mount(TorrentSearch, { attachTo: topbar })
            expect(parseColor(getComputedStyle(w.find('input').element).borderTopColor)).toEqual(
                parseColor('#60859f')
            )
            w.unmount()
        }
    )
})
