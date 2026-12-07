<script setup lang="ts">
import { ref, useId } from 'vue'

// A section of the rail: a header whose title is the button that collapses it, with a chevron in
// front, and the body under it. Whether it is collapsed is kept per device under `storageKey`.
const props = defineProps<{
    title: string
    storageKey: string
}>()

// Read once: a section does not change its key.
const key = `loom-section-${props.storageKey}`

function read(): boolean {
    try {
        return localStorage.getItem(key) === 'collapsed'
    } catch {
        return false
    }
}

const open = ref(!read())
const bodyId = useId()

function toggle() {
    open.value = !open.value
    try {
        if (open.value) localStorage.removeItem(key)
        else localStorage.setItem(key, 'collapsed')
    } catch {
        // storage unavailable (private mode): keep the in-memory value
    }
}
</script>

<template>
    <section class="rail-section">
        <div class="rail-section-head">
            <button
                type="button"
                class="rail-section-toggle"
                :aria-expanded="open"
                :aria-controls="bodyId"
                @click="toggle"
            >
                <i
                    :class="open ? 'pi pi-chevron-down' : 'pi pi-chevron-right'"
                    class="rail-section-chevron"
                    aria-hidden="true"
                ></i>
                <span class="rail-section-title">{{ title }}</span>
            </button>
        </div>
        <div v-if="open" :id="bodyId" class="rail-section-body">
            <slot />
        </div>
    </section>
</template>

<style scoped lang="scss">
.rail-section {
    display: flex;
    flex-direction: column;
}

.rail-section + .rail-section {
    border-top: 1px solid var(--app-chrome-seam);
}

/* Its hover fills the header edge to edge, as a row's does. */
.rail-section-head {
    display: flex;
    align-items: center;
    min-height: 1.6rem;
    padding: 0.5rem 0.5rem 0.15rem;
    transition: background 0.15s ease;

    &:hover {
        background: var(--app-hover-strong);
    }
}

.rail-section-toggle {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    min-width: 0;
    min-height: 1.6rem;
    padding: 0 0.3rem 0 0.15rem;
    border: none;
    border-radius: var(--app-radius);
    background: transparent;
    font-family: var(--font-family);
    text-align: left;
    cursor: pointer;

    &:focus-visible {
        outline: none;
        box-shadow: 0 0 0 3px var(--app-focus-ring);
    }
}

/* A fixed width, so the title does not shift as the chevron swaps. */
.rail-section-chevron {
    flex-shrink: 0;
    width: 1rem;
    font-size: 0.6rem;
    text-align: center;
    color: var(--app-text-dim);
}

.rail-section-title {
    min-width: 0;
    overflow-wrap: anywhere;
    font-size: 0.68rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--app-text-dim);
    padding: 0.35rem 0.25rem 0.3rem;
}

.rail-section-body {
    display: flex;
    flex-direction: column;
}
</style>
