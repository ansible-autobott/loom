<script setup lang="ts">
import { useResizableEdge } from '@/composables/useResizableEdge'
import { useUiStore, RAIL_WIDTH_MAX, RAIL_WIDTH_MIN, RAIL_WIDTH_STEP } from '@/stores/ui'

// The rail beside the content. Its edge is a handle, dragged or moved by the keys, that sets the
// ui store's width; the shell draws that width through --app-sidebar-width. Collapsed, the rail is
// hidden (0px wide), but the slot stays mounted: views teleport into what it holds.
defineProps<{ collapsed: boolean }>()

const ui = useUiStore()

const { startResize, onKey, dragging } = useResizableEdge({
    side: 'right',
    min: RAIL_WIDTH_MIN,
    max: RAIL_WIDTH_MAX,
    step: RAIL_WIDTH_STEP,
    drawn: () => ui.drawnRailWidth,
    stored: () => ui.railWidth,
    set: ui.setRailWidth,
    save: ui.saveRailWidth,
    onResizing: ui.setResizing
})
</script>

<template>
    <aside class="sidebar" :class="{ collapsed }">
        <div v-show="!collapsed" class="rail-body">
            <slot />
        </div>
        <div
            v-if="!collapsed"
            class="rail-resizer"
            :class="{ dragging }"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
            tabindex="0"
            :aria-valuenow="ui.drawnRailWidth"
            :aria-valuemin="RAIL_WIDTH_MIN"
            :aria-valuemax="Math.min(RAIL_WIDTH_MAX, ui.railWidthCap)"
            @pointerdown="startResize"
            @keydown="onKey"
        ></div>
    </aside>
</template>

<style scoped lang="scss">
/* The chrome tokens (main.scss) apply under .sidebar. */
.sidebar {
    position: relative;
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    width: var(--app-sidebar-width);
    overflow: hidden;
    background: var(--app-background);
    border-right: 1px solid var(--app-chrome-seam);
    transition: width 0.3s ease;

    /* Hidden: no width and no seam. The width still slides there. */
    &.collapsed {
        width: 0;
        border-right: none;
    }
}

/* The rail's lists scroll with no scrollbar, which the handle on the edge would cover. */
.rail-body {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    overflow-x: hidden;
    overflow-y: auto;
    scrollbar-width: none;

    &::-webkit-scrollbar {
        display: none;
    }
}

/* A 6px strip on the edge with the resize cursor; a primary line shows while hovered, focused or
   dragged. `touch-action: none` keeps a touch drag from being taken for a scroll. */
.rail-resizer {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 1;
    width: 6px;
    cursor: col-resize;
    touch-action: none;
    outline: none;
    transition: box-shadow 0.15s;

    &:hover,
    &:focus-visible,
    &.dragging {
        box-shadow: inset -2px 0 0 var(--app-primary);
    }
}
</style>
