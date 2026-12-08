// The settings sections, listed once: their route key, the sidebar's label and the icon shared by
// the sidebar entry and the page header, in the sidebar's groups and order. Transmission holds what
// the daemon stores; Loom what this browser stores, and About.
export const SETTINGS_GROUPS = [
    {
        id: 'transmission',
        label: 'Transmission',
        sections: [
            { key: 'speed', label: 'Speed', icon: 'pi pi-gauge' },
            { key: 'peers', label: 'Peers', icon: 'pi pi-users' },
            { key: 'network', label: 'Network', icon: 'pi pi-globe' },
            { key: 'torrents', label: 'Torrents', icon: 'pi pi-download' }
        ]
    },
    {
        id: 'loom',
        label: 'Loom',
        sections: [
            { key: 'ui', label: 'User interface', icon: 'pi pi-palette' },
            { key: 'about', label: 'About', icon: 'pi pi-info-circle' }
        ]
    }
] as const

type SectionInfo = (typeof SETTINGS_GROUPS)[number]['sections'][number]
export type SettingsSection = SectionInfo['key']

const ALL: readonly SectionInfo[] = SETTINGS_GROUPS.flatMap(
    (g): readonly SectionInfo[] => g.sections
)

export const SETTINGS_SECTIONS: readonly SettingsSection[] = ALL.map((s) => s.key)

export function isSettingsSection(s: unknown): s is SettingsSection {
    return (SETTINGS_SECTIONS as readonly unknown[]).includes(s)
}

// Each section's icon, shared by its sidebar entry and its page header.
export const SETTINGS_ICONS = Object.fromEntries(ALL.map((s) => [s.key, s.icon])) as Record<
    SettingsSection,
    string
>
