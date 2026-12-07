import { describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useListViewStore } from '../listView'

beforeEach(() => setActivePinia(createPinia()))

describe('useListViewStore', () => {
    it('starts with default filters and no selection', () => {
        const s = useListViewStore()
        expect(s.filters).toEqual({
            status: 'all',
            priority: null,
            label: null,
            tracker: null,
            search: ''
        })
        expect(s.selection.size).toBe(0)
    })

    it('sets one filter at a time', () => {
        const s = useListViewStore()
        s.setFilter('status', 'seeding')
        s.setFilter('search', 'x')
        expect(s.filters.status).toBe('seeding')
        expect(s.filters.search).toBe('x')
        expect(s.filters.label).toBeNull()
    })

    it('replaces and clears the selection', () => {
        const s = useListViewStore()
        s.select([1, 2])
        s.select([3])
        expect([...s.selection]).toEqual([3])
        s.clearSelection()
        expect(s.selection.size).toBe(0)
    })

    it('drops selected ids that no longer exist', () => {
        const s = useListViewStore()
        s.select([1, 2])
        expect(s.selectedIds([{ id: 1 }])).toEqual([1])
        s.pruneSelection([2, 5])
        expect([...s.selection]).toEqual([2])
    })

    it('returns selected ids in the order of the list', () => {
        const s = useListViewStore()
        s.select([3, 1])
        expect(s.selectedIds([{ id: 1 }, { id: 2 }, { id: 3 }])).toEqual([1, 3])
    })
})
