import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import license from 'rollup-plugin-license'
import pkg from './package.json'
import { pwaOptions } from './src/pwa.config'
import { appVersion } from './src/app-version'
import { inlinedNotices, loadPolicy, packageNotice, verdict } from './scripts/licenses.mjs'

// THIRD_PARTY_LICENSES.txt in dist/: the notices of every package bundled into the build, which their licenses
// require to travel with each copy of the release zip. The build fails on a bundled package licenses.json does not
// allow, the same rule `make license-check` applies to the whole production tree.
const policy = loadPolicy()

// Packages the build ships that the plugin cannot see: those that never pass through rollup as a JS module (the CSS
// and fonts main.ts imports, and the workbox runtime vite-plugin-pwa writes into dist/workbox-*.js), and those another
// package bundles into its own dist (inlinedNotices of scripts/licenses.mjs). Keep the names in step with the CSS
// imports of main.ts and the workbox:<module> markers of dist/workbox-*.js.
const unbundledPackages = [
    ...[
        'primeflex',
        'primeicons',
        '@fontsource-variable/inter',
        'workbox-core',
        'workbox-precaching',
        'workbox-routing',
        'workbox-strategies'
    ].map(packageNotice),
    ...inlinedNotices
].map((notice) => {
    if (!verdict(notice.name, notice.version, notice.license, policy).ok) {
        throw new Error(
            `${notice.name}@${notice.version}: license ${notice.license} is not allowed by licenses.json`
        )
    }
    return notice
})

const notices = license({
    thirdParty: {
        allow: {
            test: (dep) =>
                verdict(dep.name ?? '', dep.version ?? '', dep.license ?? undefined, policy).ok,
            failOnUnlicensed: true,
            failOnViolation: true
        },
        output: {
            file: fileURLToPath(new URL('./dist/THIRD_PARTY_LICENSES.txt', import.meta.url)),
            template: (deps) =>
                [...deps, ...unbundledPackages]
                    .map((dep) =>
                        [
                            `${dep.name} ${dep.version}`,
                            `License: ${dep.license}`,
                            '',
                            (dep.licenseText ?? '(no license text shipped with the package)').trim()
                        ].join('\n')
                    )
                    .join(`\n\n${'-'.repeat(80)}\n\n`)
        }
    }
})

// The libraries go into chunks of their own, apart from loom's code: each stays under Vite's 500 kB chunk warning, and
// a release that changes only loom's code leaves the library chunks, and the browser's cached copies, as they were.
// PrimeVue alone is over 800 kB minified, so its heaviest components and the Aura theme preset get chunks of their
// own. The chunks only import downwards (tables → inputs → the rest of PrimeVue), since the paginator uses the select
// and number inputs, and the select and autocomplete use the virtual scroller; a group that breaks this order makes
// the build report a circular chunk. The first pattern that matches a module decides its chunk. vue-draggable-plus,
// which bundles SortableJS into its own dist, gets a chunk of its own: the torrent table's header reorders its columns
// with it, as the settings page does its column list. Apart from the vendor chunk, a release that updates one leaves
// the other, and the browser's cached copy of it, as it was.
const vendorGroups: [RegExp, string][] = [
    [/\/node_modules\/@primeuix\/themes\//, 'primevue-theme'],
    [/\/node_modules\/primevue\/treetable\//, 'primevue-treetable'],
    [/\/node_modules\/primevue\/(datatable|column|paginator)\//, 'primevue-datatable'],
    [
        /\/node_modules\/primevue\/(select|autocomplete|inputnumber|virtualscroller)\//,
        'primevue-inputs'
    ],
    [/\/node_modules\/(primevue|@primevue|@primeuix)\//, 'primevue'],
    [/\/node_modules\/(@vue|vue|vue-router|pinia)\//, 'vue'],
    [/\/node_modules\/vue-draggable-plus\//, 'sortable'],
    [/\/node_modules\//, 'vendor']
]

function vendorChunk(id: string): string | undefined {
    return vendorGroups.find(([pattern]) => pattern.test(id))?.[1]
}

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
    plugins: [vue(), VitePWA(pwaOptions), ...(command === 'build' ? [notices] : [])],
    define: {
        'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion(process.env, pkg.version))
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
        outDir: 'dist',
        rollupOptions: {
            output: { manualChunks: vendorChunk }
        }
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
