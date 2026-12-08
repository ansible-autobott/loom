<script setup lang="ts">
import Button from 'primevue/button'

// The Save and Reset of a section: Save needs a change and no invalid field. Reset waits for a
// running Save to end, as dropping the draft then has no clear meaning (LOOM-84).
defineProps<{ dirty: boolean; valid: boolean; saving?: boolean }>()
defineEmits<{ save: []; reset: [] }>()
</script>

<template>
    <div class="settings-actions">
        <Button
            label="Save"
            :disabled="!dirty || !valid"
            :loading="saving"
            @click="$emit('save')"
        />
        <Button
            label="Reset"
            severity="secondary"
            text
            :disabled="!dirty || saving"
            @click="$emit('reset')"
        />
    </div>
</template>

<style scoped>
/* A bar at the foot of the page that stays in reach while a long page scrolls: it sticks to the
   bottom of the settings view (the one scroller), over the page's own background, its buttons at
   the cards' inset. The z-index keeps it above the inputs PrimeVue stacks over its checkboxes and
   switches, so it alone takes the clicks where it covers them. */
.settings-actions {
    position: sticky;
    bottom: 0;
    z-index: 1;
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
    margin-top: 1rem;
    padding: 0.75rem 1rem;
    border-top: 1px solid var(--app-border);
    background: var(--app-background);
}
</style>
