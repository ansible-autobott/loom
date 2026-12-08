<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import Button from 'primevue/button'
import Select from 'primevue/select'
import ToggleSwitch from 'primevue/toggleswitch'
import LabelsInput from '@/components/dialogs/LabelsInput.vue'
import SortControl from '@/components/torrents/SortControl.vue'
import type { UiPrefs } from '@/lib/config'
import { SETTINGS_ICONS } from '@/lib/sessionForm'
import { usePrefsStore } from '@/stores/prefs'
import { useUiStore } from '@/stores/ui'
import ColumnsEditor from './ColumnsEditor.vue'
import ModePicker from './ModePicker.vue'
import SettingsCard from './SettingsCard.vue'
import SettingsPageHeader from './SettingsPageHeader.vue'
import SettingsRow from './SettingsRow.vue'
import SettingsSection from './SettingsSection.vue'
import ThemePicker from './ThemePicker.vue'

// Local browser preferences: each change applies at once, so this section has no Save.
const prefsStore = usePrefsStore()
const ui = useUiStore()

const TOGGLES: { key: keyof UiPrefs & string; name: string; desc: string }[] = [
    { key: 'notation24h', name: '24-hour time', desc: 'Show times on a 24-hour clock.' },
    {
        key: 'switchSpeedColors',
        name: 'Swap speed colors',
        desc: 'Draw download in the upload color and the other way round.'
    },
    { key: 'wrapHeader', name: 'Wrap column headers', desc: 'Let long headers use two lines.' },
    { key: 'showDiskUsage', name: 'Show disk usage', desc: 'Show free disk space in the rail.' }
]

const POLL_OPTIONS = [
    { label: '1 s', value: 1000 },
    { label: '2 s', value: 2000 },
    { label: '5 s', value: 5000 },
    { label: '10 s', value: 10000 }
]

const flag = (key: keyof UiPrefs) =>
    computed({
        get: () => prefsStore.prefs[key] as boolean,
        set: (v: boolean) => prefsStore.set(key as 'notation24h', v)
    })
const toggles = Object.fromEntries(TOGGLES.map((t) => [t.key, flag(t.key)]))
const peerLookup = flag('peerCountryLookup')

const pollInterval = computed({
    get: () => prefsStore.prefs.pollIntervalMs,
    set: (v: number) => prefsStore.set('pollIntervalMs', v)
})

const commonPaths = computed({
    get: () => prefsStore.prefs.commonPaths,
    set: (v: string[]) => prefsStore.set('commonPaths', v)
})

// A reset takes two clicks inside 3 s, as it drops every local preference at once.
const CONFIRM_MS = 3000
const confirming = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

function resetPrefs() {
    if (!confirming.value) {
        confirming.value = true
        timer = setTimeout(() => (confirming.value = false), CONFIRM_MS)
        return
    }
    clearTimeout(timer)
    confirming.value = false
    prefsStore.reset()
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
    <div class="settings-pane">
        <SettingsPageHeader
            title="User interface"
            subtitle="Stored in this browser. Changes apply at once."
            :icon="SETTINGS_ICONS.ui"
        />
        <SettingsSection title="Appearance" description="Accent color and brightness.">
            <SettingsCard>
                <SettingsRow name="Theme">
                    <ThemePicker :model-value="ui.theme" @update:model-value="ui.setTheme" />
                </SettingsRow>
                <SettingsRow name="Mode">
                    <ModePicker :model-value="ui.mode" @update:model-value="ui.setMode" />
                </SettingsRow>
            </SettingsCard>
        </SettingsSection>

        <SettingsSection title="Display" description="What the list and the rail show.">
            <SettingsCard>
                <SettingsRow
                    v-for="t in TOGGLES"
                    :key="t.key"
                    :name="t.name"
                    :desc="t.desc"
                    :label-for="`pref-${t.key}`"
                >
                    <ToggleSwitch v-model="toggles[t.key].value" :input-id="`pref-${t.key}`" />
                </SettingsRow>
            </SettingsCard>
        </SettingsSection>

        <SettingsSection title="Table" description="The order the torrent list opens with.">
            <SettingsCard>
                <SettingsRow name="Default sort">
                    <SortControl />
                </SettingsRow>
            </SettingsCard>
        </SettingsSection>

        <SettingsSection
            title="Columns"
            description="Which columns the table shows, their order and width."
        >
            <ColumnsEditor />
        </SettingsSection>

        <SettingsSection
            title="Data"
            description="How often Loom fetches, and the folders it suggests."
        >
            <SettingsCard>
                <SettingsRow
                    name="Refresh interval"
                    desc="How often the torrent list is fetched."
                    label-for="pref-poll"
                >
                    <Select
                        v-model="pollInterval"
                        input-id="pref-poll"
                        :options="POLL_OPTIONS"
                        option-label="label"
                        option-value="value"
                    />
                </SettingsRow>
                <SettingsRow
                    name="Common paths"
                    desc="Download folders offered when adding torrents."
                    stacked
                >
                    <LabelsInput v-model="commonPaths" :suggestions="[]" />
                </SettingsRow>
                <SettingsRow
                    name="Peer country lookup"
                    desc="Sends peer IP addresses to get.geojs.io."
                    label-for="pref-peerCountryLookup"
                >
                    <ToggleSwitch v-model="peerLookup" input-id="pref-peerCountryLookup" />
                </SettingsRow>
            </SettingsCard>
        </SettingsSection>

        <SettingsSection
            title="Reset"
            description="Return every preference on this page to its default."
        >
            <SettingsCard danger>
                <SettingsRow
                    name="Reset preferences"
                    desc="Restores every preference on this page to its default. Theme and mode are not reset."
                >
                    <Button
                        :label="confirming ? 'Click again to reset' : 'Reset to defaults'"
                        :severity="confirming ? 'danger' : 'secondary'"
                        data-test="reset-prefs"
                        @click="resetPrefs"
                    />
                </SettingsRow>
            </SettingsCard>
        </SettingsSection>
    </div>
</template>

<style scoped lang="scss">
@use '@/assets/settings';
</style>
