<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useListViewStore } from '@/stores/listView'

// The top bar's search over torrent names. The field answers each key at once; the filter follows
// after a pause, so a long list is not filtered again on every keystroke.
const DEBOUNCE_MS = 150

// On a phone (`compact`) the field is an icon until it is tapped, and folds back on Escape or on
// leaving it empty.
const props = defineProps<{ compact?: boolean }>()

const listView = useListViewStore()
const text = ref(listView.filters.search)
const expanded = ref(!props.compact || text.value !== '')
const input = ref<HTMLInputElement | null>(null)

async function expand() {
    expanded.value = true
    await nextTick()
    input.value?.focus()
}

function onEscape() {
    clear()
    if (props.compact) expanded.value = false
}

function onBlur() {
    if (props.compact && text.value === '') expanded.value = false
}
let timer: ReturnType<typeof setTimeout> | undefined

function cancel() {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
}

function onInput(e: Event) {
    const value = (e.target as HTMLInputElement).value
    text.value = value
    cancel()
    timer = setTimeout(() => {
        timer = undefined
        listView.setFilter('search', value)
    }, DEBOUNCE_MS)
}

function clear() {
    cancel()
    text.value = ''
    listView.setFilter('search', '')
}

watch(
    () => props.compact,
    (compact) => {
        expanded.value = !compact || text.value !== ''
    }
)

// A search cleared or set from elsewhere wins over a keystroke still waiting.
watch(
    () => listView.filters.search,
    (search) => {
        if (search === text.value) return
        cancel()
        text.value = search
    }
)

onBeforeUnmount(cancel)
</script>

<template>
    <button
        v-if="!expanded"
        type="button"
        class="search-toggle icon-only"
        aria-label="Search torrents"
        @click="expand"
    >
        <i class="pi pi-search" aria-hidden="true" />
    </button>
    <div v-else class="torrent-search">
        <i class="pi pi-search search-icon" aria-hidden="true" />
        <input
            ref="input"
            :value="text"
            type="search"
            class="search-input"
            placeholder="Search torrents"
            aria-label="Search torrents"
            @input="onInput"
            @keydown.esc="onEscape"
            @blur="onBlur"
        />
        <button
            v-if="text"
            type="button"
            class="search-clear"
            aria-label="Clear search"
            @click="clear"
        >
            <i class="pi pi-times" aria-hidden="true" />
        </button>
    </div>
</template>

<style scoped lang="scss">
@use '@/assets/bar-controls' as bar;

.search-toggle {
    @include bar.button;
}

.torrent-search {
    position: relative;
    width: 100%;
    min-width: 0;
}

.search-icon {
    position: absolute;
    top: 50%;
    left: 0.75rem;
    transform: translateY(-50%);
    font-size: 0.85rem;
    color: var(--app-text-secondary);
    pointer-events: none;
}

.search-input {
    width: 100%;
    height: 2rem;
    padding: 0 2.25rem;
    // A control's edge, not a divider: 3:1 or more on the frame.
    border: 1px solid var(--app-border-strong);
    border-radius: var(--app-radius);
    background: var(--app-surface);
    color: var(--app-text-primary);
    font-family: var(--font-family);
    font-size: 0.85rem;
    outline: none;
    transition:
        border-color 0.15s,
        box-shadow 0.15s;

    &::placeholder {
        color: var(--app-text-secondary);
    }

    // The field draws its own clear button.
    &::-webkit-search-cancel-button {
        display: none;
    }

    &:focus {
        border-color: var(--app-primary);
        box-shadow: 0 0 0 3px var(--app-focus-ring);
    }
}

.search-clear {
    position: absolute;
    top: 50%;
    right: 0.5rem;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    transform: translateY(-50%);
    border: none;
    border-radius: var(--app-radius);
    background: transparent;
    color: var(--app-text-secondary);
    font-size: 0.75rem;
    cursor: pointer;

    &:hover {
        color: var(--app-primary);
    }

    &:focus-visible {
        outline: none;
        box-shadow: 0 0 0 3px var(--app-focus-ring);
    }
}
</style>
