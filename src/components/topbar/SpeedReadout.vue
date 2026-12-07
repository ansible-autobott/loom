<script setup lang="ts">
import { computed } from 'vue'
import Tooltip from 'primevue/tooltip'
import { useSession, useSetSession } from '@/composables/useSession'
import { useSessionStats } from '@/composables/useSessionStats'
import { formatSpeed } from '@/lib/format'
import { usePrefsStore } from '@/stores/prefs'

// The current down and up speeds, and the turtle that turns the alternative speed limits on and
// off. The turtle waits for the session: its state and its tooltip come from there.
const vTooltip = Tooltip

// A phone's bar has room for the turtle alone: the speeds go to the rail sheet, which shows them
// without it.
withDefaults(defineProps<{ speeds?: boolean; turtle?: boolean }>(), {
    speeds: true,
    turtle: true
})

const { data: stats } = useSessionStats()
const { data: session } = useSession()
const setSession = useSetSession()
const prefs = usePrefsStore()

const down = computed(() => formatSpeed(stats.value?.download_speed ?? 0))
const up = computed(() => formatSpeed(stats.value?.upload_speed ?? 0))

// switchSpeedColors trades the two colours, as the table's speed cells do.
const downClass = computed(() => (prefs.prefs.switchSpeedColors ? 'speed-up' : 'speed-down'))
const upClass = computed(() => (prefs.prefs.switchSpeedColors ? 'speed-down' : 'speed-up'))

const altEnabled = computed(() => session.value?.alt_speed_enabled ?? false)

// The schedule's times are minutes after midnight.
function clock(minutes: number): string {
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`
}

const tooltip = computed(() => {
    const s = session.value
    if (!s) return 'Alternative speed limits'
    const limits = `Alternative speeds: ↓ ${s.alt_speed_down} kB/s ↑ ${s.alt_speed_up} kB/s`
    if (!s.alt_speed_time_enabled) return limits
    return `${limits} · scheduled ${clock(s.alt_speed_time_begin)}–${clock(s.alt_speed_time_end)}`
})

function toggle() {
    if (!session.value) return
    setSession.mutate({ alt_speed_enabled: !session.value.alt_speed_enabled })
}
</script>

<template>
    <div class="speed-readout">
        <span v-if="speeds" class="speeds">
            <span :class="downClass" title="Download speed">↓ {{ down }}</span>
            <span :class="upClass" title="Upload speed">↑ {{ up }}</span>
        </span>
        <button
            v-if="turtle"
            v-tooltip.bottom="tooltip"
            type="button"
            class="turtle icon-only"
            :class="{ on: altEnabled }"
            aria-label="Alternative speed limits"
            :aria-pressed="altEnabled"
            :disabled="!session || setSession.isPending.value"
            @click="toggle"
        >
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 15a7 6 0 0 1 14 0Z" />
                <path d="M8 15l1.6-4.4h2.8L14 15" />
                <circle cx="20" cy="12.6" r="1.8" />
                <path d="M6.5 15v2.5M15.5 15v2.5M4 15l-1.5 1" />
            </svg>
        </button>
    </div>
</template>

<style scoped lang="scss">
@use '@/assets/bar-controls' as bar;

.speed-readout {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.6rem;
}

.speeds {
    display: flex;
    gap: 0.6rem;
    font-family: var(--app-font-mono);
    font-size: 0.75rem;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}

.speed-down {
    color: var(--app-success);
}

.speed-up {
    color: var(--app-accent);
}

.turtle {
    @include bar.button;

    svg {
        width: 1.1rem;
        height: 1.1rem;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.6;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    &.on {
        border-color: var(--app-accent);
        background: var(--app-accent-soft);
        color: var(--app-accent);
    }
}
</style>
