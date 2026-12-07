<script setup lang="ts">
import { computed } from 'vue'
import Select from 'primevue/select'
import { COLUMNS, type ColumnId } from '@/lib/columns'
import { usePrefsStore } from '@/stores/prefs'

// The list's sort: a column and a direction, the same prefs the table's headers set. It sits in
// the phone's Filters sheet, the only sort where the table draws no headers, and in Settings as
// the "Default sort".
const prefsStore = usePrefsStore()

const OPTIONS = COLUMNS.map((c) => ({ label: c.label, value: c.id }))

const column = computed({
    get: () => prefsStore.prefs.sortColumn,
    set: (id: ColumnId) => prefsStore.set('sortColumn', id)
})

const ascending = computed(() => prefsStore.prefs.sortDirection === 'asc')

function toggleDirection() {
    prefsStore.set('sortDirection', ascending.value ? 'desc' : 'asc')
}
</script>

<template>
    <div class="sort-control">
        <Select
            v-model="column"
            :options="OPTIONS"
            option-label="label"
            option-value="value"
            size="small"
            class="sort-column"
            aria-label="Sort by"
        />
        <button
            type="button"
            class="sort-direction icon-only"
            :aria-label="ascending ? 'Sorted ascending' : 'Sorted descending'"
            :title="ascending ? 'Ascending' : 'Descending'"
            @click="toggleDirection"
        >
            <i
                :class="ascending ? 'pi pi-sort-amount-up-alt' : 'pi pi-sort-amount-down'"
                aria-hidden="true"
            />
        </button>
    </div>
</template>

<style scoped lang="scss">
@use '@/assets/bar-controls' as bar;
@use '@/assets/breakpoints' as bp;

.sort-control {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.35rem;
}

.sort-column {
    width: 11rem;
}

.sort-direction {
    @include bar.button;
}

@media (max-width: bp.$mobile-max) {
    .sort-column {
        width: 8rem;
    }
}
</style>
