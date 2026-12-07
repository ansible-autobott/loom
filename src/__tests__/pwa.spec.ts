import { describe, it, expect } from 'vitest'
import { pwaOptions } from '@/pwa.config'

describe('pwa options', () => {
    it('never caches RPC and has no navigation fallback', () => {
        expect(pwaOptions.workbox?.navigateFallback).toBeNull()
        expect(JSON.stringify(pwaOptions.workbox?.runtimeCaching ?? [])).not.toContain('rpc')
    })

    it('declares a maskable icon next to the plain ones', () => {
        const icons = pwaOptions.manifest ? (pwaOptions.manifest.icons ?? []) : []
        expect(icons.map((i) => i.sizes)).toEqual(['192x192', '512x512', '512x512'])
        expect(icons.filter((i) => i.purpose === 'maskable')).toHaveLength(1)
    })
})
