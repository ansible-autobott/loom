<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
    <RouterLink
        to="/settings"
        class="settings-link icon-only"
        aria-label="Settings"
        title="Settings"
    >
        <i class="pi pi-cog" aria-hidden="true" />
    </RouterLink>
</template>

<style scoped lang="scss">
@use '@/assets/bar-controls' as bar;

.settings-link {
    @include bar.button;
}
</style>
