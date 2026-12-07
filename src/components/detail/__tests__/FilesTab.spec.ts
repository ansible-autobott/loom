import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import type { FileStat, Priority, Torrent, TorrentFile } from '@/lib/types'
import TreeTable from 'primevue/treetable'
import type { TreeNode } from 'primevue/treenode'
import FilesTab from '../FilesTab.vue'

const mocks = vi.hoisted(() => ({ setTorrents: vi.fn() }))

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    setTorrents: mocks.setTorrents
}))

const file = (name: string, length: number, done = 0): TorrentFile => ({
    name,
    length,
    bytes_completed: done,
    begin_piece: 0,
    end_piece: 0
})
const stat = (wanted = true, priority: Priority = 0, done = 0): FileStat => ({
    wanted,
    priority,
    bytes_completed: done
})

// t > a > (1, 2), b
const FILES = [file('t/a/1', 10, 5), file('t/a/2', 10, 10), file('t/b', 20)]
const torrent = (stats: FileStat[], files = FILES): Torrent => ({
    id: 7,
    files,
    file_stats: stats
})
const allWanted = () => [stat(), stat(), stat()]

let wrapper: VueWrapper

function mountTab(t: Torrent) {
    wrapper = mount(FilesTab, {
        props: { torrent: t },
        global: {
            plugins: [PrimeVue, ToastService, [VueQueryPlugin, { queryClient: new QueryClient() }]]
        }
    })
    return wrapper
}

const box = (key: string) => wrapper.get(`[data-testid="wanted-${key}"]`)
const boxInput = (key: string) => box(key).get<HTMLInputElement>('input')
const checked = (key: string) => boxInput(key).element.checked
const rowNames = () => wrapper.findAll('tbody tr').map((r) => r.find('.name').text())

