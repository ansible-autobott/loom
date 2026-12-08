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
        execArgv: nodeWebStorageOff,
        // `make coverage` (npm run test:coverage) gates on these. Report in coverage/ (gitignored).
        coverage: {
            provider: 'v8',
            include: ['src/**'],
            exclude: [
                '**/*.spec.ts',
                'src/__tests__/**',
                'src/test-setup.ts',
                'src/env.d.ts',
                'src/main.ts',
                '**/*.d.ts'
            ],
            reporter: ['text-summary', 'html'],
            // A floor, not a target: the coverage measured on 2026-12-08 (statements 94.59, branches 91.92,
            // functions 89.47, lines 95.79), each rounded down to a multiple of 5. Raise them as coverage grows;
            // never lower one to make a change pass.
            thresholds: {
                statements: 90,
                branches: 90,
                functions: 85,
                lines: 95
            }
        }
    }
})
