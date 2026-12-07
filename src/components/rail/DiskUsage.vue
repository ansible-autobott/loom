<script setup lang="ts">
import { computed } from 'vue'
import RailSection from '@/components/shell/RailSection.vue'
import { useFreeSpace } from '@/composables/useFreeSpace'
import { useSession } from '@/composables/useSession'
import { formatBytes } from '@/lib/format'
import { usePrefsStore } from '@/stores/prefs'

// Free space of the default download directory, when the UI option is on.
const prefs = usePrefsStore()
const { data: session } = useSession()

const enabled = computed(() => prefs.prefs.showDiskUsage)
const path = computed(() => session.value?.download_dir)
const { data: space, isError } = useFreeSpace(path, enabled)

const usedPercent = computed(() => {
    const s = space.value
    if (!s || s.total_size <= 0) return 0
    return Math.min(100, Math.max(0, ((s.total_size - s.size_bytes) / s.total_size) * 100))
})
</script>

<template>
    <RailSection v-if="enabled && path" title="Disk usage" storage-key="disk">
        <div class="disk-usage">
            <p v-if="isError" class="disk-text">Disk usage unavailable</p>
            <template v-else-if="space">
                <p class="disk-text">
                    {{ formatBytes(space.size_bytes) }} free of {{ formatBytes(space.total_size) }}
                </p>
                <div class="disk-bar" aria-hidden="true">
                    <div class="disk-fill" :style="{ width: `${usedPercent}%` }" />
                </div>
            </template>
        </div>
    </RailSection>
</template>

<style scoped lang="scss">
@use '@/assets/rail';

.disk-usage {
    padding: 0.25rem rail.$row-inset 0.6rem;
}

.disk-text {
    margin: 0 0 0.35rem;
    font-size: 0.78rem;
    color: var(--app-text-secondary);
}

.disk-bar {
    height: 0.4rem;
    border-radius: 0.2rem;
    background: var(--app-background);
    overflow: hidden;
}

.disk-fill {
    height: 100%;
    background: var(--app-accent);
}
</style>
