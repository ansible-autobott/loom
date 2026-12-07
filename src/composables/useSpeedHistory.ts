import { ref, watch } from 'vue'
import { useSessionStats } from './useSessionStats'

export const SPEED_HISTORY_SECONDS = 300

export interface SpeedSample {
    t: number
    down: number
    up: number
}

// Module level, so the history survives the rail unmounting (the phone drawer closing).
export const speedSamples = ref<SpeedSample[]>([])
let lastUpdate = 0

export function resetSpeedHistory() {
    speedSamples.value = []
    lastUpdate = 0
}

// Records one sample per stats update. Call it once from a view that stays mounted; the graph
// only reads `samples`. The dedupe on dataUpdatedAt makes a second caller harmless.
export function useSpeedHistory() {
    const { data, dataUpdatedAt } = useSessionStats()

    watch(
        dataUpdatedAt,
        (at) => {
            const stats = data.value
            if (!stats || at === 0 || at === lastUpdate) return
            lastUpdate = at
            const cutoff = at - SPEED_HISTORY_SECONDS * 1000
            speedSamples.value = [
                ...speedSamples.value.filter((s) => s.t >= cutoff),
                { t: at, down: stats.download_speed, up: stats.upload_speed }
            ]
        },
        { immediate: true }
    )

    return { samples: speedSamples }
}
