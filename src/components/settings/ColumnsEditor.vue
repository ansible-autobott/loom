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
    <ul class="columns-editor">
        <li v-for="(c, i) in columns" :key="c.id" class="columns-row">
            <input
                :id="`col-enabled-${c.id}`"
                type="checkbox"
                :checked="c.id === 'name' || c.enabled"
                :disabled="c.id === 'name'"
                @change="patch(i, { enabled: ($event.target as HTMLInputElement).checked })"
            />
            <label :for="`col-enabled-${c.id}`" class="columns-label">{{ labelOf(c.id) }}</label>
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
            <button
                type="button"
                class="icon-only"
                :data-test="`col-up-${c.id}`"
                :disabled="i === 0"
                :aria-label="`Move ${labelOf(c.id)} up`"
                @click="move(i, -1)"
            >
                <i class="pi pi-arrow-up" aria-hidden="true" />
            </button>
            <button
                type="button"
                class="icon-only"
                :data-test="`col-down-${c.id}`"
                :disabled="i === columns.length - 1"
                :aria-label="`Move ${labelOf(c.id)} down`"
                @click="move(i, 1)"
            >
                <i class="pi pi-arrow-down" aria-hidden="true" />
            </button>
        </li>
    </ul>
</template>

<style scoped lang="scss">
.columns-editor {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
}

.columns-row {
    display: flex;
    align-items: center;
    gap: 0.6rem;
}

.columns-label {
    flex: 1 1 auto;
    font-size: 0.88rem;
}

.columns-width {
    width: 5rem;
}

.columns-unit {
    font-size: 0.8rem;
    color: var(--app-text-secondary);
}
</style>
