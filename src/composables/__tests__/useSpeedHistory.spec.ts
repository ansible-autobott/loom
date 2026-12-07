import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import type { QueryClient } from '@tanstack/vue-query'
import { withQuery } from '@/__tests__/withQuery'
import { queryKeys } from '@/composables/queryKeys'
import { SPEED_HISTORY_SECONDS, resetSpeedHistory, useSpeedHistory } from '../useSpeedHistory'
import type { SessionStats } from '@/lib/types'

const mocks = vi.hoisted(() => ({ getSessionStats: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    getSessionStats: mocks.getSessionStats
}))

const stats = (down: number, up: number) =>
    ({ download_speed: down, upload_speed: up }) as SessionStats

// A stats update that landed at `at` (ms).
const update = (qc: QueryClient, at: number, down: number, up: number) =>
    qc.setQueryData(queryKeys.stats, stats(down, up), { updatedAt: at })

beforeEach(() => {
    resetSpeedHistory()
    mocks.getSessionStats.mockReset()
    mocks.getSessionStats.mockResolvedValue(stats(1, 2))
})

describe('useSpeedHistory', () => {
    it('records one sample per stats update', async () => {
        const { result, queryClient } = withQuery(() => useSpeedHistory())
        await flushPromises()
        const first = result.samples.value.length
        expect(first).toBe(1)

        update(queryClient, Date.now() + 2000, 10, 20)
        await flushPromises()
        expect(result.samples.value.at(-1)).toMatchObject({ down: 10, up: 20 })
        expect(result.samples.value).toHaveLength(2)
    })

    it('keeps only the last 300 seconds', async () => {
        const { result, queryClient } = withQuery(() => useSpeedHistory())
        await flushPromises()
        const base = Date.now() + 1000
        update(queryClient, base, 1, 1)
        await flushPromises()
        update(queryClient, base + 100_000, 2, 2)
        await flushPromises()
        update(queryClient, base + SPEED_HISTORY_SECONDS * 1000 + 1, 3, 3)
        await flushPromises()

        const downs = result.samples.value.map((s) => s.down)
        expect(downs).toEqual([2, 3])
    })

    it('ignores a repeated stats update', async () => {
        const { result, queryClient } = withQuery(() => useSpeedHistory())
        await flushPromises()
        const at = Date.now() + 5000
        update(queryClient, at, 5, 5)
        await flushPromises()
        const n = result.samples.value.length
        update(queryClient, at, 6, 6)
        await flushPromises()
        expect(result.samples.value).toHaveLength(n)
    })

    it('records once with two callers', async () => {
        const first = withQuery(() => useSpeedHistory())
        await flushPromises()
        const second = withQuery(() => useSpeedHistory(), first)
        await flushPromises()
        update(first.queryClient, Date.now() + 5000, 7, 7)
        await flushPromises()
        expect(second.result.samples).toBe(first.result.samples)
        expect(first.result.samples.value.filter((s) => s.down === 7)).toHaveLength(1)
    })
})
