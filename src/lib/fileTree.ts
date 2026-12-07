import type { FileStat, Priority, TorrentFile, TorrentSetArgs } from './types'

export interface FileNode {
    // Full path, unique across the tree; used as the expanded-state key.
    key: string
    name: string
    path: string
    size: number
    done: number
    wanted: 'all' | 'none' | 'some'
    priority: Priority | 'mixed'
    indices: number[]
    children?: FileNode[]
}

// Running totals of a node while files are being added.
interface Acc {
    node: FileNode
    wantedCount: number
    priority: Priority | 'mixed' | null
    children?: Map<string, Acc>
}

function newAcc(name: string, path: string, folder: boolean): Acc {
    return {
        node: {
            key: path,
            name,
            path,
            size: 0,
            done: 0,
            wanted: 'none',
            priority: 0,
            indices: []
        },
        wantedCount: 0,
        priority: null,
        children: folder ? new Map() : undefined
    }
}

function add(acc: Acc, index: number, file: TorrentFile, stat: FileStat | undefined) {
    const { node } = acc
    node.size += file.length
    node.done += stat?.bytes_completed ?? file.bytes_completed
    node.indices.push(index)
    if (stat?.wanted) acc.wantedCount++
    const priority = stat?.priority ?? 0
    if (acc.priority === null) acc.priority = priority
    else if (acc.priority !== priority) acc.priority = 'mixed'
}

function finish(acc: Acc): FileNode {
    const { node } = acc
    node.wanted =
        acc.wantedCount === 0 ? 'none' : acc.wantedCount === node.indices.length ? 'all' : 'some'
    node.priority = acc.priority ?? 0
    if (acc.children) {
        node.children = [...acc.children.values()].sort(foldersFirst).map(finish)
    }
    return node
}

function foldersFirst(x: Acc, y: Acc) {
    const byKind = (x.children ? 0 : 1) - (y.children ? 0 : 1)
    if (byKind) return byKind
    return x.node.name < y.node.name ? -1 : x.node.name > y.node.name ? 1 : 0
}

// One pass over the files; each file is added to every ancestor folder, so the cost is
// files * depth and nothing is recomputed per row.
export function buildFileTree(files: TorrentFile[], stats: FileStat[]): FileNode[] {
    const roots = new Map<string, Acc>()
    files.forEach((file, index) => {
        const parts = file.name.split('/')
        let level = roots
        let path = ''
        parts.forEach((part, depth) => {
            path = depth === 0 ? part : `${path}/${part}`
            const isFile = depth === parts.length - 1
            let acc = level.get(part)
            if (!acc) {
                acc = newAcc(part, path, !isFile)
                level.set(part, acc)
            }
            add(acc, index, file, stats[index])
            if (acc.children) level = acc.children
        })
    })
    return [...roots.values()].sort(foldersFirst).map(finish)
}

export function wantedArgs(node: FileNode, wanted: boolean): TorrentSetArgs {
    return wanted ? { files_wanted: node.indices } : { files_unwanted: node.indices }
}

export function priorityArgs(node: FileNode, p: Priority): TorrentSetArgs {
    if (p === 1) return { priority_high: node.indices }
    if (p === -1) return { priority_low: node.indices }
    return { priority_normal: node.indices }
}
