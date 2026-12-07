<script setup lang="ts">
import { useSession } from '@/composables/useSession'
import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

const { data: session } = useSession()
const loomVersion = import.meta.env.VITE_APP_VERSION
</script>

<template>
    <section class="settings-section">
        <h2>About</h2>
        <SettingsCard>
            <SettingsRow name="Loom version"
                ><span>{{ loomVersion }}</span></SettingsRow
            >
            <SettingsRow name="Transmission version"
                ><span>{{ session?.version }}</span></SettingsRow
            >
            <SettingsRow name="RPC version">
                <span>{{ session?.rpc_version_semver }}</span>
            </SettingsRow>
            <SettingsRow name="Config folder"
                ><span>{{ session?.config_dir }}</span></SettingsRow
            >
        </SettingsCard>
    </section>
</template>

<style scoped lang="scss">
@use '@/assets/settings';
</style>
