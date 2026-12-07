import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { withQuery } from '@/__tests__/withQuery'
import { DETAIL_FIELDS, useTorrentDetail } from '@/composables/useTorrentDetail'
import { usePrefsStore } from '@/stores/prefs'
import type { TorrentId } from '@/lib/types'

const mocks = vi.hoisted(() => ({ getTorrents: vi.fn() }))

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    getTorrents: mocks.getTorrents
}))

describe('useTorrentDetail', () => {
    beforeEach(() => {
        localStorage.clear()
        mocks.getTorrents.mockReset()
        mocks.getTorrents.mockResolvedValue({ torrents: [{ id: 5, name: 'five' }] })
    })
    afterEach(() => {
        vi.useRealTimers()
    })

    it('does not fetch while closed and polls while open', async () => {
        const id = ref<TorrentId | null>(null)
        const { result } = withQuery(() => useTorrentDetail(id))
        usePrefsStore().set('pollIntervalMs', 1000)
        await flushPromises()
        expect(mocks.getTorrents).not.toHaveBeenCalled()
        expect(result.torrent.value).toBeUndefined()

        vi.useFakeTimers()
        id.value = 5
        await vi.advanceTimersByTimeAsync(0)
        expect(mocks.getTorrents).toHaveBeenCalledTimes(1)
        expect(mocks.getTorrents).toHaveBeenCalledWith(DETAIL_FIELDS, [5])
        expect(result.torrent.value?.name).toBe('five')

        await vi.advanceTimersByTimeAsync(1000)
        expect(mocks.getTorrents).toHaveBeenCalledTimes(2)

        id.value = null
        await vi.advanceTimersByTimeAsync(3000)
        expect(mocks.getTorrents).toHaveBeenCalledTimes(2)
    })

    it('reports a torrent the daemon no longer has as loaded but absent', async () => {
        mocks.getTorrents.mockResolvedValue({ torrents: [] })
        const { result } = withQuery(() => useTorrentDetail(ref<TorrentId | null>(9)))
        await flushPromises()
        expect(result.torrent.value).toBeUndefined()
        expect(result.isLoading.value).toBe(false)
        expect(result.isSuccess.value).toBe(true)
    })
})
