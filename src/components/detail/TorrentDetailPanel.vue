<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import Button from 'primevue/button'
import Drawer from 'primevue/drawer'
import { useBackButtonClose } from '@/composables/useBackButtonClose'
import { useBreakpoints } from '@/composables/useBreakpoints'
import { useResizableEdge } from '@/composables/useResizableEdge'
import type { TorrentId } from '@/lib/types'
import { useUiStore, DETAIL_WIDTH_MAX, DETAIL_WIDTH_MIN, DETAIL_WIDTH_STEP } from '@/stores/ui'
import TorrentDetail from './TorrentDetail.vue'

// A torrent's detail beside the list, mounted only while open. On a desktop it is docked on the
// right and narrows the list; its left edge is a handle, dragged or moved by the keys, that sets
// the ui store's width. On a phone it is a full-width modal sheet from the right, which Back
// closes, as the Filters sheet on the left does.
defineProps<{ id: TorrentId }>()
const emit = defineEmits<{ close: [] }>()

const ui = useUiStore()
const { isMobile } = useBreakpoints()

const { startResize, onKey, dragging } = useResizableEdge({
    side: 'left',
    min: DETAIL_WIDTH_MIN,
    max: DETAIL_WIDTH_MAX,
    step: DETAIL_WIDTH_STEP,
    drawn: () => ui.drawnDetailWidth,
    stored: () => ui.detailWidth,
    set: ui.setDetailWidth,
    save: ui.saveDetailWidth,
    onResizing: ui.setResizing
})

const detail = ref<InstanceType<typeof TorrentDetail> | null>(null)

// The sheet slides out before the panel reports its close (after-hide). Across the phone size the
// panel stays open and changes form, and Back follows (useBackButtonClose takes or gives back its
// entry). A sheet closing then never reports it, as it is gone at once: report it here. Focus in
// the panel would go with the old form: it goes on to the new one's heading. The watcher runs
// before the render, while the old form still holds the focus.
const sheetOpen = ref(true)
useBackButtonClose(sheetOpen, () => (sheetOpen.value = false), isMobile)
watch(isMobile, async () => {
    if (!sheetOpen.value) {
        emit('close')
        return
    }
    if (document.activeElement?.closest('.detail-panel') == null) return
    await nextTick()
    detail.value?.focusHeading()
})

defineExpose({ focusHeading: () => detail.value?.focusHeading() })
</script>

<template>
    <Drawer
        v-if="isMobile"
        v-model:visible="sheetOpen"
        position="right"
        header="Torrent details"
        aria-label="Torrent details"
        class="detail-panel detail-sheet"
        @after-hide="emit('close')"
    >
        <TorrentDetail :id="id" ref="detail" />
    </Drawer>
    <!-- Focusable, not tabbable: a click on its text focuses the panel, not the page, so its keys
         (Delete) stay its own. -->
    <aside
        v-else
        class="detail-panel detail-dock"
        aria-label="Torrent details"
        tabindex="-1"
        :style="{ width: `${ui.drawnDetailWidth}px` }"
    >
        <!-- A narrow window draws the panel under its least width, and no wider than its cap: the
             range still holds it, and tops out at what can be drawn. -->
        <div
            class="detail-resizer"
            :class="{ dragging }"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize details"
            tabindex="0"
            :aria-valuenow="ui.drawnDetailWidth"
            :aria-valuemin="Math.min(DETAIL_WIDTH_MIN, ui.drawnDetailWidth)"
            :aria-valuemax="Math.min(DETAIL_WIDTH_MAX, ui.detailWidthCap)"
            @pointerdown="startResize"
            @keydown="onKey"
        ></div>
        <TorrentDetail :id="id" ref="detail">
            <template #actions>
                <Button
                    icon="pi pi-times"
                    severity="secondary"
                    text
                    rounded
                    size="small"
                    aria-label="Close details"
                    @click="emit('close')"
                />
            </template>
        </TorrentDetail>
    </aside>
</template>

<style scoped lang="scss">
/* Beside the list, the full height of the view. The list gives up the room. */
.detail-dock {
    position: relative;
    flex-shrink: 0;
    min-height: 0;
    overflow: hidden;
    background: var(--app-surface);
    border-left: 1px solid var(--app-border);
}

/* The rail's edge handle (AppRail), on the left edge: a 6px strip with the resize cursor and an
   primary line while hovered, focused or dragged. */
.detail-resizer {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    z-index: 1;
    width: 6px;
    cursor: col-resize;
    touch-action: none;
    outline: none;
    transition: box-shadow 0.15s;

    &:hover,
    &:focus-visible,
    &.dragging {
        box-shadow: inset 2px 0 0 var(--app-primary);
    }
}
</style>

<style lang="scss">
/* The phone's sheet is portaled to <body>. It covers the screen; the detail pads itself. One class
   more than PrimeVue's `.p-drawer-right .p-drawer`, which would win at equal specificity. */
.p-drawer-right .detail-sheet.p-drawer {
    width: 100vw;
}

.detail-sheet {
    --p-drawer-content-padding: 0;
}

/* The app's focus ring, as the Filters sheet's close button wears it. */
.detail-sheet .p-drawer-close-button:focus-visible {
    outline: none;
    box-shadow: 0 0 0 3px var(--app-focus-ring);
}
</style>
