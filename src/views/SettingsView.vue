<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AboutSettings from '@/components/settings/AboutSettings.vue'
import NetworkSettings from '@/components/settings/NetworkSettings.vue'
import PeersSettings from '@/components/settings/PeersSettings.vue'
import SettingsSidebar from '@/components/settings/SettingsSidebar.vue'
import SpeedSettings from '@/components/settings/SpeedSettings.vue'
import TorrentsSettings from '@/components/settings/TorrentsSettings.vue'
import UiSettings from '@/components/settings/UiSettings.vue'
import TorrentsLink from '@/components/topbar/TorrentsLink.vue'
import { useBreakpoints } from '@/composables/useBreakpoints'
import { isSettingsSection, type SettingsSection } from '@/lib/settings'

// The settings page, in codex's shell: a centered column with the sidebar beside the open section.
// The way back to the torrents and the page title sit in the top bar (LOOM-141), after the phone's
// hamburger. The route is railless (router/index.ts), so no app rail sits beside it; on a phone the
// sidebar is not beside the page but in the sheet the top bar's hamburger opens (App.vue moves #rail
// there). The section is the route's. Each section keeps its own draft, so leaving a section
// discards what was not saved, once its discard guard has asked (useSessionForm).
const route = useRoute()
const router = useRouter()
const { isMobile } = useBreakpoints()

const section = computed<SettingsSection | null>(() =>
    isSettingsSection(route.params.section) ? route.params.section : null
)

watchEffect(() => {
    if (!section.value) void router.replace('/settings/speed')
})
</script>

<template>
    <div class="settings-view">
        <Teleport to="#topbar-left" defer>
            <TorrentsLink />
            <h1 class="settings-title">Settings</h1>
        </Teleport>
        <div class="settings-page">
            <div class="settings-layout">
                <SettingsSidebar v-if="!isMobile" variant="aside" />
                <div class="settings-panel">
                    <SpeedSettings v-if="section === 'speed'" />
                    <PeersSettings v-else-if="section === 'peers'" />
                    <NetworkSettings v-else-if="section === 'network'" />
                    <TorrentsSettings v-else-if="section === 'torrents'" />
                    <UiSettings v-else-if="section === 'ui'" />
                    <AboutSettings v-else-if="section === 'about'" />
                </div>
            </div>
        </div>
        <Teleport v-if="isMobile" to="#rail" defer>
            <SettingsSidebar variant="drawer" />
        </Teleport>
    </div>
</template>

<style scoped lang="scss">
@use '@/assets/breakpoints' as bp;

/* The one scroller. The Save bar (SettingsActions) sticks to its foot, so a field the focus moves
   to must stop above the bar, not under it (WCAG 2.4.11): the scroll padding is the bar's height,
   its padding (2 x 0.75rem), its top rule (1px) and a button (2 x 0.5rem padding, 2px border, and
   a 1rem label at Inter's normal line height, about 1.21, rounded up to 1.25rem). */
.settings-view {
    height: 100%;
    overflow-y: auto;
    scroll-padding-bottom: calc(2 * 0.75rem + 1px + 2 * 0.5rem + 2px + 1.25rem);
}

/* The page title, in the top bar beside the way back: the size of a section's own title
   (SettingsPageHeader), on one line and never cut short (LOOM-147). Just above the phone
   breakpoint a desktop bar's left slot is narrower than the title (118px at 780px), so the title
   runs on into the centre slot, which Settings leaves empty, as it leaves the right slot. */
.settings-title {
    flex-shrink: 0;
    margin: 0;
    font-size: 1.25rem;
    white-space: nowrap;
}

/* One centered column holding a sidebar / page split, as codex's SettingsShell. The inset is
   codex's content inset, inside the scroller; content-box keeps codex's 66rem for the column
   itself. */
.settings-page {
    box-sizing: content-box;
    max-width: 66rem;
    margin: 0 auto;
    padding: 2rem;
}

.settings-layout {
    display: grid;
    grid-template-columns: 15rem minmax(0, 1fr);
    gap: 2.5rem;
    align-items: start;
}

.settings-panel {
    min-width: 0;
}

@media (max-width: bp.$mobile-max) {
    .settings-page {
        padding: 1rem;
    }

    .settings-layout {
        grid-template-columns: minmax(0, 1fr);
    }
}
</style>
