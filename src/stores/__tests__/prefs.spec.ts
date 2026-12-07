import { describe, it, expect, beforeEach } from 'vitest'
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
        expect(s.prefs.columns.slice(1).every((c) => !c.enabled)).toBe(true)
    })

    it('reset removes local overrides', () => {
        const s = usePrefsStore()
        s.init({ wrapHeader: true })
        s.set('wrapHeader', false)
        s.reset()
        expect(localStorage.getItem('loom-prefs')).toBeNull()
        expect(s.prefs.wrapHeader).toBe(true)
    })
})
