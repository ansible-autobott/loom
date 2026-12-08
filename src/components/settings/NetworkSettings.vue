<script setup lang="ts">
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import ToggleSwitch from 'primevue/toggleswitch'
import { useSessionForm } from '@/composables/useSessionForm'
import { testPort } from '@/lib/api'
import { fieldErrors, transportsFromFlags } from '@/lib/sessionForm'
import { SETTINGS_ICONS } from '@/lib/settings'
import SettingsActions from './SettingsActions.vue'
import SettingsCard from './SettingsCard.vue'
import SettingsPageHeader from './SettingsPageHeader.vue'
import SettingsRow from './SettingsRow.vue'
import SettingsSection from './SettingsSection.vue'

const { draft, dirty, save, reset, saving } = useSessionForm([
    'peer_port',
    'peer_port_random_on_start',
    'port_forwarding_enabled',
    'preferred_transports'
])

const errors = computed(() => fieldErrors(draft, [['peer_port', 'port']]))
const valid = computed(() => errors.value.peer_port === null)

const utp = computed(() => draft.preferred_transports?.includes('utp') ?? false)
const tcp = computed(() => draft.preferred_transports?.includes('tcp') ?? false)
// Unchecking the last transport is blocked: Transmission needs one.
function setTransport(which: 'utp' | 'tcp', on: boolean) {
    const next = which === 'utp' ? [on, tcp.value] : [utp.value, on]
    if (!next[0] && !next[1]) return
    draft.preferred_transports = transportsFromFlags(next[0], next[1])
}

type PortResult = 'open' | 'closed' | 'unavailable'
const RESULT_LABEL: Record<PortResult, string> = {
    open: 'Open',
    closed: 'Closed',
    unavailable: 'Unavailable'
}
const testing = ref(false)
const results = ref<{ ipv4: PortResult; ipv6: PortResult } | null>(null)

async function probe(protocol: 'ipv4' | 'ipv6'): Promise<PortResult> {
    try {
        return (await testPort(protocol)).port_is_open ? 'open' : 'closed'
    } catch {
        return 'unavailable'
    }
}

async function runTest() {
    testing.value = true
    try {
        const [ipv4, ipv6] = await Promise.all([probe('ipv4'), probe('ipv6')])
        results.value = { ipv4, ipv6 }
    } finally {
        testing.value = false
    }
}
</script>

<template>
    <div>
        <SettingsPageHeader
            title="Network"
            subtitle="How peers reach this daemon."
            :icon="SETTINGS_ICONS.network"
        />
        <SettingsSection
            title="Listening port"
            description="The port peers connect to, and whether it is open."
        >
            <SettingsCard>
                <SettingsRow name="Listening port" label-for="peer-port" :error="errors.peer_port">
                    <input
                        id="peer-port"
                        v-model.number="draft.peer_port"
                        class="p-inputtext p-component"
                        type="number"
                        min="1"
                        max="65535"
                        :aria-invalid="!!errors.peer_port"
                    />
                </SettingsRow>
                <SettingsRow name="Random port on launch" label-for="port-random">
                    <ToggleSwitch
                        v-model="draft.peer_port_random_on_start"
                        input-id="port-random"
                    />
                </SettingsRow>
                <SettingsRow name="Port forwarding" label-for="port-fwd">
                    <ToggleSwitch v-model="draft.port_forwarding_enabled" input-id="port-fwd" />
                </SettingsRow>
                <SettingsRow name="Test port" desc="Tests the port the daemon is using now.">
                    <Button
                        label="Test port"
                        severity="secondary"
                        :loading="testing"
                        @click="runTest"
                    />
                    <span v-if="results" role="status" class="results">
                        <span>IPv4: {{ RESULT_LABEL[results.ipv4] }}</span>
                        <span>IPv6: {{ RESULT_LABEL[results.ipv6] }}</span>
                    </span>
                </SettingsRow>
            </SettingsCard>
        </SettingsSection>

        <SettingsSection title="Transports" description="The protocols used to talk to peers.">
            <SettingsCard>
                <SettingsRow name="Transports" desc="At least one stays on.">
                    <label class="check">
                        <Checkbox
                            :model-value="utp"
                            binary
                            input-id="transport-utp"
                            :disabled="utp && !tcp"
                            @update:model-value="setTransport('utp', $event)"
                        />
                        µTP
                    </label>
                    <label class="check">
                        <Checkbox
                            :model-value="tcp"
                            binary
                            input-id="transport-tcp"
                            :disabled="tcp && !utp"
                            @update:model-value="setTransport('tcp', $event)"
                        />
                        TCP
                    </label>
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

.check {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
}

.results {
    display: inline-flex;
    gap: 0.75rem;
}
</style>
