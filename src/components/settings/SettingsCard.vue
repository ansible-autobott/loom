<template>
    <div class="settings-card">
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
</style>
