<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useNavAwaitingSave } from '@/composables/useNavAwaitingSave'

// The way back from Settings to the torrents, in the top bar (LOOM-141): SettingsLink's way there,
// reversed. It goes to "/" rather than back in the history, which could leave the app when Settings
// was opened from its address. Leaving waits for a running Save and passes the open section's
// discard guard (useSessionForm); while it waits, the arrow is a spinner (LOOM-81).
const { busy, icon } = useNavAwaitingSave()
</script>

<template>
    <RouterLink
        to="/"
        class="torrents-link icon-only"
        aria-label="Back to torrents"
        title="Back to torrents"
        :aria-busy="busy('/')"
        data-test="nav-back"
    >
        <i :class="icon('/', 'pi pi-arrow-left')" aria-hidden="true" />
    </RouterLink>
</template>

<style scoped lang="scss">
@use '@/assets/bar-controls' as bar;

.torrents-link {
    @include bar.button;
}
</style>
