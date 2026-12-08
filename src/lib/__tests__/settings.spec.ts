import { describe, it, expect } from 'vitest'
import { SETTINGS_GROUPS, SETTINGS_ICONS, SETTINGS_SECTIONS, isSettingsSection } from '../settings'

describe('settings sections', () => {
    it('lists every section once, in the sidebar order', () =>
        expect(SETTINGS_SECTIONS).toEqual(['speed', 'peers', 'network', 'torrents', 'ui', 'about']))

    it('groups the sections as the sidebar shows them', () =>
        expect(SETTINGS_GROUPS.map((g) => [g.label, g.sections.map((s) => s.key)])).toEqual([
            ['Transmission', ['speed', 'peers', 'network', 'torrents']],
            ['Loom', ['ui', 'about']]
        ]))

    it('gives each section its icon', () => {
        expect(Object.keys(SETTINGS_ICONS)).toEqual([...SETTINGS_SECTIONS])
        expect(SETTINGS_ICONS.ui).toBe('pi pi-palette')
    })

    it('recognizes a section key', () => {
        expect(isSettingsSection('peers')).toBe(true)
        expect(isSettingsSection('bogus')).toBe(false)
        expect(isSettingsSection(undefined)).toBe(false)
    })
})
