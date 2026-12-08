import { defineComponent, type ComponentOptions } from 'vue'
import DataTable from 'primevue/datatable'

// PrimeVue's DataTable (4.5.5, and still on its master) removes its column-resize listeners as the
// event 'document' instead of mousemove and mouseup, so they stay on the document after the drag
// ends or the table unmounts, and keep the table and its DOM alive. This one removes them by their
// real names. It relies on PrimeVue's internal names: TorrentTable.spec fails if they change.
// Named 'DataTable', as PrimeVue's is, for PrimeVue reads the name: it sets
// data-pc-name="datatable", which the style a column resize writes targets (resizeTableCells in
// primevue/datatable), and it keys the pass-through options and hooks
// (@primevue/core/basecomponent). A lookup by name, such as findComponent(DataTable), finds it too.

interface ResizeListeners {
    documentColumnResizeListener: EventListener | null
    documentColumnResizeEndListener: EventListener | null
}

const PatchedDataTable = defineComponent({
    name: 'DataTable',
    // PrimeVue types it as a class; it is an options object.
    extends: DataTable as unknown as ComponentOptions,
    methods: {
        unbindColumnResizeEvents() {
            const table = this as unknown as ResizeListeners
            if (table.documentColumnResizeListener) {
                document.removeEventListener('mousemove', table.documentColumnResizeListener)
                table.documentColumnResizeListener = null
            }
            if (table.documentColumnResizeEndListener) {
                document.removeEventListener('mouseup', table.documentColumnResizeEndListener)
                table.documentColumnResizeEndListener = null
            }
        }
    }
})

// Only an internal method changes: the props, events and slots are PrimeVue's.
export default PatchedDataTable as unknown as typeof DataTable
