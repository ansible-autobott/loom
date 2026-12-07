import { defineStore } from 'pinia'
import { reactive, ref } from 'vue'
import { defaultFilters, type ListFilters } from '@/lib/filters'
import type { Torrent, TorrentId } from '@/lib/types'

// Only the view's own state lives here (in memory); the torrents stay in TanStack Query.
export const useListViewStore = defineStore('listView', () => {
    const filters = reactive<ListFilters>(defaultFilters())
    const selection = ref(new Set<TorrentId>())

    function setFilter<K extends keyof ListFilters>(key: K, value: ListFilters[K]) {
        filters[key] = value
    }

    function select(ids: TorrentId[]) {
        selection.value = new Set(ids)
    }

    function clearSelection() {
        selection.value = new Set()
    }

    function pruneSelection(existing: TorrentId[]) {
        const keep = new Set(existing)
        const next = [...selection.value].filter((id) => keep.has(id))
        if (next.length !== selection.value.size) selection.value = new Set(next)
    }

    // In list order, without the ids a poll has since dropped.
    function selectedIds(existing: Torrent[]): TorrentId[] {
        return existing.map((t) => t.id).filter((id) => selection.value.has(id))
    }

    return { filters, selection, setFilter, select, clearSelection, pruneSelection, selectedIds }
})
