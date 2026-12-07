import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { withQuery } from '@/__tests__/withQuery'
import { queryKeys } from '@/composables/queryKeys'
import { useTorrentActions } from '@/composables/useTorrentActions'
import { RpcError } from '@/lib/transmission'

const mocks = vi.hoisted(() => ({
    torrentAction: vi.fn(),
    removeTorrents: vi.fn(),
    setTorrents: vi.fn(),
    addTorrent: vi.fn(),
    getTorrents: vi.fn(),
    refresh: vi.fn(),
    toastAdd: vi.fn()
}))

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    torrentAction: mocks.torrentAction,
    removeTorrents: mocks.removeTorrents,
    setTorrents: mocks.setTorrents,
    addTorrent: mocks.addTorrent,
    getTorrents: mocks.getTorrents
}))

vi.mock('@/composables/useTorrentList', () => ({ requestFullTorrentRefresh: mocks.refresh }))
vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: mocks.toastAdd }) }))

describe('useTorrentActions', () => {
    beforeEach(() => vi.clearAllMocks())
    afterEach(() => vi.unstubAllGlobals())

    it('starts torrents and invalidates the list', async () => {
        mocks.torrentAction.mockResolvedValue(undefined)
        const { result, queryClient } = withQuery(useTorrentActions)
        const spy = vi.spyOn(queryClient, 'invalidateQueries')

        await result.start.mutateAsync([1, 2])
        await flushPromises()
        expect(mocks.torrentAction).toHaveBeenCalledWith('torrent_start', [1, 2])
        expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.torrents })
        expect(mocks.toastAdd).not.toHaveBeenCalled()
    })

    it('requests a full refresh after remove', async () => {
        mocks.removeTorrents.mockResolvedValue(undefined)
        const { result, queryClient } = withQuery(useTorrentActions)

        await result.remove.mutateAsync({ ids: [3], deleteLocalData: true })
        expect(mocks.removeTorrents).toHaveBeenCalledWith([3], true)
        expect(mocks.refresh).toHaveBeenCalledWith(queryClient)
    })

    it('invalidates the detail key of each id after setTorrent', async () => {
        mocks.setTorrents.mockResolvedValue(undefined)
        const { result, queryClient } = withQuery(useTorrentActions)
        const spy = vi.spyOn(queryClient, 'invalidateQueries')

        await result.setTorrent.mutateAsync({ ids: [4, 5], args: { download_limit: 9 } })
        expect(mocks.setTorrents).toHaveBeenCalledWith([4, 5], { download_limit: 9 })
        expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.torrentDetail(4) })
        expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.torrentDetail(5) })
    })

    it('toasts the RPC error_string on failure', async () => {
        mocks.torrentAction.mockRejectedValue(new RpcError(1, 'Server error', 'disk full'))
        const { result, queryClient } = withQuery(useTorrentActions)
        const spy = vi.spyOn(queryClient, 'invalidateQueries')

        result.stop.mutate([1])
        await flushPromises()
        expect(mocks.toastAdd).toHaveBeenCalledWith({
            severity: 'error',
            summary: 'disk full',
            life: 5000
        })
        expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.torrents })
    })

    it('toasts a duplicate add as info', async () => {
        mocks.addTorrent.mockResolvedValue({
            duplicate: { id: 1, name: 'ubuntu', hash_string: 'h' }
        })
        const { result } = withQuery(useTorrentActions)

        await result.add.mutateAsync({ filename: 'magnet:x' })
        expect(mocks.refresh).toHaveBeenCalled()
        expect(mocks.toastAdd).toHaveBeenCalledWith({
            severity: 'info',
            summary: 'Already added: ubuntu',
            life: 3000
        })
    })

    it('toasts a new add as success', async () => {
        mocks.addTorrent.mockResolvedValue({ added: { id: 1, name: 'ubuntu', hash_string: 'h' } })
        const { result } = withQuery(useTorrentActions)

        await result.add.mutateAsync({ filename: 'magnet:x' })
        expect(mocks.toastAdd).toHaveBeenCalledWith({
            severity: 'success',
            summary: 'Added: ubuntu',
            life: 3000
        })
    })

    it('copies magnet links to the clipboard', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined)
        vi.stubGlobal('navigator', { clipboard: { writeText } })
        mocks.getTorrents.mockResolvedValue({
            torrents: [
                { id: 2, magnet_link: 'magnet:b' },
                { id: 1, magnet_link: 'magnet:a' }
            ]
        })
        const { result } = withQuery(useTorrentActions)

        await result.copyMagnet.mutateAsync([1, 2])
        expect(mocks.getTorrents).toHaveBeenCalledWith(['id', 'magnet_link'], [1, 2])
        expect(writeText).toHaveBeenCalledWith('magnet:a\nmagnet:b')
        expect(mocks.toastAdd).toHaveBeenCalledWith({
            severity: 'success',
            summary: 'Copied 2 magnet link(s)',
            life: 3000
        })
    })

    it('toasts an error when the clipboard is unavailable', async () => {
        vi.stubGlobal('navigator', {})
        mocks.getTorrents.mockResolvedValue({ torrents: [{ id: 1, magnet_link: 'magnet:a' }] })
        const { result } = withQuery(useTorrentActions)

        result.copyMagnet.mutate([1])
        await flushPromises()
        expect(mocks.toastAdd).toHaveBeenCalledWith({
            severity: 'error',
            summary: 'Could not copy to the clipboard.',
            life: 5000
        })
    })
})
