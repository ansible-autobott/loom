import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { availableParallelism } from 'node:os'
import { fileURLToPath, URL } from 'node:url'

// Node 25+ has a global localStorage of its own (Web Storage, on by default), undefined without
// --localstorage-file, and it hides jsdom's: every spec that touches localStorage fails. Turned off
// in the test forks, on the Node versions that know the flag.
const nodeWebStorageOff = process.allowedNodeEnvironmentFlags.has('--experimental-webstorage')
    ? ['--no-experimental-webstorage']
    : []

export default defineConfig({
    plugins: [vue()],
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url))
        }
    },
    test: {
        environment: 'jsdom',
        globals: true,
        setupFiles: ['./src/test-setup.ts'],
        pool: 'forks',
        // Four forks at most, and no more than the machine has CPUs: CI's runner has two, and four
        // forks there would share them, running every test about twice as slowly. (Vitest 4 took
        // these out of `poolOptions`.)
        maxWorkers: Math.min(4, availableParallelism()),
        execArgv: nodeWebStorageOff
    }
})
