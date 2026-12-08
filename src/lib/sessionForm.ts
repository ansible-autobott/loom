import type { Session, SessionSetArgs } from '@/lib/types'

export const SETTINGS_SECTIONS = ['speed', 'peers', 'network', 'torrents', 'ui', 'about'] as const
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]

export function isSettingsSection(s: unknown): s is SettingsSection {
    return (SETTINGS_SECTIONS as readonly unknown[]).includes(s)
}

// Each section's icon, shared by its sidebar entry and its page header.
export const SETTINGS_ICONS: Record<SettingsSection, string> = {
    speed: 'pi pi-gauge',
    peers: 'pi pi-users',
    network: 'pi pi-globe',
    torrents: 'pi pi-download',
    ui: 'pi pi-palette',
    about: 'pi pi-info-circle'
}

function same(a: unknown, b: unknown): boolean {
    if (Array.isArray(a) && Array.isArray(b)) {
        return a.length === b.length && a.every((v, i) => v === b[i])
    }
    return a === b
}

// Only the keys the user changed go to session_set, so an untouched setting is never rewritten.
export function diffSession(original: Session, draft: Partial<Session>): SessionSetArgs {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(draft) as (keyof Session)[]) {
        if (!same(original[key], draft[key])) out[key] = draft[key]
    }
    return out as SessionSetArgs
}

// The schedule's day bitmask: bit 0 is Sunday.
export const SCHED_DAYS = { sun: 1, mon: 2, tue: 4, wed: 8, thu: 16, fri: 32, sat: 64 } as const
export type SchedDay = keyof typeof SCHED_DAYS
export const SCHED_PRESETS = { everyday: 127, weekdays: 62, weekend: 65 } as const

export function daysToMask(days: SchedDay[]): number {
    return days.reduce((mask, d) => mask | SCHED_DAYS[d], 0)
}

export function maskToDays(mask: number): SchedDay[] {
    return (Object.keys(SCHED_DAYS) as SchedDay[]).filter((d) => (mask & SCHED_DAYS[d]) !== 0)
}

// Minutes after midnight <-> 'HH:MM'.
export function minutesToTime(m: number): string {
    const h = Math.floor(m / 60)
    return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export function timeToMinutes(s: string): number {
    const [h, m] = s.split(':').map(Number)
    return h * 60 + m
}

// Never both off: the UI refuses to uncheck the last one, this is the fallback if it is asked.
export function transportsFromFlags(utp: boolean, tcp: boolean): string[] {
    const out: string[] = []
    if (utp) out.push('utp')
    if (tcp) out.push('tcp')
    return out.length ? out : ['utp', 'tcp']
}

export type FieldKind = 'port' | 'count' | 'ratio'

// The message for an invalid value, or null. An emptied input reads as '' (or null).
export function fieldError(value: unknown, kind: FieldKind): string | null {
    const n = typeof value === 'number' ? value : NaN
    if (kind === 'port') {
        return Number.isInteger(n) && n >= 1 && n <= 65535
            ? null
            : 'Enter a whole number from 1 to 65535'
    }
    if (kind === 'count') {
        return Number.isInteger(n) && n >= 0 ? null : 'Enter a whole number of 0 or more'
    }
    return Number.isFinite(n) && n >= 0 ? null : 'Enter a number of 0 or more'
}

// The error message of each checked field, null where it is valid.
export function fieldErrors(
    draft: Partial<Session>,
    checks: readonly (readonly [keyof Session, FieldKind])[]
): Partial<Record<keyof Session, string | null>> {
    return Object.fromEntries(checks.map(([key, kind]) => [key, fieldError(draft[key], kind)]))
}
