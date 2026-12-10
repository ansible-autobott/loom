import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePrefsStore } from '../prefs'
import { BUILTIN_DEFAULTS } from '@/lib/config'
import { COLUMNS } from '@/lib/columns'

beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
})

describe('usePrefsStore', () => {
    it('starts from the builtin defaults', () => {
        expect(usePrefsStore().prefs).toEqual(BUILTIN_DEFAULTS)
    })

    it('local choices override server defaults and persist only changed keys', () => {
        const s = usePrefsStore()
        s.init({ notation24h: false })
        expect(s.prefs.notation24h).toBe(false)
        s.set('wrapHeader', true)
        expect(s.prefs.wrapHeader).toBe(true)
        expect(localStorage.getItem('loom-prefs')).toBe('{"wrapHeader":true}')
    })

    it('applies stored local values over server defaults on init', () => {
        localStorage.setItem('loom-prefs', '{"notation24h":true}')
        const s = usePrefsStore()
        s.init({ notation24h: false })
        expect(s.prefs.notation24h).toBe(true)
    })

    it('ignores a corrupt loom-prefs value', () => {
        for (const bad of ['{nope', '[1]', '"x"', 'null']) {
            localStorage.setItem('loom-prefs', bad)
            setActivePinia(createPinia())
            const s = usePrefsStore()
            s.init({})
            expect(s.prefs).toEqual(BUILTIN_DEFAULTS)
        }
    })

    it('drops unknown keys and repairs local columns', () => {
        localStorage.setItem(
            'loom-prefs',
            JSON.stringify({
                bogus: 1,
                columns: [
                    { id: 'ratio', width: 150, enabled: true },
                    { id: 'nope', width: 1, enabled: true }
                ]
            })
        )
        const s = usePrefsStore()
        s.init({})
        expect(s.prefs).not.toHaveProperty('bogus')
        expect(s.prefs.columns).toHaveLength(COLUMNS.length)
        expect(s.prefs.columns[0]).toEqual({ id: 'ratio', width: 150, enabled: true })
        // Appended disabled, except Name, which is always on.
        const rest = s.prefs.columns.slice(1)
        expect(rest.filter((c) => c.enabled).map((c) => c.id)).toEqual(['name'])
    })

    it('keeps nameFills false and the Name width over a reload', () => {
        const s = usePrefsStore()
        s.init({})
        s.set('nameFills', false)
        s.set(
            'columns',
            s.prefs.columns.map((c) => (c.id === 'name' ? { ...c, width: 800 } : c))
        )
        setActivePinia(createPinia())
        const reloaded = usePrefsStore()
        reloaded.init({})
        expect(reloaded.prefs.nameFills).toBe(false)
        expect(reloaded.prefs.columns.find((c) => c.id === 'name')!.width).toBe(800)
    })

    it('reset removes local overrides', () => {
        const s = usePrefsStore()
        s.init({ wrapHeader: true })
        s.set('wrapHeader', false)
        s.reset()
        expect(localStorage.getItem('loom-prefs')).toBeNull()
        expect(s.prefs.wrapHeader).toBe(true)
    })

    it('drops local values of the wrong type or shape', () => {
        localStorage.setItem(
            'loom-prefs',
            JSON.stringify({
                notation24h: 'yes',
                wrapHeader: true,
                pollIntervalMs: 0,
                sortDirection: 'up',
                sortColumn: 'nope',
                commonPaths: 'x',
                columns: [
                    { id: 'ratio', width: 'wide', enabled: true },
                    { id: 'eta', width: 0, enabled: true },
                    { id: 'size', width: 80, enabled: 1 },
                    { id: 'name', width: 90, enabled: true }
                ]
            })
        )
        const s = usePrefsStore()
        s.init({})
        expect(s.prefs.notation24h).toBe(BUILTIN_DEFAULTS.notation24h)
        expect(s.prefs.wrapHeader).toBe(true)
        expect(s.prefs.pollIntervalMs).toBe(BUILTIN_DEFAULTS.pollIntervalMs)
        expect(s.prefs.sortDirection).toBe(BUILTIN_DEFAULTS.sortDirection)
        expect(s.prefs.sortColumn).toBe(BUILTIN_DEFAULTS.sortColumn)
        expect(s.prefs.commonPaths).toEqual([])
        expect(s.prefs.columns[0]).toEqual({ id: 'name', width: 90, enabled: true })
        expect(s.prefs.columns).toHaveLength(COLUMNS.length)
    })

    it('keeps the in-memory value when storage throws', () => {
        const s = usePrefsStore()
        s.init({})
        const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('quota')
        })
        const rm = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
            throw new Error('blocked')
        })
        expect(() => s.set('wrapHeader', true)).not.toThrow()
        expect(s.prefs.wrapHeader).toBe(true)
        expect(() => s.reset()).not.toThrow()
        spy.mockRestore()
        rm.mockRestore()
    })
})
