<script setup lang="ts">
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import ToggleSwitch from 'primevue/toggleswitch'
import { useSessionForm } from '@/composables/useSessionForm'
import { updateBlocklist } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { fieldErrors } from '@/lib/sessionForm'
import { SETTINGS_ICONS } from '@/lib/settings'
import SettingsActions from './SettingsActions.vue'
import SettingsCard from './SettingsCard.vue'
import SettingsPageHeader from './SettingsPageHeader.vue'
import SettingsRow from './SettingsRow.vue'
import SettingsSection from './SettingsSection.vue'

const { draft, dirty, save, reset, saving } = useSessionForm([
    'peer_limit_global',
    'peer_limit_per_torrent',
    'encryption',
    'dht_enabled',
    'pex_enabled',
    'lpd_enabled',
    'blocklist_enabled',
    'blocklist_url'
])

const ENCRYPTION = [
    { label: 'Required', value: 'required' },
    { label: 'Preferred', value: 'preferred' },
    { label: 'Allowed', value: 'allowed' }
]

const errors = computed(() =>
    fieldErrors(draft, [
        ['peer_limit_global', 'count'],
        ['peer_limit_per_torrent', 'count']
    ])
)
const valid = computed(() => Object.values(errors.value).every((e) => e === null))

// The update acts on the daemon's saved blocklist URL, not on an unsaved draft of it.
const updating = ref(false)
const blocklistMessage = ref('')
async function update() {
    updating.value = true
    blocklistMessage.value = ''
    try {
        const { blocklist_size } = await updateBlocklist()
        blocklistMessage.value = `Blocklist updated: ${blocklist_size} rules`
    } catch (err) {
        blocklistMessage.value = errorMessage(err)
    } finally {
        updating.value = false
    }
}
</script>

<template>
    <div>
        <SettingsPageHeader
            title="Peers"
            subtitle="Who Transmission connects to."
            :icon="SETTINGS_ICONS.peers"
        />
        <SettingsSection
            title="Connections"
            description="How many peers Transmission talks to at once."
        >
            <SettingsCard>
                <SettingsRow
                    name="Maximum peers overall"
                    label-for="peer-global"
                    :error="errors.peer_limit_global"
                >
                    <input
                        id="peer-global"
                        v-model.number="draft.peer_limit_global"
                        class="p-inputtext p-component"
                        type="number"
                        min="0"
                        :aria-invalid="!!errors.peer_limit_global"
                    />
                </SettingsRow>
                <SettingsRow
                    name="Maximum peers per torrent"
                    label-for="peer-torrent"
                    :error="errors.peer_limit_per_torrent"
                >
                    <input
                        id="peer-torrent"
                        v-model.number="draft.peer_limit_per_torrent"
                        class="p-inputtext p-component"
                        type="number"
                        min="0"
                        :aria-invalid="!!errors.peer_limit_per_torrent"
                    />
                </SettingsRow>
            </SettingsCard>
        </SettingsSection>

        <SettingsSection
            title="Discovery and encryption"
            description="How peers are found, and whether traffic to them is encrypted."
        >
            <SettingsCard>
                <SettingsRow name="Encryption" label-for="encryption">
                    <Select
                        v-model="draft.encryption"
                        input-id="encryption"
                        :options="ENCRYPTION"
                        option-label="label"
                        option-value="value"
                    />
                </SettingsRow>
                <SettingsRow name="DHT" label-for="dht">
                    <ToggleSwitch v-model="draft.dht_enabled" input-id="dht" />
                </SettingsRow>
                <SettingsRow name="Peer exchange (PEX)" label-for="pex">
                    <ToggleSwitch v-model="draft.pex_enabled" input-id="pex" />
                </SettingsRow>
                <SettingsRow name="Local peer discovery (LPD)" label-for="lpd">
                    <ToggleSwitch v-model="draft.lpd_enabled" input-id="lpd" />
                </SettingsRow>
            </SettingsCard>
        </SettingsSection>

        <SettingsSection
            title="Blocklist"
            description="Refuse peers whose addresses are on a list."
        >
            <SettingsCard>
                <SettingsRow name="Blocklist" label-for="blocklist">
                    <ToggleSwitch v-model="draft.blocklist_enabled" input-id="blocklist" />
                </SettingsRow>
                <SettingsRow name="Blocklist URL" label-for="blocklist-url">
                    <InputText
                        id="blocklist-url"
                        v-model="draft.blocklist_url"
                        class="settings-text"
                    />
                </SettingsRow>
                <SettingsRow name="Update blocklist" desc="Uses the saved blocklist URL.">
                    <Button
                        label="Update blocklist"
                        severity="secondary"
                        :loading="updating"
                        @click="update"
                    />
                    <span v-if="blocklistMessage" role="status">{{ blocklistMessage }}</span>
                </SettingsRow>
            </SettingsCard>
        </SettingsSection>

        <SettingsActions
            :dirty="dirty"
            :valid="valid"
            :saving="saving"
            @save="save"
            @reset="reset"
        />
    </div>
</template>

<style scoped lang="scss">
@use '@/assets/settings';
</style>
