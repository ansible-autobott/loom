<script setup lang="ts">
import { computed } from 'vue'
import Checkbox from 'primevue/checkbox'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import ToggleSwitch from 'primevue/toggleswitch'
import { useSessionForm } from '@/composables/useSessionForm'
import {
    SCHED_DAYS,
    SCHED_PRESETS,
    daysToMask,
    fieldErrors,
    maskToDays,
    minutesToTime,
    timeToMinutes,
    type SchedDay
} from '@/lib/sessionForm'
import { SETTINGS_ICONS } from '@/lib/settings'
import SettingsActions from './SettingsActions.vue'
import SettingsCard from './SettingsCard.vue'
import SettingsPageHeader from './SettingsPageHeader.vue'
import SettingsRow from './SettingsRow.vue'
import SettingsSection from './SettingsSection.vue'

const { draft, dirty, save, reset, saving } = useSessionForm([
    'speed_limit_down',
    'speed_limit_down_enabled',
    'speed_limit_up',
    'speed_limit_up_enabled',
    'alt_speed_down',
    'alt_speed_up',
    'alt_speed_enabled',
    'alt_speed_time_enabled',
    'alt_speed_time_begin',
    'alt_speed_time_end',
    'alt_speed_time_day'
])

const errors = computed(() =>
    fieldErrors(draft, [
        ['speed_limit_down', 'count'],
        ['speed_limit_up', 'count'],
        ['alt_speed_down', 'count'],
        ['alt_speed_up', 'count']
    ])
)
const valid = computed(() => Object.values(errors.value).every((e) => e === null))

const DAYS = Object.keys(SCHED_DAYS) as SchedDay[]
const DAY_LABELS: Record<SchedDay, string> = {
    sun: 'Sun',
    mon: 'Mon',
    tue: 'Tue',
    wed: 'Wed',
    thu: 'Thu',
    fri: 'Fri',
    sat: 'Sat'
}
const PRESETS = [
    { label: 'Every day', mask: SCHED_PRESETS.everyday },
    { label: 'Weekdays', mask: SCHED_PRESETS.weekdays },
    { label: 'Weekend', mask: SCHED_PRESETS.weekend }
]

const days = computed<SchedDay[]>({
    get: () => maskToDays(draft.alt_speed_time_day ?? 0),
    set: (v) => (draft.alt_speed_time_day = daysToMask(v))
})

// An emptied time input reads as '' and is ignored: the draft keeps its last valid time.
function setTime(key: 'alt_speed_time_begin' | 'alt_speed_time_end', value: string | undefined) {
    if (value) draft[key] = timeToMinutes(value)
}
</script>

<template>
    <div>
        <SettingsPageHeader
            title="Speed"
            subtitle="Bandwidth limits for the Transmission daemon."
            :icon="SETTINGS_ICONS.speed"
        />
        <SettingsSection title="Limits" description="Caps on total download and upload speed.">
            <SettingsCard>
                <SettingsRow
                    name="Download limit"
                    label-for="speed-down"
                    :error="errors.speed_limit_down"
                >
                    <ToggleSwitch
                        v-model="draft.speed_limit_down_enabled"
                        aria-label="Limit download"
                    />
                    <input
                        id="speed-down"
                        v-model.number="draft.speed_limit_down"
                        class="p-inputtext p-component"
                        type="number"
                        min="0"
                        :aria-invalid="!!errors.speed_limit_down"
                    />
                    <span>kB/s</span>
                </SettingsRow>
                <SettingsRow
                    name="Upload limit"
                    label-for="speed-up"
                    :error="errors.speed_limit_up"
                >
                    <ToggleSwitch
                        v-model="draft.speed_limit_up_enabled"
                        aria-label="Limit upload"
                    />
                    <input
                        id="speed-up"
                        v-model.number="draft.speed_limit_up"
                        class="p-inputtext p-component"
                        type="number"
                        min="0"
                        :aria-invalid="!!errors.speed_limit_up"
                    />
                    <span>kB/s</span>
                </SettingsRow>
            </SettingsCard>
        </SettingsSection>

        <SettingsSection
            title="Alternative speeds"
            description="A second pair of limits, turned on by hand or on a schedule."
        >
            <SettingsCard>
                <SettingsRow name="Use alternative speeds now" label-for="alt-on">
                    <ToggleSwitch v-model="draft.alt_speed_enabled" input-id="alt-on" />
                </SettingsRow>
                <SettingsRow
                    name="Alternative download limit"
                    label-for="alt-down"
                    :error="errors.alt_speed_down"
                >
                    <input
                        id="alt-down"
                        v-model.number="draft.alt_speed_down"
                        class="p-inputtext p-component"
                        type="number"
                        min="0"
                        :aria-invalid="!!errors.alt_speed_down"
                    />
                    <span>kB/s</span>
                </SettingsRow>
                <SettingsRow
                    name="Alternative upload limit"
                    label-for="alt-up"
                    :error="errors.alt_speed_up"
                >
                    <input
                        id="alt-up"
                        v-model.number="draft.alt_speed_up"
                        class="p-inputtext p-component"
                        type="number"
                        min="0"
                        :aria-invalid="!!errors.alt_speed_up"
                    />
                    <span>kB/s</span>
                </SettingsRow>
                <SettingsRow name="Schedule alternative speeds" label-for="alt-sched">
                    <ToggleSwitch v-model="draft.alt_speed_time_enabled" input-id="alt-sched" />
                </SettingsRow>
                <SettingsRow name="From" label-for="alt-from">
                    <InputText
                        id="alt-from"
                        type="time"
                        :model-value="minutesToTime(draft.alt_speed_time_begin ?? 0)"
                        @update:model-value="setTime('alt_speed_time_begin', $event)"
                    />
                </SettingsRow>
                <SettingsRow name="To" label-for="alt-to">
                    <InputText
                        id="alt-to"
                        type="time"
                        :model-value="minutesToTime(draft.alt_speed_time_end ?? 0)"
                        @update:model-value="setTime('alt_speed_time_end', $event)"
                    />
                </SettingsRow>
                <SettingsRow name="Days">
                    <div class="days">
                        <label v-for="d in DAYS" :key="d" class="day">
                            <Checkbox v-model="days" :value="d" :input-id="`day-${d}`" />
                            {{ DAY_LABELS[d] }}
                        </label>
                    </div>
                    <div class="presets">
                        <Button
                            v-for="p in PRESETS"
                            :key="p.label"
                            :label="p.label"
                            size="small"
                            severity="secondary"
                            text
                            @click="draft.alt_speed_time_day = p.mask"
                        />
                    </div>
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

.days,
.presets {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.75rem;
}

.day {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    font-size: 0.85rem;
}
</style>
