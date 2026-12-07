import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import type { QueryClient } from '@tanstack/vue-query'
import { withQuery } from '@/__tests__/withQuery'
import { queryKeys } from '@/composables/queryKeys'
import { requestFullTorrentRefresh, useTorrentList } from '@/composables/useTorrentList'
import { usePrefsStore } from '@/stores/prefs'
import { listFields } from '@/lib/columns'
import { BUILTIN_DEFAULTS } from '@/lib/config'

const mocks = vi.hoisted(() => ({ getTorrents: vi.fn(), sessionGeneration: vi.fn() }))

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    getTorrents: mocks.getTorrents,
    sessionGeneration: mocks.sessionGeneration
}))

const defaultFields = listFields(BUILTIN_DEFAULTS.columns.filter((c) => c.enabled).map((c) => c.id))

// A poll is driven by hand: useTorrentList only reads, and no poller is mounted here.
async function poll(queryClient: QueryClient) {
    await queryClient.refetchQueries({ queryKey: queryKeys.torrents })
    await flushPromises()
}

async function mountList() {
    const mounted = withQuery(useTorrentList)
    await flushPromises()
    return mounted
}

const ids = (list: { id: number }[]) => list.map((t) => t.id)

describe('useTorrentList', () => {
    beforeEach(() => {
        localStorage.clear()
        mocks.getTorrents.mockReset()
        mocks.sessionGeneration.mockReset()
        mocks.sessionGeneration.mockReturnValue(0)
        // The clock only moves when a test sets it, so polls are never more than 45 s apart.
        vi.useFakeTimers({ toFake: ['Date'] })
    })
    afterEach(() => {
        vi.useRealTimers()
    })

    it('fetches everything first, then recently_active', async () => {
        mocks.getTorrents
            .mockResolvedValueOnce({ torrents: [{ id: 1, name: 'a' }] })
            .mockResolvedValueOnce({ torrents: [], removed: [] })
        const { result, queryClient } = await mountList()
        expect(result.torrents.value).toEqual([{ id: 1, name: 'a' }])

        await poll(queryClient)
        const calls = mocks.getTorrents.mock.calls
        expect(calls[0][0]).toEqual(defaultFields)
        expect(calls[0][1]).toBeUndefined()
        expect(calls[1][0]).toEqual(defaultFields)
        expect(calls[1][1]).toBe('recently_active')
    })

    it('merges deltas and drops removed ids', async () => {
        mocks.getTorrents
            .mockResolvedValueOnce({
                torrents: [
                    { id: 1, name: 'a', rate_download: 0 },
                    { id: 2, name: 'b' },
                    { id: 3, name: 'c' }
                ]
            })
            .mockResolvedValueOnce({ torrents: [{ id: 1, rate_download: 5 }], removed: [2] })
        const { result, queryClient } = await mountList()

        await poll(queryClient)
        expect(result.torrents.value).toEqual([
            { id: 1, name: 'a', rate_download: 5 },
            { id: 3, name: 'c' }
        ])
    })

    it('refetches everything when an enabled column adds a field', async () => {
        mocks.getTorrents
            .mockResolvedValueOnce({ torrents: [{ id: 1 }] })
            .mockResolvedValueOnce({ torrents: [{ id: 1, upload_ratio: 2 }] })
            .mockResolvedValueOnce({ torrents: [] })
        const { queryClient } = await mountList()

        const store = usePrefsStore()
        store.set(
            'columns',
            store.prefs.columns.map((c) => (c.id === 'ratio' ? { ...c, enabled: true } : c))
        )
        await poll(queryClient)
        const calls = mocks.getTorrents.mock.calls
        expect(calls[1][1]).toBeUndefined()
        expect(calls[1][0]).toContain('upload_ratio')

        // The new field set is now the known one, so polling goes back to deltas.
        await poll(queryClient)
        expect(calls[2][1]).toBe('recently_active')
        expect(calls[2][0]).toContain('upload_ratio')
    })

    it('refetches everything after requestFullTorrentRefresh', async () => {
        mocks.getTorrents
            .mockResolvedValueOnce({ torrents: [{ id: 1 }, { id: 2 }] })
            .mockResolvedValueOnce({ torrents: [{ id: 1 }] })
        const { result, queryClient } = await mountList()

        requestFullTorrentRefresh(queryClient)
        await flushPromises()
        expect(mocks.getTorrents).toHaveBeenCalledTimes(2)
        expect(mocks.getTorrents.mock.calls[1][1]).toBeUndefined()
        // A full answer replaces the list instead of being merged into it.
        expect(ids(result.torrents.value)).toEqual([1])
    })

    it('recovers from a daemon restart', async () => {
        mocks.getTorrents
            .mockResolvedValueOnce({ torrents: [{ id: 1 }, { id: 2 }] })
            .mockResolvedValueOnce({ torrents: [{ id: 99 }], removed: [] })
            .mockResolvedValueOnce({ torrents: [{ id: 99 }] })
        const { result, queryClient } = await mountList()

        await poll(queryClient)
        expect(mocks.getTorrents.mock.calls[1][1]).toBe('recently_active')

        await poll(queryClient)
        expect(mocks.getTorrents.mock.calls[2][1]).toBeUndefined()
        expect(ids(result.torrents.value)).toEqual([99])
    })

    // A restart can renumber the torrents inside the old id range: no id is new, yet id 1 is now
    // another torrent. The new session id is what gives it away.
    it('refetches everything after a daemon restart that reuses the ids', async () => {
        mocks.getTorrents
            .mockResolvedValueOnce({
                torrents: [
                    { id: 1, name: 'a' },
                    { id: 2, name: 'b' }
                ]
            })
            .mockResolvedValueOnce({ torrents: [{ id: 1, name: 'x' }] })
        const { result, queryClient } = await mountList()
        expect(result.sessionGeneration.value).toBe(0)

        // Another poll met the new session first.
        mocks.sessionGeneration.mockReturnValue(1)
        await poll(queryClient)
        expect(mocks.getTorrents.mock.calls[1][1]).toBeUndefined()
        expect(result.torrents.value).toEqual([{ id: 1, name: 'x' }])
        expect(result.sessionGeneration.value).toBe(1)
    })

    it('refetches everything at once when the restart shows up during a delta', async () => {
        mocks.getTorrents
            .mockResolvedValueOnce({
                torrents: [
                    { id: 1, name: 'a' },
                    { id: 2, name: 'b' }
                ]
            })
            .mockImplementationOnce(async () => {
                // This very request met the new session.
                mocks.sessionGeneration.mockReturnValue(1)
                return { torrents: [{ id: 1, name: 'x' }], removed: [] }
            })
            .mockResolvedValueOnce({
                torrents: [
                    { id: 1, name: 'x' },
                    { id: 2, name: 'y' }
                ]
            })
        const { result, queryClient } = await mountList()

        await poll(queryClient)
        const calls = mocks.getTorrents.mock.calls
        expect(calls).toHaveLength(3)
        expect(calls[1][1]).toBe('recently_active')
        expect(calls[2][1]).toBeUndefined()
        expect(result.torrents.value).toEqual([
            { id: 1, name: 'x' },
            { id: 2, name: 'y' }
        ])
        expect(result.sessionGeneration.value).toBe(1)
    })

    // Transmission reports recently_active and removed for the last 60 s only. A longer gap
    // (hidden tab, suspend, a long poll interval) would leave stale and removed torrents behind.
    it('refetches everything when the last successful poll is more than 45 s old', async () => {
        const start = new Date('2026-12-07T10:00:00Z').getTime()
        vi.setSystemTime(start)
        mocks.getTorrents
            .mockResolvedValueOnce({ torrents: [{ id: 1 }, { id: 2 }] })
            .mockResolvedValueOnce({ torrents: [], removed: [] })
            .mockResolvedValueOnce({ torrents: [{ id: 1 }] })
        const { result, queryClient } = await mountList()

        vi.setSystemTime(start + 45_000)
        await poll(queryClient)
        expect(mocks.getTorrents.mock.calls[1][1]).toBe('recently_active')

        vi.setSystemTime(start + 45_000 + 45_001)
        await poll(queryClient)
        expect(mocks.getTorrents.mock.calls[2][1]).toBeUndefined()
        expect(ids(result.torrents.value)).toEqual([1])
    })

    it('refetches everything after a failed poll', async () => {
        mocks.getTorrents
            .mockResolvedValueOnce({ torrents: [{ id: 1 }] })
            .mockRejectedValueOnce(new Error('down'))
            .mockResolvedValueOnce({ torrents: [{ id: 1 }] })
        const { result, queryClient } = await mountList()

        await poll(queryClient)
        expect(result.error.value).toBeInstanceOf(Error)
        // The failed poll keeps the last list on screen.
        expect(ids(result.torrents.value)).toEqual([1])

        await poll(queryClient)
        expect(mocks.getTorrents.mock.calls[2][1]).toBeUndefined()
        expect(result.error.value).toBeNull()
    })
})
