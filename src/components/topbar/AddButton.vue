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

.add-button {
    @include bar.button;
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
