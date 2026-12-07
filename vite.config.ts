import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json'
import { pwaOptions } from './src/pwa.config'

// The dev server proxies Transmission's RPC endpoint and, when TRANSMISSION_USER is set, signs
// requests in with Basic auth (production relies on the browser's own Basic auth prompt). A
// request that already carries an Authorization header is passed through untouched.
const target = process.env.TRANSMISSION_URL ?? 'http://localhost:9091'
const user = process.env.TRANSMISSION_USER
const basic = user
    ? 'Basic ' +
      Buffer.from(`${user}:${process.env.TRANSMISSION_PASSWORD ?? ''}`).toString('base64')
    : undefined

export default defineConfig(({ command }) => ({
    plugins: [vue(), VitePWA(pwaOptions)],
    define: {
        'import.meta.env.VITE_APP_VERSION': JSON.stringify(pkg.version)
    },
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url))
        }
    },
    // Dev mimics Transmission's /transmission/web/ so the relative ../rpc resolves to
    // /transmission/rpc as in production; builds stay relocatable.
    base: command === 'serve' ? '/transmission/web/' : './',
    build: {
        outDir: 'dist'
    },
    server: {
        proxy: {
            '/transmission/rpc': {
                target,
                changeOrigin: true,
                configure: (proxy) => {
                    proxy.on('proxyReq', (proxyReq, req) => {
                        if (basic && !req.headers.authorization) {
                            proxyReq.setHeader('Authorization', basic)
                        }
                    })
                }
            }
        }
    }
}))
