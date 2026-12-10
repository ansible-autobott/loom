import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { parseColor } from '@/__tests__/colors'
import { compileComponentStyles, compileSheet, injectStyles } from '@/__tests__/styles'
import AddButton from './AddButton.vue'

describe('AddButton', () => {
    it('asks for the Add dialog when clicked', async () => {
        const w = mount(AddButton)
        await w.get('button').trigger('click')
        expect(w.emitted('add')).toHaveLength(1)
        expect(w.get('button').attributes('aria-label')).toBe('Add torrents')
    })
})

describe("AddButton's styles", () => {
    let removeStyles: () => void
    beforeAll(() => {
        removeStyles = injectStyles(
            compileSheet('assets/main.scss'),
            compileComponentStyles('components/topbar/AddButton.vue', AddButton)
        )
    })
    afterAll(() => removeStyles())
    afterEach(() => {
        document.body.innerHTML = ''
        document.documentElement.classList.remove('dark-mode')
    })

    // The one coral call to action (LOOM-112): Coral Ember with near-black ink, 4.99:1 (white on
    // it would be 3.80:1). The accent does not change with the mode. Its hover (the accent's hover
    // fill, the ink kept) is a :hover rule jsdom cannot apply: checked by eye.
    it.each([false, true])('fills the button in the coral accent (dark mode %s)', (dark) => {
        document.documentElement.classList.toggle('dark-mode', dark)
        const topbar = document.body.appendChild(document.createElement('header'))
        topbar.classList.add('topbar')
        const w = mount(AddButton, { attachTo: topbar })
        const style = getComputedStyle(w.get('button').element)
        expect(parseColor(style.backgroundColor)).toEqual(parseColor('#e1543b'))
        expect(parseColor(style.borderTopColor)).toEqual(parseColor('#e1543b'))
        expect(parseColor(style.color)).toEqual(parseColor('#06121a'))
        w.unmount()
    })
})
