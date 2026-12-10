<script setup lang="ts">
import { computed } from 'vue'
import Tooltip from 'primevue/tooltip'
import { HEADER_ICONS, type ColumnDef, type ColumnId } from '@/lib/columns'
import { usePrefsStore } from '@/stores/prefs'

// The torrent grid's header row: one column header per enabled column, each a tab stop that sorts
// its column on a click, Enter or Space. The sort lives in the prefs.
defineProps<{
    // The enabled columns in display order (only id, label and align are read).
    columns: readonly Pick<ColumnDef, 'id' | 'label' | 'align'>[]
}>()

const vTooltip = Tooltip

const prefsStore = usePrefsStore()
const prefs = computed(() => prefsStore.prefs)

const isSorted = (id: ColumnId) => id === prefs.value.sortColumn

// Said aloud on every header: the sorted one's direction, `none` on the rest.
function ariaSort(id: ColumnId) {
    if (!isSorted(id)) return 'none'
    return prefs.value.sortDirection === 'asc' ? 'ascending' : 'descending'
}

const sortIcon = computed(() =>
    prefs.value.sortDirection === 'asc' ? 'pi-sort-amount-up-alt' : 'pi-sort-amount-down'
)

// The sorted column flips its direction; another column starts ascending.
function sort(id: ColumnId) {
    if (isSorted(id)) {
        prefsStore.set('sortDirection', prefs.value.sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
        prefsStore.set('sortColumn', id)
        prefsStore.set('sortDirection', 'asc')
    }
}
</script>

<template>
    <!-- The grid's table is presentational, so the row and its cells name their roles. -->
    <thead class="tt-head" :class="{ 'wrap-header': prefs.wrapHeader }">
        <tr role="row" aria-rowindex="1">
            <th
                v-for="col in columns"
                :key="col.id"
                role="columnheader"
                tabindex="0"
                :data-column="col.id"
                :aria-sort="ariaSort(col.id)"
                :class="{
                    'is-sorted': isSorted(col.id),
                    'is-icon': !!HEADER_ICONS[col.id],
                    'align-right': col.align === 'right'
                }"
                @click="sort(col.id)"
                @keydown.enter.prevent="sort(col.id)"
                @keydown.space.prevent="sort(col.id)"
            >
                <span class="tt-header-content">
                    <!-- An icon column (LOOM-114) shows its icon, with its label in a tooltip. The
                         title stays, hidden but for screen readers (assets/_torrent-table.scss),
                         so the header keeps its name. -->
                    <i
                        v-if="HEADER_ICONS[col.id]"
                        v-tooltip.top="col.label"
                        class="pi tt-header-icon"
                        :class="HEADER_ICONS[col.id]"
                        aria-hidden="true"
                    />
                    <span class="tt-title">{{ col.label }}</span>
                    <!-- Only the sorted column draws an icon, its direction; aria-sort says it
                         aloud. -->
                    <i
                        v-if="isSorted(col.id)"
                        class="pi tt-sort-icon"
                        :class="sortIcon"
                        aria-hidden="true"
                    />
                </span>
            </th>
        </tr>
    </thead>
</template>
