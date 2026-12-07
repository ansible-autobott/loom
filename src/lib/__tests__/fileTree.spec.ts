import { describe, it, expect } from 'vitest'
import type { FileStat, Priority, TorrentFile } from '@/lib/types'
import { buildFileTree, priorityArgs, wantedArgs } from '../fileTree'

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

describe('buildFileTree', () => {
    const files = [file('t/a/1', 10, 4), file('t/a/2', 20, 20), file('t/b', 5)]

    it('builds folders from paths and aggregates', () => {
        const [t] = buildFileTree(files, [stat(true, 0, 4), stat(true, 0, 20), stat()])
        expect(t.name).toBe('t')
        expect(t.key).toBe('t')
        expect(t.size).toBe(35)
        expect(t.done).toBe(24)
        expect(t.indices).toEqual([0, 1, 2])
        const [a, b] = t.children!
        expect(a.name).toBe('a')
        expect(a.path).toBe('t/a')
        expect(a.size).toBe(30)
        expect(a.indices).toEqual([0, 1])
        expect(a.children!.map((c) => c.name)).toEqual(['1', '2'])
        expect(b.name).toBe('b')
        expect(b.children).toBeUndefined()
        expect(b.indices).toEqual([2])
    })

    it('sorts folders before files, then by name', () => {
        const [t] = buildFileTree(
            [file('t/z', 1), file('t/b/x', 1), file('t/a', 1), file('t/c/y', 1)],
            [stat(), stat(), stat(), stat()]
        )
        expect(t.children!.map((c) => c.name)).toEqual(['b', 'c', 'a', 'z'])
    })

    it('marks a folder some when children differ', () => {
        const [t] = buildFileTree(files, [stat(false), stat(true), stat(true)])
        expect(t.wanted).toBe('some')
        expect(t.children![0].wanted).toBe('some')
        expect(t.children![1].wanted).toBe('all')
    })

    it('marks all and none uniformly', () => {
        expect(buildFileTree(files, [stat(), stat(), stat()])[0].wanted).toBe('all')
        expect(buildFileTree(files, [stat(false), stat(false), stat(false)])[0].wanted).toBe('none')
    })

    it('marks priority mixed when children differ', () => {
        const [t] = buildFileTree(files, [stat(true, 1), stat(true, 0), stat(true, 0)])
        expect(t.priority).toBe('mixed')
        expect(t.children![0].priority).toBe('mixed')
        expect(t.children![1].priority).toBe(0)
        const [u] = buildFileTree(files, [stat(true, -1), stat(true, -1), stat(true, -1)])
        expect(u.priority).toBe(-1)
    })

    it('gives a single-file torrent one top-level file node', () => {
        const nodes = buildFileTree([file('movie.mkv', 9, 3)], [stat(true, 1, 3)])
        expect(nodes).toHaveLength(1)
        expect(nodes[0]).toMatchObject({
            key: 'movie.mkv',
            name: 'movie.mkv',
            size: 9,
            done: 3,
            priority: 1,
            wanted: 'all',
            indices: [0]
        })
        expect(nodes[0].children).toBeUndefined()
    })

    it('keeps a file with missing stats out of trouble', () => {
        const nodes = buildFileTree([file('a', 1)], [])
        expect(nodes[0].wanted).toBe('none')
    })

    it('builds a 5000-file tree and aggregates it', () => {
        const many: TorrentFile[] = []
        const stats: FileStat[] = []
        for (let i = 0; i < 5000; i++) {
            many.push(file(`root/d${i % 50}/s${i % 7}/f${i}`, 2, 1))
            stats.push(stat(i % 2 === 0, 0, 1))
        }
        const start = performance.now()
        const [root] = buildFileTree(many, stats)
        const elapsed = performance.now() - start
        expect(root.size).toBe(10000)
        expect(root.done).toBe(5000)
        expect(root.indices).toHaveLength(5000)
        expect(root.wanted).toBe('some')
        expect(root.children).toHaveLength(50)
        expect(elapsed).toBeLessThan(1000)
    })
})

describe('args', () => {
    const [t] = buildFileTree(
        [file('t/a/1', 1), file('t/a/2', 1), file('t/b', 1)],
        [stat(), stat(), stat()]
    )
    const a = t.children![0]

    it('turns a folder into files_unwanted indices', () => {
        expect(wantedArgs(a, false)).toEqual({ files_unwanted: [0, 1] })
        expect(wantedArgs(a, true)).toEqual({ files_wanted: [0, 1] })
    })

    it('turns a priority into priority_high indices', () => {
        expect(priorityArgs(a, 1)).toEqual({ priority_high: [0, 1] })
        expect(priorityArgs(a, 0)).toEqual({ priority_normal: [0, 1] })
        expect(priorityArgs(a, -1)).toEqual({ priority_low: [0, 1] })
    })
})
