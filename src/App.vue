<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, type ComponentPublicInstance } from 'vue'
import {
    isNavigationFailure,
    NavigationFailureType,
    RouterView,
    useRoute,
    useRouter
} from 'vue-router'
import ConfirmDialog from 'primevue/confirmdialog'
import Drawer from 'primevue/drawer'
import Toast from 'primevue/toast'
import AppRail from '@/components/shell/AppRail.vue'
import AppTopbar from '@/components/shell/AppTopbar.vue'
import ConnectionBanner from '@/components/shell/ConnectionBanner.vue'
import UnsupportedVersion from '@/components/shell/UnsupportedVersion.vue'
import { useBreakpoints } from '@/composables/useBreakpoints'
import { useConnection } from '@/composables/useConnection'
import { useServerPolling } from '@/composables/useServerPolling'
import { RAIL_COLLAPSED_WIDTH, useUiStore } from '@/stores/ui'

// The shell only: top bar, rail and the routed view. Views fill the bar and the rail through the
// teleport targets below, so the shell knows nothing of torrents.
useServerPolling()
const { error, lost, unsupported } = useConnection()
const ui = useUiStore()
const { isMobile } = useBreakpoints()
const route = useRoute()
// A railless route (its meta) draws no rail on a desktop; #rail stays mounted, only hidden.
const railless = computed(() => route.meta.railless === true)

// On a phone the rail is a sheet that slides in from the left, full height, over a strip of the
// list. #rail stays mounted in the (hidden) rail and moves into the sheet while it is open: a view's
// teleport resolves its target once, at mount. It moves back once the sheet has slid out
// (after-hide), not as it starts to, so the sheet never leaves empty.
const sheet = ref<HTMLElement | null>(null)

function keepSheet(el: Element | ComponentPublicInstance | null) {
    if (el instanceof HTMLElement) sheet.value = el
}

function onToggleRail() {
    if (isMobile.value) ui.openMobileNav()
    else ui.toggleRail()
}

// Escape closes the topmost thing only: the sheet, unless something over or in it takes the key.
// PrimeVue's Drawer and Dialog both listen on document, the Drawer's first, and it would close under
// a dialog, so the Drawer leaves Escape to this listener. It listens in the capture phase: PrimeVue's
// Select stops Escape even while its list is closed, so the key would never bubble up from it.
// It leaves the key to a dialog in the page (.p-dialog: a confirm such as a settings section's
// discard guard, or a plain one such as RemoveDialog), and to a control whose popup is open (the
// sort Select's list): both close on their own. A disclosure (a rail section) has no popup and does
// not count. The code is the key PrimeVue's overlays read.
function closeSheetOnEscape(event: KeyboardEvent) {
    if (event.code !== 'Escape' || !ui.mobileNavOpen) return
    if (document.querySelector('.p-dialog')) return
    const target = event.target
    if (target instanceof Element && target.matches('[aria-haspopup][aria-expanded="true"]')) return
    ui.closeMobileNav()
}
onMounted(() => document.addEventListener('keydown', closeSheetOnEscape, true))
onUnmounted(() => document.removeEventListener('keydown', closeSheetOnEscape, true))

// The sheet's title names what it holds: the route's own (Settings' sidebar) or the rail's filters.
const sheetTitle = computed(() => route.meta.sheetTitle ?? 'Filters')

// A navigation closes the sheet, one to the route already open too (a tap on the entry already
// lit), but not one a guard stopped (a settings page's "Keep editing"): the sheet stays as it was.
// A move to a route with another sheet title drops the sheet at once, with no slide: what it held
// left with the old view, so a sliding sheet would show the next view's rail under the new title.
// The Drawer is keyed by the title, so the next render replaces it; take #rail back first, as the
// isMobile watch below does. Between routes of one title (two settings sections) it slides out.
const router = useRouter()
const stopClosingSheet = router.afterEach((to, from, failure) => {
    if (failure && !isNavigationFailure(failure, NavigationFailureType.duplicated)) return
    ui.closeMobileNav()
    if (to.meta.sheetTitle !== from.meta.sheetTitle) sheet.value = null
})
onUnmounted(stopClosingSheet)
// A window grown past the phone size drops the sheet at once, with no after-hide: take #rail back
// before the sheet goes (this runs before the render that removes it).
watch(isMobile, (mobile) => {
    if (mobile) return
    ui.closeMobileNav()
    sheet.value = null
})
</script>

