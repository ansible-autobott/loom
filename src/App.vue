<script setup lang="ts">
import { ref, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import Drawer from 'primevue/drawer'
import Toast from 'primevue/toast'
import AppRail from '@/components/shell/AppRail.vue'
import AppTopbar from '@/components/shell/AppTopbar.vue'
import ConnectionBanner from '@/components/shell/ConnectionBanner.vue'
import UnsupportedVersion from '@/components/shell/UnsupportedVersion.vue'
import { useBreakpoints } from '@/composables/useBreakpoints'
import { useConnection } from '@/composables/useConnection'
import { useServerPolling } from '@/composables/useServerPolling'
import { useUiStore } from '@/stores/ui'

// The shell only: top bar, rail and the routed view. Views fill the bar and the rail through the
// teleport targets below, so the shell knows nothing of torrents.
useServerPolling()
const { lost, unsupported } = useConnection()
const ui = useUiStore()
const { isMobile } = useBreakpoints()
const route = useRoute()

// While the rail's edge is dragged: no transitions, and the resize cursor over the whole page.
const resizing = ref(false)

// On a phone the rail is a bottom sheet. #rail stays mounted in the (hidden) rail and moves into
// the sheet while it is open: a view's teleport resolves its target once, at mount.
const sheet = ref<HTMLElement | null>(null)

function onToggleRail() {
    if (isMobile.value) ui.openMobileNav()
    else ui.toggleRail()
}

watch(
    () => route.path,
    () => ui.closeMobileNav()
)
watch(isMobile, (mobile) => {
    if (!mobile) ui.closeMobileNav()
})
</script>

<template>
    <UnsupportedVersion v-if="unsupported" :version="unsupported.version" />
    <div
        v-else
        class="app-container"
        :class="{ resizing }"
        :style="{ '--app-sidebar-width': `${ui.railWidth}px` }"
    >
        <AppTopbar :collapsed="ui.railCollapsed" :mobile="isMobile" @toggle-rail="onToggleRail">
            <template #left><div id="topbar-left" class="teleport-target" /></template>
            <template #center><div id="topbar-center" class="teleport-target" /></template>
            <template #right><div id="topbar-right" class="teleport-target" /></template>
        </AppTopbar>
        <ConnectionBanner v-if="lost" />
        <div class="body-row">
            <AppRail v-show="!isMobile" :collapsed="ui.railCollapsed" @resizing="resizing = $event">
                <Teleport :to="sheet" :disabled="!sheet">
                    <div id="rail" class="rail-target" />
                </Teleport>
            </AppRail>
            <main class="main-content">
                <RouterView />
            </main>
        </div>
        <Drawer
            v-if="isMobile"
            v-model:visible="ui.mobileNavOpen"
            position="bottom"
            header="Filters"
            class="rail-sheet"
        >
            <div ref="sheet" class="rail-sheet-body" />
        </Drawer>
        <Toast />
    </div>
</template>

<style scoped lang="scss">
@use '@/assets/breakpoints' as bp;

/* A full-viewport column: the top bar, then the rail beside the one scrolling content area. The
   dynamic viewport height fits a phone's visible area; 100vh is the fallback. */
.app-container {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100vh;
    height: 100dvh;
    overflow: hidden;
    background-color: var(--app-background);
}

.app-container.resizing {
    cursor: col-resize;
    user-select: none;

    :deep(.sidebar),
    :deep(.topbar-brand) {
        transition: none;
    }
}

.body-row {
    display: flex;
    flex: 1;
    min-height: 0;
    overflow: hidden;
}

.main-content {
    flex: 1;
    min-width: 0;
    padding: 2rem;
    overflow-x: hidden;
    overflow-y: auto;
    background-color: var(--app-background);
}

@media (max-width: bp.$mobile-max) {
    .main-content {
        padding: 1rem;
    }
}

/* What a view teleports in lays out in the bar's slot itself. */
.teleport-target {
    display: contents;
}

.rail-target {
    display: flex;
    flex-direction: column;
}
</style>

<style lang="scss">
/* The phone's sheet is portaled to <body>, out of reach of the scoped styles. */
.rail-sheet.p-drawer {
    height: auto;
    max-height: 80dvh;
}
</style>
