import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import SettingsSection from '@/components/settings/SettingsSection.vue'

describe('SettingsSection', () => {
    it('is a section labelled by its title, with its description, actions and body', () => {
        const w = mount(SettingsSection, {
            props: { title: 'Tag groups', description: 'Sets of tags.' },
            attrs: { id: 'library-tags' },
            slots: {
                actions: '<button data-test="new">New group</button>',
                default: '<p data-test="body">Cards</p>'
            }
        })
        const h3 = w.get('h3')
        expect(h3.text()).toBe('Tag groups')
        expect(w.element.tagName).toBe('SECTION')
        expect(w.attributes('aria-labelledby')).toBe(h3.attributes('id'))
        expect(w.attributes('id')).toBe('library-tags')
        expect(w.get('[data-test="section-description"]').text()).toBe('Sets of tags.')
        expect(w.get('.settings-section-actions [data-test="new"]').text()).toBe('New group')
        expect(w.get('[data-test="body"]').text()).toBe('Cards')
    })

    it('shows a badge beside the title', () => {
        const w = mount(SettingsSection, { props: { title: 'Workflow', badge: 'Preview' } })
        expect(w.get('.settings-section-badge').text()).toBe('Preview')
    })

    it('without a title, keeps the actions and has no heading', () => {
        const w = mount(SettingsSection, {
            slots: { actions: '<button>New calendar</button>', default: '<p>List</p>' }
        })
        expect(w.find('h3').exists()).toBe(false)
        expect(w.attributes('aria-labelledby')).toBeUndefined()
        expect(w.get('.settings-section-actions').text()).toBe('New calendar')
    })

    it('has no header with nothing to put in it', () => {
        const w = mount(SettingsSection, { slots: { default: '<p>List</p>' } })
        expect(w.find('header').exists()).toBe(false)
    })
})
