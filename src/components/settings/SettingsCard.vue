<script setup lang="ts">
// The card a section's settings sit in, one SettingsRow each, a rule between rows. `danger`
// gives it the danger colour, for a section that throws something away (the Reset section).
defineProps<{ danger?: boolean }>()
</script>

<template>
    <div class="settings-card" :class="{ danger }">
        <slot />
    </div>
</template>

<style scoped>
.settings-card {
    padding: 0 1rem;
    border: 1px solid var(--app-border);
    border-radius: var(--app-radius-lg);
    background: var(--app-surface);
}
.settings-card.danger {
    border-color: color-mix(in srgb, var(--app-danger) 45%, var(--app-border));
}
</style>
