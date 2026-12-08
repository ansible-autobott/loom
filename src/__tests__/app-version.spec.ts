import { describe, expect, it } from 'vitest'
import { appVersion } from '@/app-version'

describe('appVersion', () => {
    it('uses LOOM_VERSION when the release build sets it', () => {
        expect(appVersion({ LOOM_VERSION: '1.2.0' }, '0.0.0')).toBe('1.2.0')
    })

    it('keeps a pre-release suffix', () => {
        expect(appVersion({ LOOM_VERSION: '1.0.0-rc1' }, '0.0.0')).toBe('1.0.0-rc1')
    })

    it('falls back to the package.json version when LOOM_VERSION is unset or empty', () => {
        expect(appVersion({}, '0.0.0')).toBe('0.0.0')
        expect(appVersion({ LOOM_VERSION: '' }, '0.0.0')).toBe('0.0.0')
    })
})