describe('FilesTab', () => {
    beforeEach(() => {
        mocks.setTorrents.mockReset()
        mocks.setTorrents.mockResolvedValue(undefined)
    })
    afterEach(() => wrapper.unmount())

    it('shows the single top folder expanded and its children collapsed', () => {
        mountTab(torrent(allWanted()))
        expect(rowNames()).toEqual(['t', 'a', 'b'])
    })

    it('shows a message when there are no files', () => {
        mountTab({ id: 7 })
        expect(wrapper.text()).toContain('No files.')
        wrapper.unmount()
        mountTab({ id: 7, files: [], file_stats: [] })
        expect(wrapper.text()).toContain('No files.')
    })

    it('shows folder progress from aggregated sums', () => {
        mountTab(torrent([stat(true, 0, 5), stat(true, 0, 10), stat()]))
        // t: 15 of 40
        expect(wrapper.findAll('tbody tr')[0].text()).toContain('37.5%')
    })

    it('hides the size column on a phone', () => {
        mountTab(torrent(allWanted()))
        const withSize = wrapper.findAll('thead th').length
        wrapper.unmount()
        const original = window.matchMedia
        window.matchMedia = ((q: string) => ({
            matches: true,
            media: q,
            addEventListener: () => {},
            removeEventListener: () => {}
        })) as unknown as typeof window.matchMedia
        try {
            mountTab(torrent(allWanted()))
            expect(wrapper.findAll('thead th').length).toBe(withSize - 1)
        } finally {
            window.matchMedia = original
        }
    })

    it('unwants a fully wanted folder and shows it at once', async () => {
        mocks.setTorrents.mockReturnValue(new Promise(() => {}))
        mountTab(torrent(allWanted()))
        expect(checked('t')).toBe(true)
        await boxInput('t').setValue(false)
        expect(mocks.setTorrents).toHaveBeenCalledWith([7], { files_unwanted: [0, 1, 2] })
        expect(checked('t')).toBe(false)
        expect(checked('t/b')).toBe(false)
    })

    it('wants a partly wanted folder', async () => {
        mountTab(torrent([stat(false), stat(), stat()]))
        expect(box('t').attributes('data-p-indeterminate')).toBe('true')
        await boxInput('t').setValue(true)
        expect(mocks.setTorrents).toHaveBeenCalledWith([7], { files_wanted: [0, 1, 2] })
    })

    it('shows Mixed for a mixed priority and sets a priority', async () => {
        mountTab(torrent([stat(true, 1), stat(), stat()]))
        const select = wrapper.getComponent('[data-testid="priority-t"]') as VueWrapper
        expect(select.text()).toContain('Mixed')
        select.vm.$emit('update:modelValue', -1)
        await flushPromises()
        expect(mocks.setTorrents).toHaveBeenCalledWith([7], { priority_low: [0, 1, 2] })
    })

    it('keeps the requested state until the server confirms it', async () => {
        mocks.setTorrents.mockResolvedValue(undefined)
        mountTab(torrent(allWanted()))
        await boxInput('t/b').setValue(false)
        await flushPromises()
        // The write settled without the server data changing: the server value wins again.
        expect(checked('t/b')).toBe(true)
    })

    it('drops the pending state once a poll matches it', async () => {
        let resolve!: () => void
        mocks.setTorrents.mockReturnValue(new Promise<void>((r) => (resolve = r)))
        mountTab(torrent(allWanted()))
        await boxInput('t/b').setValue(false)
        await wrapper.setProps({ torrent: torrent([stat(), stat(), stat(false)]) })
        expect(checked('t/b')).toBe(false)
        resolve()
        await flushPromises()
        expect(checked('t/b')).toBe(false)
    })

    it('keeps a later pending edit when an earlier overlapping write rejects', async () => {
        let rejectFirst!: (e: Error) => void
        mocks.setTorrents
            .mockReturnValueOnce(new Promise((_, rej) => (rejectFirst = rej)))
            .mockReturnValueOnce(new Promise(() => {}))
        mountTab(torrent(allWanted()))
        const select = () => wrapper.getComponent('[data-testid="priority-t/b"]') as VueWrapper
        select().vm.$emit('update:modelValue', 1)
        await flushPromises()
        select().vm.$emit('update:modelValue', -1)
        await flushPromises()
        expect(select().text()).toContain('Low')
        rejectFirst(new Error('boom'))
        await flushPromises()
        // The second request is still unconfirmed; the first one's rejection must not clear it.
        expect(select().text()).toContain('Low')
    })

    it('keeps expanded folders across a refetch', async () => {
        mountTab(torrent(allWanted()))
        await wrapper.findAll('tbody tr')[1].get('button').trigger('click')
        expect(rowNames()).toEqual(['t', 'a', '1', '2', 'b'])
        await wrapper.setProps({ torrent: torrent([stat(), stat(), stat(false, 0, 3)]) })
        expect(rowNames()).toEqual(['t', 'a', '1', '2', 'b'])
    })

    describe('large folders', { timeout: 20000 }, () => {
        const big = () => {
            const files = Array.from({ length: 450 }, (_, i) =>
                file(`t/f${String(i).padStart(3, '0')}`, 10, 1)
            )
            return { files, stats: files.map(() => stat()) }
        }
        const bigTorrent = (done = 1) => {
            const { files, stats } = big()
            return torrent(
                stats.map((s) => ({ ...s, bytes_completed: done })),
                files.map((f) => ({ ...f, bytes_completed: done }))
            )
        }
        const names = () => wrapper.findAll('tbody tr').length
        const moreButton = () => wrapper.find('button.more')

        it('renders 200 file rows plus a show-more row', () => {
            mountTab(bigTorrent())
            // t + 200 files + the more row
            expect(names()).toBe(1 + 200 + 1)
            expect(moreButton().text()).toBe('Show 250 more')
            expect(wrapper.findAll('[data-testid^="wanted-"]')).toHaveLength(201)
        })

        it('raises the limit by 200 per click and keeps it across a refetch', async () => {
            mountTab(bigTorrent())
            await moreButton().trigger('click')
            expect(wrapper.findAll('[data-testid^="wanted-"]')).toHaveLength(401)
            expect(moreButton().text()).toBe('Show 50 more')
            await wrapper.setProps({ torrent: bigTorrent(2) })
            expect(wrapper.findAll('[data-testid^="wanted-"]')).toHaveLength(401)
            await moreButton().trigger('click')
            expect(moreButton().exists()).toBe(false)
            expect(wrapper.findAll('[data-testid^="wanted-"]')).toHaveLength(451)
        })

        it('keeps row identity for rows that did not change across a poll', async () => {
            mountTab(bigTorrent())
            const find = (key: string) => {
                const walk = (nodes: TreeNode[]): TreeNode | undefined => {
                    for (const n of nodes) {
                        if (n.key === key) return n
                        const hit = n.children && walk(n.children)
                        if (hit) return hit
                    }
                }
                return walk(wrapper.getComponent(TreeTable).props('value') as TreeNode[])
            }
            const before = find('t/f005')
            const changedBefore = find('t/f006')
            const next = bigTorrent()
            next.file_stats![6].bytes_completed = 9
            next.files![6].bytes_completed = 9
            await wrapper.setProps({ torrent: next })
            expect(find('t/f005')).toBe(before)
            expect(find('t/f006')).not.toBe(changedBefore)
        })
    })
})
