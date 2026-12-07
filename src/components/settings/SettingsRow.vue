<script setup lang="ts">
// One setting in a SettingsCard: its name and a line that says what it does at the left, its
// control at the right. `error` is the inline message of an invalid value.
defineProps<{ name: string; desc?: string; labelFor?: string; error?: string | null }>()
</script>

<template>
    <div class="settings-row">
        <div class="settings-row-text">
            <span class="settings-row-name">
                <label v-if="labelFor" :for="labelFor">{{ name }}</label>
                <template v-else>{{ name }}</template>
            </span>
            <span v-if="desc" class="settings-row-desc">{{ desc }}</span>
        </div>
        <div class="settings-row-control">
            <slot />
            <small v-if="error" class="settings-row-error" role="alert">{{ error }}</small>
        </div>
    </div>
</template>

<style scoped lang="scss">
.settings-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem 1.5rem;
    padding: 0.85rem 0;
}

.settings-row + .settings-row {
    border-top: 1px solid var(--app-border);
}

.settings-row-text {
    display: flex;
    flex: 1 1 14rem;
    flex-direction: column;
    gap: 0.2rem;
    min-width: 0;
}

.settings-row-name {
    font-size: 0.9rem;
    font-weight: 500;
    color: var(--app-text-primary);
}

.settings-row-desc {
    font-size: 0.8rem;
    color: var(--app-text-secondary);
}

.settings-row-control {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
}

.settings-row-error {
    flex-basis: 100%;
    color: var(--app-danger);
}
</style>
