<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import { useUiStore, RAIL_WIDTH_MAX, RAIL_WIDTH_MIN, RAIL_WIDTH_STEP } from '@/stores/ui'

// The rail beside the content. Its edge is a handle, dragged or moved by the keys, that sets the
// ui store's width; the shell draws that width through --app-sidebar-width. Collapsed, the slot
// stays mounted but hidden: views teleport into what it holds.
defineProps<{ collapsed: boolean }>()
const emit = defineEmits<{ resizing: [active: boolean] }>()

const ui = useUiStore()

// Where a drag began: its pointer, the x, the width drawn and the width stored then. Only that
// pointer's moves and release are the drag's. The edge moves from where it is drawn, which a
// narrow window can draw short of the stored width.
let from: { pointer: number; x: number; width: number; kept: number } | null = null

function startResize(e: PointerEvent) {
    if (e.button !== 0) return
    from = { pointer: e.pointerId, x: e.clientX, width: ui.drawnRailWidth, kept: ui.railWidth }
    emit('resizing', true)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onRelease)
    window.addEventListener('pointercancel', onRelease)
}

// A move with no button down is a release the window did not hear (outside the browser). A move
// that has not left the start column moves no edge, and leaves the stored width as it is.
function onMove(e: PointerEvent) {
    if (!from || e.pointerId !== from.pointer) return
    if (e.buttons === 0) {
        endResize()
        return
    }
    if (e.clientX === from.x && ui.railWidth === from.kept) return
    ui.setRailWidth(from.width + e.clientX - from.x)
}

function onRelease(e: PointerEvent) {
    if (from && e.pointerId === from.pointer) endResize()
}

function stopListening() {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onRelease)
    window.removeEventListener('pointercancel', onRelease)
}

// A press that moved nothing keeps nothing, so a device whose user never chose a width keeps none.
function endResize() {
    const changed = from !== null && ui.railWidth !== from.kept
    from = null
    stopListening()
    emit('resizing', false)
    if (changed) ui.saveRailWidth()
}

onBeforeUnmount(stopListening)

// Arrows move the edge by a step, Home and End to the limits; each press is kept. A key held with
// Ctrl, Alt or Meta is the browser's (Alt+← is Back).
function onKey(e: KeyboardEvent) {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    let width: number
    switch (e.key) {
        case 'ArrowLeft':
            width = ui.drawnRailWidth - RAIL_WIDTH_STEP
            break
        case 'ArrowRight':
            width = ui.drawnRailWidth + RAIL_WIDTH_STEP
            break
        case 'Home':
            width = RAIL_WIDTH_MIN
            break
        case 'End':
            width = RAIL_WIDTH_MAX
            break
        default:
            return
    }
    e.preventDefault()
    ui.setRailWidth(width)
    ui.saveRailWidth()
}
</script>

<template>
    <aside class="sidebar" :class="{ collapsed }">
        <div v-show="!collapsed" class="rail-body">
            <slot />
        </div>
        <div
            v-if="!collapsed"
            class="rail-resizer"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
            tabindex="0"
            :aria-valuenow="ui.drawnRailWidth"
            :aria-valuemin="RAIL_WIDTH_MIN"
            :aria-valuemax="RAIL_WIDTH_MAX"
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

    &.collapsed {
        width: var(--app-sidebar-collapsed-width);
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

/* A 6px strip on the edge with the resize cursor; an accent line shows while hovered, focused or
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
    :global(.resizing) & {
        box-shadow: inset -2px 0 0 var(--app-accent);
    }
}
</style>
