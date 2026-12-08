<script setup lang="ts">
import { computed } from 'vue'
import Checkbox from 'primevue/checkbox'
import ToggleSwitch from 'primevue/toggleswitch'
import { COLUMNS } from '@/lib/columns'
import type { ColumnPref } from '@/lib/config'
import { usePrefsStore } from '@/stores/prefs'

// The table's columns in display order. Every change writes the whole array, so the prefs store
// validates and saves it as one value. The arrows move a column on touch and with a keyboard.
// Widths are not set here: the table sets them when a column edge is dragged.
const prefsStore = usePrefsStore()
const columns = computed(() => prefsStore.prefs.columns)
const labelOf = (id: string) => COLUMNS.find((c) => c.id === id)?.label ?? id

// Off after a Name drag in the table, which then stretches its last column instead.
const nameFills = computed({
    get: () => prefsStore.prefs.nameFills,
    set: (v: boolean) => prefsStore.set('nameFills', v)
})

function write(next: ColumnPref[]) {
    prefsStore.set('columns', next)
}

function patch(index: number, change: Partial<ColumnPref>) {
    write(columns.value.map((c, i) => (i === index ? { ...c, ...change } : c)))
}

function move(index: number, by: -1 | 1) {
    const to = index + by
    if (to < 0 || to >= columns.value.length) return
    const next = [...columns.value]
    ;[next[index], next[to]] = [next[to], next[index]]
    write(next)
}
</script>

<template>
    <div class="table-card">
        <table class="columns-table" aria-label="Columns">
            <thead>
                <tr>
                    <th class="show-col">Show</th>
                    <th>Column</th>
                    <th class="order-col"><span class="sr-only">Order</span></th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="(c, i) in columns" :key="c.id" class="columns-row">
                    <td>
                        <Checkbox
                            :model-value="c.id === 'name' || c.enabled"
                            binary
                            :input-id="`col-enabled-${c.id}`"
                            :disabled="c.id === 'name'"
                            @update:model-value="patch(i, { enabled: $event })"
                        />
                    </td>
                    <td class="name-cell">
                        <label :for="`col-enabled-${c.id}`">{{ labelOf(c.id) }}</label>
                        <span v-if="c.id === 'name'" class="columns-fill">
                            <ToggleSwitch v-model="nameFills" input-id="col-name-fills" />
                            <label for="col-name-fills">Name fills spare space</label>
                        </span>
                    </td>
                    <td class="order-cell">
                        <button
                            type="button"
                            class="row-act"
                            :data-test="`col-up-${c.id}`"
                            :disabled="i === 0"
                            :aria-label="`Move ${labelOf(c.id)} up`"
                            @click="move(i, -1)"
                        >
                            <i class="pi pi-arrow-up" aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            class="row-act"
                            :data-test="`col-down-${c.id}`"
                            :disabled="i === columns.length - 1"
                            :aria-label="`Move ${labelOf(c.id)} down`"
                            @click="move(i, 1)"
                        >
                            <i class="pi pi-arrow-down" aria-hidden="true" />
                        </button>
                    </td>
                </tr>
            </tbody>
        </table>
    </div>
</template>

<style scoped lang="scss">
@use '@/assets/settings-table' as table;

/* One table on a white card, drawn as every settings table is (assets/_settings-table). */
.table-card {
    @include table.card;
}

.columns-table {
    @include table.table;

    .show-col {
        width: 4rem;
    }
    .order-col {
        width: 4.5rem;
    }
}

.columns-row {
    @include table.row;
}

.name-cell {
    color: var(--app-text-primary);
    overflow-wrap: anywhere;
}

/* Under the label, in the secondary text of a settings row's description. */
.columns-fill {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-top: 0.3rem;
    font-size: 0.8rem;
    color: var(--app-text-secondary);
}

.order-cell {
    text-align: right;
    white-space: nowrap;
}

.row-act {
    @include table.row-act;

    &:disabled {
        opacity: 0.4;
        cursor: default;
        pointer-events: none;
    }
}

.sr-only {
    @include table.sr-only;
}
</style>
