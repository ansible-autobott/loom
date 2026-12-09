<script setup lang="ts">
// Opens the Add dialog; the view owns which dialog is open.
defineEmits<{ add: [] }>()
</script>

<template>
    <button type="button" class="add-button" aria-label="Add torrents" @click="$emit('add')">
        <i class="pi pi-plus" aria-hidden="true" />
        <span class="add-label">Add</span>
    </button>
</template>

<style scoped lang="scss">
@use '@/assets/bar-controls' as bar;
@use '@/assets/breakpoints' as bp;

// The app's one coral call to action (LOOM-112): the bar's button, filled in the accent with its
// ink, and lit to the accent's hover under the pointer, where the others take the primary. The
// hover rule repeats the mixin's selector, so it wins the tie by coming after it. The focus ring
// stays the mixin's primary, as every control's.
.add-button {
    @include bar.button;
    border-color: var(--app-accent);
    background: var(--app-accent);
    color: var(--app-on-accent);
    transition:
        background 0.15s,
        border-color 0.15s,
        color 0.15s;

    &:hover:not(:disabled) {
        border-color: var(--app-accent-hover);
        background: var(--app-accent-hover);
        color: var(--app-on-accent);
    }
}

// A phone's bar has room for the icon alone.
@media (max-width: bp.$mobile-max) {
    .add-button {
        width: 2rem;
        padding: 0;
    }

    .add-label {
        display: none;
    }
}
</style>
