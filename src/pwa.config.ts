import type { VitePWAOptions } from 'vite-plugin-pwa'

// Kept out of vite.config.ts so a spec can import it: the Vite config pulls in Node-only code that
// does not load under jsdom. Only the static app shell is cached. There is no runtime caching and
// no navigation fallback, so /rpc always goes to the network.
export const pwaOptions: Partial<VitePWAOptions> = {
    registerType: 'autoUpdate',
    manifest: {
        name: 'loom',
        short_name: 'loom',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        theme_color: '#141a22',
        background_color: '#141a22',
        icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            {
                src: 'icons/icon-maskable-512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable'
            }
        ]
    },
    workbox: {
        navigateFallback: null,
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        runtimeCaching: []
    }
}
