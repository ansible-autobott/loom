<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import Checkbox from 'primevue/checkbox'
import ToggleSwitch from 'primevue/toggleswitch'
import { useDraggable, type DraggableEvent } from 'vue-draggable-plus'
import { moveItem } from '@/lib/arrays'
import { COLUMNS } from '@/lib/columns'
import type { ColumnPref } from '@/lib/config'
import { usePrefsStore } from '@/stores/prefs'

// The table's columns in display order. Every change writes the whole array, so the prefs store
// validates and saves it as one value. A row moves by its handle: dragged with a pointer or a
// finger, or one place per up or down arrow key. Widths are not set here: the table sets them when
// a column edge is dragged.
const prefsStore = usePrefsStore()
const columns = computed(() => prefsStore.prefs.columns)
const labelOf = (id: string) => COLUMNS.find((c) => c.id === id)?.label ?? id

// Off after a Name drag in the table, which then stretches its last column instead.
const nameFills = computed({
    get: () => prefsStore.prefs.nameFills,
    set: (v: boolean) => prefsStore.set('nameFills', v)
})

// What the polite live region last said: where a moved column landed.
const announcement = ref('')

// The handles by column id, to give focus back to a moved one.
const handles = new Map<string, HTMLButtonElement>()
function setHandle(id: string, el: unknown) {
    if (el instanceof HTMLButtonElement) handles.set(id, el)
    else handles.delete(id)
}

function write(next: ColumnPref[]) {
    prefsStore.set('columns', next)
}

function patch(index: number, change: Partial<ColumnPref>) {
    write(columns.value.map((c, i) => (i === index ? { ...c, ...change } : c)))
}

// Moves the column at from to index to, and says where it landed. A move in place or out of the
// list writes and says nothing. Returns the id of the moved column, or undefined.
function move(from: number, to: number): string | undefined {
    const n = columns.value.length
    if (from === to || from < 0 || from >= n || to < 0 || to >= n) return undefined
    const id = columns.value[from].id
    write(moveItem(columns.value, from, to))
    announcement.value = `${labelOf(id)} moved to position ${to + 1} of ${n}.`
    return id
}

const STEP: Partial<Record<string, -1 | 1>> = { ArrowUp: -1, ArrowDown: 1 }

async function onHandleKey(event: KeyboardEvent, index: number) {
    const by = STEP[event.key]
    if (by === undefined) return
    event.preventDefault()
    const id = move(index, index + by)
    if (id === undefined) return
    // Vue moves the row's node, which drops the focus.
    await nextTick()
    handles.get(id)?.focus()
}

// SortableJS drags a row by its handle only, so a swipe elsewhere on the row still scrolls the
// page. On a drop it has already moved the row's node; without a list to update, vue-draggable-plus
// leaves that node where it was dropped. It goes back where Vue put it, before the node that
// followed it when picked (a row, or the end marker of Vue's list), so Vue, which owns the rows,
// draws the new order from the saved prefs. A drop in place fires no update.
const tbody = ref<HTMLElement>()
let followerOfDragged: Node | null = null
useDraggable(tbody, {
    handle: '.grip',
    ghostClass: 'dragging',
    onChoose: (event: DraggableEvent) => {
        followerOfDragged = event.item.nextSibling
    },
    onUpdate: (event: DraggableEvent) => {
        event.from.insertBefore(event.item, followerOfDragged)
        move(event.oldIndex ?? -1, event.newIndex ?? -1)
    }
})
</script>

<template>
    <div class="table-card">
        <table class="columns-table" aria-label="Columns">
            <thead>
                <tr>
                    <th class="grip-col"><span class="sr-only">Order</span></th>
                    <th class="show-col">Show</th>
                    <th>Column</th>
                </tr>
            </thead>
            <tbody ref="tbody">
                <tr v-for="(c, i) in columns" :key="c.id" class="columns-row">
                    <td class="grip-cell">
                        <button
                            :ref="(el) => setHandle(c.id, el)"
                            type="button"
                            class="grip"
                            :data-test="`col-grip-${c.id}`"
                            :aria-label="`Move ${labelOf(c.id)}, position ${i + 1} of ${columns.length}`"
                            aria-describedby="col-order-help"
                            @keydown="onHandleKey($event, i)"
                        >
                            <i class="pi pi-bars" aria-hidden="true" />
                        </button>
                    </td>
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
                </tr>
            </tbody>
        </table>
        <p id="col-order-help" class="sr-only">
            Drag a row by its handle, or focus the handle and press the up or down arrow key.
        </p>
        <p class="sr-only" aria-live="polite" data-test="col-order-live">{{ announcement }}</p>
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
}

.columns-row {
    @include table.row;
}

.grip-cell {
    @include table.grip-cell;
}

/* The handle takes a touch drag as a drag, not as a scroll of the page. */
.grip {
    @include table.row-act;
    cursor: grab;
    touch-action: none;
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

.sr-only {
    @include table.sr-only;
}
</style>
