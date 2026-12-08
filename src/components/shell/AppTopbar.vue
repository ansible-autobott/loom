<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

// The top bar: the brand block, as wide as the rail under it, then the view's controls in three
// slots. The centre slot is centred on the room right of the brand: left and right share what it
// leaves. On a phone the brand block is a button that opens the rail's sheet. On a railless route
// (a desktop with no rail under the brand) there is nothing to collapse: the brand shows its link,
// at full width, and no toggle.
const props = defineProps<{ collapsed: boolean; mobile: boolean; railless?: boolean }>()
defineEmits<{ 'toggle-rail': [] }>()

const brandCollapsed = computed(() => props.collapsed && !props.railless)
</script>

<template>
    <header class="topbar">
        <div class="topbar-brand" :class="{ collapsed: brandCollapsed && !mobile }">
            <button
                v-if="mobile"
                type="button"
                class="mobile-nav-toggle"
                aria-label="Open sidebar"
                aria-haspopup="dialog"
                @click="$emit('toggle-rail')"
            >
                <i class="pi pi-bars" />
            </button>
            <template v-else>
                <RouterLink
                    v-if="!brandCollapsed"
                    to="/"
                    class="topbar-brand-link"
                    aria-label="loom — home"
                >
                    <span class="topbar-title">loom</span>
                </RouterLink>
                <button
                    v-if="!railless"
                    type="button"
                    class="rail-toggle"
                    :aria-label="collapsed ? 'Expand sidebar' : 'Collapse sidebar'"
                    @click="$emit('toggle-rail')"
                >
                    <i :class="collapsed ? 'pi pi-angle-right' : 'pi pi-angle-left'" />
                </button>
            </template>
        </div>
        <div class="topbar-main">
            <div class="topbar-left"><slot name="left" /></div>
            <div class="topbar-center"><slot name="center" /></div>
            <div class="topbar-right"><slot name="right" /></div>
        </div>
    </header>
</template>

<style scoped lang="scss">
@use '@/assets/breakpoints' as bp;

/* The chrome tokens (main.scss) apply under .topbar. */
.topbar {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    height: var(--app-topbar-height);
    background: var(--app-background);
    border-bottom: 1px solid var(--app-chrome-seam);
    z-index: 200;
}

.topbar-brand {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    gap: 0.625rem;
    width: var(--app-sidebar-width);
    height: 100%;
    padding: 0 0.75rem 0 1.25rem;
    transition: width 0.3s ease;

    &.collapsed {
        width: var(--app-sidebar-collapsed-width);
        justify-content: center;
        padding: 0;
    }
}

.topbar-brand-link {
    display: inline-flex;
    align-items: center;
    padding: 0.15rem 0.25rem;
    margin: -0.15rem -0.25rem;
    border-radius: var(--app-radius);
    text-decoration: none;
    transition: opacity 0.15s;

    &:hover {
        opacity: 0.8;
    }

    &:focus-visible {
        outline: 2px solid var(--app-focus-ring);
        outline-offset: 2px;
    }
}

.topbar-title {
    font-family: var(--app-font-display);
    font-size: 1.15rem;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: var(--app-text-primary);
}

.rail-toggle,
.mobile-nav-toggle {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    border: none;
    border-radius: var(--app-radius);
    background: transparent;
    color: var(--app-text-dim);
    cursor: pointer;
    transition:
        background 0.15s,
        color 0.15s;

    &:hover {
        background: var(--app-hover);
        color: var(--app-accent);
    }

    &:focus-visible {
        outline: none;
        box-shadow: 0 0 0 3px var(--app-focus-ring);
    }
}

.rail-toggle {
    width: 2rem;
    height: 2rem;
    margin-left: auto;

    .topbar-brand.collapsed & {
        margin-left: 0;
    }
}

.mobile-nav-toggle {
    width: 2.25rem;
    height: 2.25rem;
}

.topbar-main {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 1rem;
    min-width: 0;
    height: 100%;
    padding: 0 1rem;
}

.topbar-left,
.topbar-center,
.topbar-right {
    display: flex;
    align-items: center;
    min-width: 0;
}

.topbar-left,
.topbar-right {
    flex: 1 1 0;
}

.topbar-center {
    flex: 0 1 480px;
    justify-content: center;
}

.topbar-right {
    justify-content: flex-end;
}

/* A phone's bar is compact: the brand block is its button alone. */
@media (max-width: bp.$mobile-max) {
    .topbar-brand {
        width: auto;
        padding: 0 0.25rem 0 0.5rem;
    }

    .topbar-main {
        gap: 0.5rem;
        padding: 0 0.5rem 0 0;
    }

    /* The centre slot takes the room between, so a search that opens there can fill it. */
    .topbar-left,
    .topbar-right {
        flex: none;
    }

    .topbar-center {
        flex: 1 1 0;
        justify-content: flex-start;
    }
}
</style>