<template>
    <UnsupportedVersion v-if="unsupported" :version="unsupported.version" />
    <div
        v-else
        class="app-container"
        :class="{ resizing: ui.resizing }"
        :style="{
            '--app-sidebar-width': `${ui.drawnRailWidth}px`,
            '--app-sidebar-collapsed-width': `${RAIL_COLLAPSED_WIDTH}px`
        }"
    >
        <AppTopbar
            :collapsed="ui.railCollapsed"
            :mobile="isMobile"
            :railless="railless"
            @toggle-rail="onToggleRail"
        >
            <template #left><div id="topbar-left" class="teleport-target" /></template>
            <template #center><div id="topbar-center" class="teleport-target" /></template>
            <template #right><div id="topbar-right" class="teleport-target" /></template>
        </AppTopbar>
        <div class="body-row">
            <AppRail v-show="!isMobile && !railless" :collapsed="ui.railCollapsed">
                <Teleport :to="sheet" :disabled="!sheet">
                    <div id="rail" class="rail-target" />
                </Teleport>
            </AppRail>
            <div class="main-column">
                <ConnectionBanner v-if="lost" :error="error" />
                <main class="main-content" :class="{ 'main-content--railless': railless }">
                    <RouterView />
                </main>
            </div>
        </div>
        <Drawer
            v-if="isMobile"
            :key="sheetTitle"
            v-model:visible="ui.mobileNavOpen"
            position="left"
            :header="sheetTitle"
            :close-on-escape="false"
            class="rail-sheet"
            @after-hide="sheet = null"
        >
            <div :ref="keepSheet" class="rail-sheet-body" />
        </Drawer>
        <Toast />
        <!-- The one host of confirm.require (useConfirm), such as a settings page's discard guard. -->
        <ConfirmDialog />
    </div>
</template>

<style scoped lang="scss">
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

/* While an edge is dragged (ui.resizing): no transitions, and the resize cursor over the page. */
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

/* The banner sits above the content only, so it never pushes the rail down. */
.main-column {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
}

.main-content {
    flex: 1;
    min-height: 0;
    overflow-x: hidden;
    overflow-y: auto;
    background-color: var(--app-background);
}

/* A railless view (Settings) is its own and only scroller, so what sticks in it (its sidebar, its
   Save bar) sticks to the one box that scrolls. */
.main-content--railless {
    overflow-y: hidden;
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
@use '@/assets/rail';

/* The phone's sheet is portaled to <body>, out of reach of the scoped styles. It wears the rail's
   chrome (main.scss sets the chrome --app-* tokens on .rail-sheet too): PrimeVue's own drawer and
   close-button tokens point at them, and the content runs edge to edge as the rail's rows do. */
.rail-sheet {
    --p-drawer-background: var(--app-background);
    --p-drawer-border-color: var(--app-chrome-seam);
    --p-drawer-color: var(--app-text-primary);
    --p-drawer-content-padding: 0 0 var(--p-overlay-modal-padding);
    /* The title and the close button's box line up with the rail rows' inset. */
    --p-drawer-header-padding: var(--p-overlay-modal-padding) #{rail.$row-inset};
    --p-button-text-secondary-color: var(--app-text-secondary);
    --p-button-text-secondary-hover-background: var(--app-hover-strong);
    --p-button-text-secondary-active-background: var(--app-hover-strong);
    /* The sort Select's field wears the chrome too; its option list, portaled to <body>, keeps the
       canvas look like the app's other overlays. */
    --p-select-background: var(--app-surface);
    --p-select-border-color: var(--app-border);
    --p-select-hover-border-color: var(--app-accent);
    --p-select-focus-border-color: var(--app-accent);
    --p-select-color: var(--app-text-primary);
    --p-select-dropdown-color: var(--app-text-secondary);
    --p-select-placeholder-color: var(--app-text-secondary);
}

/* Full height (PrimeVue's left drawer), with a strip of the list left in view beside it. One class
   more than PrimeVue's `.p-drawer-left .p-drawer`, which would win at equal specificity. */
.p-drawer-left .rail-sheet.p-drawer {
    width: min(85vw, 320px);
}

/* The app's focus ring, the one the top bar's hamburger wears, not PrimeVue's outline. */
.rail-sheet .p-drawer-close-button:focus-visible {
    outline: none;
    box-shadow: 0 0 0 3px var(--app-focus-ring);
}
</style>
