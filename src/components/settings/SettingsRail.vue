<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router'
import RailSection from '@/components/shell/RailSection.vue'
import type { SettingsSection } from '@/lib/sessionForm'

// The rail while the settings are open: a way back and one row per section.
const route = useRoute()

const ENTRIES: { key: SettingsSection; label: string; icon: string }[] = [
    { key: 'speed', label: 'Speed', icon: 'pi pi-gauge' },
    { key: 'peers', label: 'Peers', icon: 'pi pi-users' },
    { key: 'network', label: 'Network', icon: 'pi pi-globe' },
    { key: 'torrents', label: 'Torrents', icon: 'pi pi-download' },
    { key: 'ui', label: 'User interface', icon: 'pi pi-palette' },
    { key: 'about', label: 'About', icon: 'pi pi-info-circle' }
]
</script>

<template>
    <nav aria-label="Settings">
        <RouterLink to="/" class="rail-row back">
            <i class="pi pi-arrow-left" aria-hidden="true" /><span>Back to torrents</span>
        </RouterLink>
        <RailSection title="Settings" storage-key="settings">
            <RouterLink
                v-for="e in ENTRIES"
                :key="e.key"
                :to="`/settings/${e.key}`"
                class="rail-row"
                :class="{ active: route.params.section === e.key }"
                :aria-current="route.params.section === e.key ? 'page' : undefined"
            >
                <i :class="e.icon" aria-hidden="true" /><span>{{ e.label }}</span>
            </RouterLink>
        </RailSection>
    </nav>
</template>

<style scoped lang="scss">
@use '@/assets/rail';

.rail-row {
    @include rail.row;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.4rem rail.$row-inset;
    color: var(--app-text-secondary);
    font-size: 0.88rem;
    text-decoration: none;

    i {
        width: 1rem;
        font-size: 0.85rem;
        text-align: center;
    }

    &:hover {
        @include rail.row-hover;
    }

    &:focus-visible {
        @include rail.row-focus;
    }

    &.active {
        @include rail.row-active;
    }
}

.back {
    color: var(--app-text-dim);
}
</style>
