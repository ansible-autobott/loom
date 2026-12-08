<script setup lang="ts">
import { computed } from 'vue'
import { COLUMNS } from '@/lib/columns'
import { COLUMN_WIDTH_MAX, COLUMN_WIDTH_MIN, type ColumnPref } from '@/lib/config'
import { usePrefsStore } from '@/stores/prefs'

// The table's columns in display order. Every change writes the whole array, so the prefs store
// validates and saves it as one value. The arrows move a column on touch and with a keyboard.
const WIDTH_MIN = COLUMN_WIDTH_MIN
const WIDTH_MAX = COLUMN_WIDTH_MAX

const prefsStore = usePrefsStore()
const columns = computed(() => prefsStore.prefs.columns)
const labelOf = (id: string) => COLUMNS.find((c) => c.id === id)?.label ?? id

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

function setWidth(index: number, e: Event) {
    if (!(e.target instanceof HTMLInputElement)) return
    const px = Math.round(Number(e.target.value))
    if (e.target.value.trim() === '' || !Number.isFinite(px)) {
        e.target.value = String(columns.value[index].width)
        return
    }
    const width = Math.min(WIDTH_MAX, Math.max(WIDTH_MIN, px))
    e.target.value = String(width)
    patch(index, { width })
}
</script>

<template>
    <div class="table-card">
        <table class="columns-table" aria-label="Columns">
            <thead>
                <tr>
                    <th class="show-col">Show</th>
                    <th>Column</th>
                    <th class="width-col">Width</th>
                    <th class="order-col"><span class="sr-only">Order</span></th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="(c, i) in columns" :key="c.id" class="columns-row">
                    <td>
                        <input
                            :id="`col-enabled-${c.id}`"
                            type="checkbox"
                            :checked="c.id === 'name' || c.enabled"
                            :disabled="c.id === 'name'"
                            @change="
                                patch(i, { enabled: ($event.target as HTMLInputElement).checked })
                            "
                        />
                    </td>
                    <td class="name-cell">
                        <label :for="`col-enabled-${c.id}`">{{ labelOf(c.id) }}</label>
                    </td>
                    <td class="width-cell">
                        <input
                            :id="`col-width-${c.id}`"
                            type="number"
                            class="columns-width"
                            :min="WIDTH_MIN"
                            :max="WIDTH_MAX"
                            step="1"
                            :value="c.width"
                            :aria-label="`${labelOf(c.id)} width in pixels`"
                            @change="setWidth(i, $event)"
                        />
                        <span class="columns-unit">px</span>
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
    .width-col {
        width: 8rem;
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

.width-cell {
    white-space: nowrap;
}

.columns-width {
    width: 5rem;
}

.columns-unit {
    margin-left: 0.4rem;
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
