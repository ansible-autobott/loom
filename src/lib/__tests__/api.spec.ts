import { describe, it, expect, vi, beforeEach } from 'vitest'

const { call } = vi.hoisted(() => ({ call: vi.fn() }))
vi.mock('@/lib/rpc', () => ({ rpc: { call } }))

import {
    addTorrent,
    getFreeSpace,
    getSession,
    getSessionStats,
    getTorrents,
    queueMove,
    removeTorrents,
    setLocation,
    setSession,
    setTorrents,
    testPort,
    torrentAction,
    updateBlocklist
} from '@/lib/api'

describe('api', () => {
    beforeEach(() => {
        call.mockReset()
        call.mockResolvedValue({})
    })

    it.each([
        [
            () => getTorrents(['id'], 'recently_active'),
            'torrent_get',
            { fields: ['id'], ids: 'recently_active' }
        ],
        [() => torrentAction('torrent_start_now', [1, 2]), 'torrent_start_now', { ids: [1, 2] }],
        [() => torrentAction('torrent_stop', [1]), 'torrent_stop', { ids: [1] }],
        [() => removeTorrents([1], true), 'torrent_remove', { ids: [1], delete_local_data: true }],
        [
            () => setLocation([1], '/d', true),
            'torrent_set_location',
            { ids: [1], location: '/d', move: true }
        ],
        [() => setTorrents([1], { upload_limit: 5 }), 'torrent_set', { ids: [1], upload_limit: 5 }],
        [
            () => addTorrent({ filename: 'magnet:?xt=x', paused: true }),
            'torrent_add',
            { filename: 'magnet:?xt=x', paused: true }
        ],
        [() => queueMove('top', [2]), 'queue_move_top', { ids: [2] }],
        [() => queueMove('bottom', [2]), 'queue_move_bottom', { ids: [2] }],
        [() => getSession(), 'session_get', {}],
        [() => getSession(['version']), 'session_get', { fields: ['version'] }],
        [() => setSession({ alt_speed_enabled: true }), 'session_set', { alt_speed_enabled: true }],
        [() => getSessionStats(), 'session_stats', undefined],
        [() => getFreeSpace('/d'), 'free_space', { path: '/d' }],
        [() => testPort('ipv4'), 'port_test', { ip_protocol: 'ipv4' }],
        [() => updateBlocklist(), 'blocklist_update', undefined]
    ])('%#', async (run, method, params) => {
        await run()
        if (params === undefined) {
            expect(call).toHaveBeenCalledWith(method)
        } else {
            expect(call).toHaveBeenCalledWith(method, params)
        }
    })

    it('maps torrent_added and torrent_duplicate', async () => {
        const ref = { id: 3, name: 'n', hash_string: 'h' }
        call.mockResolvedValueOnce({ torrent_duplicate: ref })
        expect(await addTorrent({ filename: 'x' })).toEqual({ duplicate: ref })
        call.mockResolvedValueOnce({ torrent_added: ref })
        expect(await addTorrent({ filename: 'x' })).toEqual({ added: ref })
    })

    it('omits ids when getTorrents gets none', async () => {
        await getTorrents(['id', 'name'])
        expect(call).toHaveBeenCalledWith('torrent_get', { fields: ['id', 'name'] })
    })
})
