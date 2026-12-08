<script setup lang="ts">
import { computed } from 'vue'
import InputText from 'primevue/inputtext'
import ToggleSwitch from 'primevue/toggleswitch'
import { useSessionForm } from '@/composables/useSessionForm'
import { fieldErrors, type FieldKind } from '@/lib/sessionForm'
import { SETTINGS_ICONS } from '@/lib/settings'
import type { Session } from '@/lib/types'
import SettingsActions from './SettingsActions.vue'
import SettingsCard from './SettingsCard.vue'
import SettingsPageHeader from './SettingsPageHeader.vue'
import SettingsRow from './SettingsRow.vue'
import SettingsSection from './SettingsSection.vue'

type ScriptKey = 'script_torrent_added' | 'script_torrent_done' | 'script_torrent_done_seeding'
const SCRIPTS: { key: ScriptKey; label: string }[] = [
    { key: 'script_torrent_added', label: 'Run a script when a torrent is added' },
    { key: 'script_torrent_done', label: 'Run a script when a torrent is done' },
    { key: 'script_torrent_done_seeding', label: 'Run a script when a torrent is done seeding' }
]

const NUMBERS: readonly (readonly [keyof Session, FieldKind])[] = [
    ['download_queue_size', 'count'],
    ['seed_queue_size', 'count'],
    ['queue_stalled_minutes', 'count'],
    ['seed_ratio_limit', 'ratio'],
    ['idle_seeding_limit', 'count']
]

const { draft, dirty, save, reset, saving } = useSessionForm([
    'download_dir',
    'incomplete_dir_enabled',
    'incomplete_dir',
    'rename_partial_files',
    'start_added_torrents',
    'trash_original_torrent_files',
    'download_queue_enabled',
    'download_queue_size',
    'seed_queue_enabled',
    'seed_queue_size',
    'queue_stalled_enabled',
    'queue_stalled_minutes',
    'seed_ratio_limited',
    'seed_ratio_limit',
    'idle_seeding_limit_enabled',
    'idle_seeding_limit',
    ...SCRIPTS.flatMap((s) => [`${s.key}_enabled`, `${s.key}_filename`] as (keyof Session)[])
])

const errors = computed(() => fieldErrors(draft, NUMBERS))
const valid = computed(() => Object.values(errors.value).every((e) => e === null))
</script>

