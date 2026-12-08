<script setup lang="ts">
import DiskUsage from '@/components/rail/DiskUsage.vue'
import SpeedGraph from '@/components/rail/SpeedGraph.vue'

// The rail's head: the speed graph, then the disk line when that option is on (DiskUsage decides).
// No title and no toggle; it stays pinned while the filter sections under it scroll, except on a
// short screen (under 500px tall), where it scrolls away with them.
</script>

<template>
    <div class="rail-stats">
        <SpeedGraph />
        <DiskUsage />
    </div>
</template>

<style scoped lang="scss">
// Sticks against whatever scrolls the rail: .rail-body on a desktop, the drawer's content on a
// phone. The chrome background lets the lists pass under it; the seam marks where they meet. Above
// the phone sort Select, which is positioned and comes later in the page. Under 500px of viewport
// height (a landscape phone) the pinned panel would take about a third of the screen, so there it
// stops pinning and scrolls away with the lists. top then does nothing, and z-index is harmless
// because nothing passes under the panel any more.
.rail-stats {
    position: sticky;
    top: 0;
    z-index: 1;
    flex: none;
    padding-top: 0.5rem;
    background: var(--app-background);
    border-bottom: 1px solid var(--app-chrome-seam);

    @media (max-height: 500px) {
        position: static;
    }
}
</style>
