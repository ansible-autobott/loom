<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import Checkbox from 'primevue/checkbox'
import Menu from 'primevue/menu'
import type { MenuItem } from 'primevue/menuitem'
import ToggleSwitch from 'primevue/toggleswitch'
import { useDraggable, type DraggableEvent } from 'vue-draggable-plus'
import { moveItem } from '@/lib/arrays'
import { COLUMNS } from '@/lib/columns'
import type { ColumnPref } from '@/lib/config'
import { usePrefsStore } from '@/stores/prefs'

// The table's columns in display order. Every change writes the whole array, so the prefs store
// validates and saves it as one value. A row moves by its handle: dragged with a pointer or a
// finger, one place per up or down arrow key, or one place from the handle's menu (Move up, Move
// down). Widths are not set here: the table sets them when a column edge is dragged.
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

// Moves a column one place from its handle, by a key or the menu, and gives that handle the focus
// back: Vue moves the row's node, which drops the focus.
async function step(index: number, by: -1 | 1) {
    const id = move(index, index + by)
    if (id === undefined) return
    await nextTick()
    handles.get(id)?.focus()
}

const STEP: Partial<Record<string, -1 | 1>> = { ArrowUp: -1, ArrowDown: 1 }

function onHandleKey(event: KeyboardEvent, index: number) {
    const by = STEP[event.key]
    if (by === undefined) return
    event.preventDefault()
    void step(index, by)
}

// One popup menu serves every handle: a click on a handle (the button turns Enter and Space into
// one) opens it for that column, with the moves of the arrow keys. menuFor is the column it acts
// on; expandedFor the one whose handle shows it open, from the menu's show until its hide.
const menu = ref<InstanceType<typeof Menu> | null>(null)
const menuFor = ref<string>()
const expandedFor = ref<string>()
const menuItems = computed<MenuItem[]>(() => {
    const index = columns.value.findIndex((c) => c.id === menuFor.value)
    return [
        {
            label: 'Move up',
            disabled: index <= 0,
            command: () => void step(index, -1)
        },
        {
            label: 'Move down',
            disabled: index < 0 || index >= columns.value.length - 1,
            command: () => void step(index, 1)
        }
    ]
})

// A drag can end in a click on its handle: where SortableJS emulates the drag with pointer events
// (no native drag and drop, as on iOS), a release on the handle clicks it, and SortableJS's own
// guard against that click is gone after the first dragover. That click is the drop's, not a
// request for the menu: clicks are ignored from the drag's start until the drop's events are done.
let dragging = false

async function onHandleClick(event: MouseEvent, id: string) {
    if (dragging) return
    const target = event.currentTarget
    if (expandedFor.value !== undefined) {
        // A second click on the open handle closes the menu. A click on another handle has
        // already closed it (an outside click), but it must be gone before it opens again, or it
        // would stay where it was drawn.
        menu.value?.hide()
        if (expandedFor.value === id) return
        await nextTick()
    }
    menuFor.value = id
    menu.value?.show(event, target)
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
    // A native drag makes no click, so PrimeVue never closes an open menu itself: the drag does,
    // and the menu's hide clears expandedFor.
    onStart: () => {
        dragging = true
        menu.value?.hide()
    },
    // The click that ends a drag comes in the same task as the drop, before this timer.
    onEnd: () => {
        setTimeout(() => {
            dragging = false
        })
    },
    onUpdate: (event: DraggableEvent) => {
        event.from.insertBefore(event.item, followerOfDragged)
        move(event.oldIndex ?? -1, event.newIndex ?? -1)
    }
})
</script>

<template>
    <div>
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
                                aria-haspopup="menu"
                                :aria-expanded="expandedFor === c.id"
                                @keydown="onHandleKey($event, i)"
                                @click="onHandleClick($event, c.id)"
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
        </div>
        <p id="col-order-help" class="columns-help">
            Drag a row by its handle, or click the handle for Move up and Move down. With the handle
            focused, the up and down arrow keys move the row too.
        </p>
        <p class="sr-only" aria-live="polite" data-test="col-order-live">{{ announcement }}</p>
        <Menu
            ref="menu"
            :model="menuItems"
            popup
            :aria-label="menuFor && `Move ${labelOf(menuFor)}`"
            @show="expandedFor = menuFor"
            @hide="expandedFor = undefined"
        />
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

/* Under the card, in the same secondary text, for every user: a title would show to a pointer
   only. */
.columns-help {
    margin: 0.5rem 0 0;
    font-size: 0.8rem;
    color: var(--app-text-secondary);
}

.sr-only {
    @include table.sr-only;
}
</style>