<template>
    <div>
        <SettingsPageHeader
            title="Torrents"
            subtitle="Folders, queues and scripts for new torrents."
            :icon="SETTINGS_ICONS.torrents"
        />
        <SettingsSection title="Adding" description="Where new torrents go and how they start.">
            <SettingsCard>
                <SettingsRow name="Download folder" label-for="download-dir">
                    <InputText
                        id="download-dir"
                        v-model="draft.download_dir"
                        class="settings-text"
                    />
                </SettingsRow>
                <SettingsRow name="Use an incomplete folder" label-for="incomplete-on">
                    <ToggleSwitch v-model="draft.incomplete_dir_enabled" input-id="incomplete-on" />
                </SettingsRow>
                <SettingsRow name="Incomplete folder" label-for="incomplete-dir">
                    <InputText
                        id="incomplete-dir"
                        v-model="draft.incomplete_dir"
                        class="settings-text"
                        :disabled="!draft.incomplete_dir_enabled"
                    />
                </SettingsRow>
                <SettingsRow name="Add .part to unfinished files" label-for="partial">
                    <ToggleSwitch v-model="draft.rename_partial_files" input-id="partial" />
                </SettingsRow>
                <SettingsRow name="Start when added" label-for="start-added">
                    <ToggleSwitch v-model="draft.start_added_torrents" input-id="start-added" />
                </SettingsRow>
                <SettingsRow name="Delete the .torrent file when added" label-for="trash-torrent">
                    <ToggleSwitch
                        v-model="draft.trash_original_torrent_files"
                        input-id="trash-torrent"
                    />
                </SettingsRow>
            </SettingsCard>
        </SettingsSection>

        <SettingsSection
            title="Queues and limits"
            description="How many torrents run at once, and when seeding stops."
        >
            <SettingsCard>
                <SettingsRow
                    name="Download queue"
                    label-for="dq-size"
                    desc="Torrents downloading at once."
                    :error="errors.download_queue_size"
                >
                    <ToggleSwitch
                        v-model="draft.download_queue_enabled"
                        aria-label="Limit downloads"
                    />
                    <input
                        id="dq-size"
                        v-model.number="draft.download_queue_size"
                        class="p-inputtext p-component"
                        type="number"
                        min="0"
                        :disabled="!draft.download_queue_enabled"
                        :aria-invalid="!!errors.download_queue_size"
                    />
                </SettingsRow>
                <SettingsRow
                    name="Seed queue"
                    label-for="sq-size"
                    desc="Torrents seeding at once."
                    :error="errors.seed_queue_size"
                >
                    <ToggleSwitch v-model="draft.seed_queue_enabled" aria-label="Limit seeds" />
                    <input
                        id="sq-size"
                        v-model.number="draft.seed_queue_size"
                        class="p-inputtext p-component"
                        type="number"
                        min="0"
                        :disabled="!draft.seed_queue_enabled"
                        :aria-invalid="!!errors.seed_queue_size"
                    />
                </SettingsRow>
                <SettingsRow
                    name="Stalled after"
                    label-for="stalled-min"
                    :error="errors.queue_stalled_minutes"
                >
                    <ToggleSwitch
                        v-model="draft.queue_stalled_enabled"
                        aria-label="Detect stalled"
                    />
                    <input
                        id="stalled-min"
                        v-model.number="draft.queue_stalled_minutes"
                        class="p-inputtext p-component"
                        type="number"
                        min="0"
                        :disabled="!draft.queue_stalled_enabled"
                        :aria-invalid="!!errors.queue_stalled_minutes"
                    />
                    <span>minutes</span>
                </SettingsRow>
                <SettingsRow
                    name="Seed ratio limit"
                    label-for="ratio"
                    :error="errors.seed_ratio_limit"
                >
                    <ToggleSwitch
                        v-model="draft.seed_ratio_limited"
                        aria-label="Limit seed ratio"
                    />
                    <input
                        id="ratio"
                        v-model.number="draft.seed_ratio_limit"
                        class="p-inputtext p-component"
                        type="number"
                        min="0"
                        step="0.1"
                        :disabled="!draft.seed_ratio_limited"
                        :aria-invalid="!!errors.seed_ratio_limit"
                    />
                </SettingsRow>
                <SettingsRow
                    name="Idle seeding limit"
                    label-for="idle-min"
                    :error="errors.idle_seeding_limit"
                >
                    <ToggleSwitch
                        v-model="draft.idle_seeding_limit_enabled"
                        aria-label="Limit idle"
                    />
                    <input
                        id="idle-min"
                        v-model.number="draft.idle_seeding_limit"
                        class="p-inputtext p-component"
                        type="number"
                        min="0"
                        :disabled="!draft.idle_seeding_limit_enabled"
                        :aria-invalid="!!errors.idle_seeding_limit"
                    />
                    <span>minutes</span>
                </SettingsRow>
            </SettingsCard>
        </SettingsSection>

        <SettingsSection
            title="Scripts"
            description="Programs the daemon runs when a torrent changes state."
        >
            <SettingsCard>
                <SettingsRow
                    v-for="s in SCRIPTS"
                    :key="s.key"
                    :name="s.label"
                    :label-for="`${s.key}-file`"
                >
                    <ToggleSwitch
                        v-model="draft[`${s.key}_enabled`]"
                        :aria-label="s.label"
                        :input-id="`${s.key}-on`"
                    />
                    <InputText
                        :id="`${s.key}-file`"
                        v-model="draft[`${s.key}_filename`]"
                        class="settings-text"
                        :disabled="!draft[`${s.key}_enabled`]"
                    />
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
