import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { withQuery } from '@/__tests__/withQuery'
import { useServerPolling } from '@/composables/useServerPolling'
import { useTorrentList } from '@/composables/useTorrentList'
import { useSession } from '@/composables/useSession'
import { useSessionStats } from '@/composables/useSessionStats'
import { UnsupportedVersionError } from '@/lib/transmission'

const mocks = vi.hoisted(() => ({
    getTorrents: vi.fn(),
    getSession: vi.fn(),
    getSessionStats: vi.fn()
}))

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    getTorrents: mocks.getTorrents,
    getSession: mocks.getSession,
    getSessionStats: mocks.getSessionStats
}))

// The default poll interval from the builtin prefs.
const POLL = 2000

// Advances the faked interval timers, letting each fetch they start settle before the next one.
async function elapse(ms: number) {
    await vi.advanceTimersByTimeAsync(ms)
    await flushPromises()
}

const counts = () => ({
    torrents: mocks.getTorrents.mock.calls.length,
    stats: mocks.getSessionStats.mock.calls.length,
    session: mocks.getSession.mock.calls.length
})

const readers = () => ({
    list: useTorrentList(),
    stats: useSessionStats(),
    session: useSession()
})

describe('useServerPolling', () => {
    beforeEach(() => {
        localStorage.clear()
        vi.clearAllMocks()
        mocks.getTorrents.mockResolvedValue({ torrents: [] })
        mocks.getSession.mockResolvedValue({ alt_speed_enabled: false })
        mocks.getSessionStats.mockResolvedValue({ download_speed: 0 })
        // TanStack re-arms its interval after each fetch, so clearInterval must be faked as well.
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    })
    afterEach(() => {
        vi.useRealTimers()
    })

    it('polls the list and stats at the poll interval, the session every 30 s', async () => {
        withQuery(useServerPolling)
        await flushPromises()
        expect(counts()).toEqual({ torrents: 1, stats: 1, session: 1 })

        await elapse(POLL)
        expect(counts()).toEqual({ torrents: 2, stats: 2, session: 1 })

        await elapse(30_000 - POLL)
        expect(counts().session).toBe(2)
    })

    it('readers fetch once when there is no data, but do not poll', async () => {
        withQuery(readers)
        await flushPromises()
        expect(counts()).toEqual({ torrents: 1, stats: 1, session: 1 })

        await elapse(60_000)
        expect(counts()).toEqual({ torrents: 1, stats: 1, session: 1 })
    })

    it('readers mounted at different times cause no extra fetches', async () => {
        const { queryClient } = withQuery(() => {
            useServerPolling()
            return readers()
        })
        await flushPromises()
        expect(counts()).toEqual({ torrents: 1, stats: 1, session: 1 })

        await elapse(POLL / 2)
        const later = withQuery(readers, { queryClient })
        await flushPromises()
        expect(counts()).toEqual({ torrents: 1, stats: 1, session: 1 })

        // Ten poll intervals: one fetch per interval, whoever reads the data.
        await elapse(10 * POLL)
        expect(counts()).toEqual({ torrents: 11, stats: 11, session: 1 })
        expect(later.result.list.torrents.value).toEqual([])
    })

    it('stops polling once the daemon is unsupported', async () => {
        mocks.getTorrents.mockRejectedValue(new UnsupportedVersionError('5.4.0', '6.0.0'))
        withQuery(useServerPolling)
        await flushPromises()
        const first = counts()

        await elapse(60_000)
        expect(counts()).toEqual(first)
        expect(first.torrents).toBe(1)
    })
})
