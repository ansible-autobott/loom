import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import type { QueryClient } from '@tanstack/vue-query'
import { withQuery } from '@/__tests__/withQuery'
import { queryKeys } from '@/composables/queryKeys'
import { useTorrentList } from '@/composables/useTorrentList'
import { useConnection } from '@/composables/useConnection'
import { UnsupportedVersionError } from '@/lib/transmission'

const mocks = vi.hoisted(() => ({ getTorrents: vi.fn() }))

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    getTorrents: mocks.getTorrents
}))

async function poll(queryClient: QueryClient) {
    await queryClient.refetchQueries({ queryKey: queryKeys.torrents })
    await flushPromises()
}

async function mountConnection() {
    const mounted = withQuery(() => ({ list: useTorrentList(), connection: useConnection() }))
    await flushPromises()
    return mounted
}

describe('useConnection', () => {
    beforeEach(() => {
        localStorage.clear()
        mocks.getTorrents.mockReset()
        vi.useFakeTimers({ toFake: ['setInterval'] })
    })
    afterEach(() => {
        vi.useRealTimers()
    })

    it('reports lost after 3 failures and clears on success', async () => {
        mocks.getTorrents
            .mockResolvedValueOnce({ torrents: [{ id: 1 }] })
            .mockRejectedValueOnce(new Error('down'))
            .mockRejectedValueOnce(new Error('down'))
            .mockRejectedValueOnce(new Error('down'))
            .mockResolvedValueOnce({ torrents: [{ id: 1 }] })
        const { result, queryClient } = await mountConnection()
        const { lost } = result.connection
        expect(lost.value).toBe(false)

        await poll(queryClient)
        await poll(queryClient)
        expect(lost.value).toBe(false)

        await poll(queryClient)
        expect(lost.value).toBe(true)

        await poll(queryClient)
        expect(lost.value).toBe(false)
    })

    it('exposes UnsupportedVersionError', async () => {
        const unsupported = new UnsupportedVersionError('5.4.0', '6.0.0')
        mocks.getTorrents.mockRejectedValueOnce(unsupported)
        const { result } = await mountConnection()
        expect(result.connection.unsupported.value).toBe(unsupported)
    })

    it('reports no unsupported version for other errors or once the list loads', async () => {
        mocks.getTorrents
            .mockRejectedValueOnce(new Error('down'))
            .mockResolvedValueOnce({ torrents: [] })
        const { result, queryClient } = await mountConnection()
        expect(result.list.error.value).toBeInstanceOf(Error)
        expect(result.connection.unsupported.value).toBeNull()

        await poll(queryClient)
        expect(result.connection.unsupported.value).toBeNull()
    })
})
