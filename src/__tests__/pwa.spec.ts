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

    // Nordic Moon, the frame's colour in both modes and the icon's backdrop, so the splash screen
    // and the icon read as one tile.
    it('paints the browser chrome and the splash screen in the frame colour', () => {
        expect(pwaOptions.manifest ? pwaOptions.manifest.theme_color : undefined).toBe('#0b1e2a')
        expect(pwaOptions.manifest ? pwaOptions.manifest.background_color : undefined).toBe(
            '#0b1e2a'
        )
    })
})
