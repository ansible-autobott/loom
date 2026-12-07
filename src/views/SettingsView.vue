<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AboutSettings from '@/components/settings/AboutSettings.vue'
import NetworkSettings from '@/components/settings/NetworkSettings.vue'
import PeersSettings from '@/components/settings/PeersSettings.vue'
import SettingsRail from '@/components/settings/SettingsRail.vue'
import SpeedSettings from '@/components/settings/SpeedSettings.vue'
import TorrentsSettings from '@/components/settings/TorrentsSettings.vue'
import { isSettingsSection, type SettingsSection } from '@/lib/sessionForm'

// The settings page: the section is the route's. Each section keeps its own draft, so leaving a
// section discards what was not saved.
const route = useRoute()
const router = useRouter()

const section = computed<SettingsSection | null>(() =>
    isSettingsSection(route.params.section) ? route.params.section : null
)

watchEffect(() => {
    if (!section.value) void router.replace('/settings/speed')
})
</script>

<template>
    <Teleport to="#rail" defer>
        <SettingsRail />
    </Teleport>
    <div class="settings-view">
        <SpeedSettings v-if="section === 'speed'" />
        <PeersSettings v-else-if="section === 'peers'" />
        <NetworkSettings v-else-if="section === 'network'" />
        <TorrentsSettings v-else-if="section === 'torrents'" />
        <!-- The User interface section comes with the next task. -->
        <section v-else-if="section === 'ui'" class="settings-placeholder">
            <h2>User interface</h2>
        </section>
        <AboutSettings v-else-if="section === 'about'" />
    </div>
</template>

<style scoped>
.settings-view {
    height: 100%;
    overflow-y: auto;
}

.settings-placeholder {
    padding: 1rem 1.25rem;
}
</style>
