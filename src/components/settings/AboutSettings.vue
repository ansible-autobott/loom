<script setup lang="ts">
import { useSession } from '@/composables/useSession'

// What runs, as codex's About shows it: a plain heading over a rule, then a name and a value
// per row, with no page header and no card.
const { data: session } = useSession()
const loomVersion = import.meta.env.VITE_APP_VERSION
</script>

<template>
    <div class="settings-pane">
        <h2 class="set-section-title">About</h2>
        <div class="set-row">
            <span class="set-row-title">Loom version</span>
            <span class="set-val">{{ loomVersion }}</span>
        </div>
        <div class="set-row">
            <span class="set-row-title">Transmission version</span>
            <span class="set-val">{{ session?.version }}</span>
        </div>
        <div class="set-row">
            <span class="set-row-title">RPC version</span>
            <span class="set-val">{{ session?.rpc_version_semver }}</span>
        </div>
        <div class="set-row">
            <span class="set-row-title">Config folder</span>
            <span class="set-val">{{ session?.config_dir }}</span>
        </div>
    </div>
</template>

<style scoped lang="scss">
@use '@/assets/settings';

/* Codex's About (views/SettingsView.vue). */
.set-section-title {
    margin: 0 0 1rem;
    padding-bottom: 0.6rem;
    border-bottom: 1px solid var(--app-border);
    font-size: 1.15rem;
}

.set-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.7rem 0;
    font-size: 0.9rem;
}

.set-row + .set-row {
    border-top: 1px solid var(--app-border);
}

.set-row-title {
    font-weight: 600;
    color: var(--app-text-primary);
}

/* Loom's config folder is a path: it may break anywhere rather than push past a phone's edge. */
.set-val {
    color: var(--app-text-secondary);
    overflow-wrap: anywhere;
}
</style>
