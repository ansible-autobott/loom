<script setup lang="ts">
import { computed } from 'vue'
import RailSection from '@/components/shell/RailSection.vue'
import { useSession } from '@/composables/useSession'
import { useSessionStats } from '@/composables/useSessionStats'
import { SPEED_HISTORY_SECONDS, speedSamples } from '@/composables/useSpeedHistory'
import { formatSpeed } from '@/lib/format'
import { usePrefsStore } from '@/stores/prefs'

// Download and upload over the last five minutes, with the active limit as a dashed line. It only
// reads the history; the torrents view keeps it recording (see useSpeedHistory).
const { data: stats } = useSessionStats()
const { data: session } = useSession()
const prefs = usePrefsStore()

// One unit per second, so x is simply the age of a sample.
const W = SPEED_HISTORY_SECONDS
const H = 60
const TOP = 2
// A floor, so an idle line never divides by zero.
const MIN_SCALE = 10_000

// The same classes as the top bar's speeds, so switchSpeedColors swaps the two series.
const downClass = computed(() => (prefs.prefs.switchSpeedColors ? 'speed-up' : 'speed-down'))
const upClass = computed(() => (prefs.prefs.switchSpeedColors ? 'speed-down' : 'speed-up'))

// Bytes per second; the session holds kB/s. Alt limits win while they are on.
const limits = computed<{ down: number | null; up: number | null }>(() => {
    const s = session.value
    if (!s) return { down: null, up: null }
    if (s.alt_speed_enabled) return { down: s.alt_speed_down * 1000, up: s.alt_speed_up * 1000 }
    return {
        down: s.speed_limit_down_enabled ? s.speed_limit_down * 1000 : null,
        up: s.speed_limit_up_enabled ? s.speed_limit_up * 1000 : null
    }
})

const scale = computed(() =>
    Math.max(
        MIN_SCALE,
        limits.value.down ?? 0,
        limits.value.up ?? 0,
        ...speedSamples.value.map((s) => Math.max(s.down, s.up))
    )
)

const y = (v: number) => H - (v / scale.value) * (H - TOP)

// Measured from now, so the graph keeps sliding between updates.
const paths = computed(() => {
    const start = Date.now() - SPEED_HISTORY_SECONDS * 1000
    const build = (key: 'down' | 'up') => {
        const pts = speedSamples.value
            .filter((s) => s.t >= start)
            .map((s) => [(s.t - start) / 1000, y(s[key])] as const)
        if (pts.length === 0) return { line: '', area: '' }
        const line = pts.map(
            ([x, py], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${py.toFixed(1)}`
        )
        const area = `${line.join(' ')} L${pts.at(-1)![0].toFixed(1)},${H} L${pts[0][0].toFixed(1)},${H} Z`
        return { line: line.join(' '), area }
    }
    return { down: build('down'), up: build('up') }
})

const down = computed(() => formatSpeed(stats.value?.download_speed ?? 0))
const up = computed(() => formatSpeed(stats.value?.upload_speed ?? 0))
</script>

<template>
    <RailSection title="Speed" storage-key="speed">
        <div class="speed-graph">
            <svg
                :viewBox="`0 0 ${W} ${H}`"
                preserveAspectRatio="none"
                role="img"
                aria-label="Download and upload speed over the last 5 minutes"
            >
                <g class="series-up" :class="upClass">
                    <path class="area" :d="paths.up.area" />
                    <path class="line" :d="paths.up.line" />
                </g>
                <g class="series-down" :class="downClass">
                    <path class="area" :d="paths.down.area" />
                    <path class="line" :d="paths.down.line" />
                </g>
                <line
                    v-if="limits.up !== null"
                    class="limit limit-up"
                    :class="upClass"
                    x1="0"
                    :x2="W"
                    :y1="y(limits.up)"
                    :y2="y(limits.up)"
                />
                <line
                    v-if="limits.down !== null"
                    class="limit limit-down"
                    :class="downClass"
                    x1="0"
                    :x2="W"
                    :y1="y(limits.down)"
                    :y2="y(limits.down)"
                />
            </svg>
            <div class="readout">
                <span :class="downClass">↓ {{ down }}</span>
                <span :class="upClass">↑ {{ up }}</span>
            </div>
        </div>
    </RailSection>
</template>

<style scoped lang="scss">
@use '@/assets/rail';

.speed-graph {
    padding: 0.25rem rail.$row-inset 0.5rem;
}

svg {
    display: block;
    width: 100%;
    height: 4rem;
    border-bottom: 1px solid var(--app-chrome-seam);
}

.line,
.limit {
    fill: none;
    stroke: currentColor;
    vector-effect: non-scaling-stroke;
}

.line {
    stroke-width: 1.5;
}

.area {
    fill: currentColor;
    opacity: 0.18;
}

.limit {
    stroke-width: 1;
    stroke-dasharray: 4 3;
    opacity: 0.8;
}

.readout {
    display: flex;
    justify-content: space-between;
    margin-top: 0.3rem;
    font-family: var(--app-font-mono);
    font-size: 0.72rem;
    font-variant-numeric: tabular-nums;
}

.speed-down {
    color: var(--app-success);
}

.speed-up {
    color: var(--app-accent);
}
</style>
