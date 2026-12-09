<script setup lang="ts">
// The top bar over the main column, beside the full-height rail: the view's controls in three
// slots. The centre slot is centred on the bar: left and right share what it leaves. The left slot
// starts with the rail's toggle, which hides the rail and shows it again; on a phone it is a
// hamburger that opens the rail's sheet. A railless route (a desktop with no rail) has no toggle.
defineProps<{ collapsed: boolean; mobile: boolean; railless?: boolean }>()
defineEmits<{ 'toggle-rail': [] }>()
</script>

<template>
    <header class="topbar">
        <div class="topbar-main">
            <div class="topbar-left">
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
                <button
                    v-else-if="!railless"
                    type="button"
                    class="rail-toggle"
                    :aria-label="collapsed ? 'Show sidebar' : 'Hide sidebar'"
                    @click="$emit('toggle-rail')"
                >
                    <i :class="collapsed ? 'pi pi-angle-right' : 'pi pi-angle-left'" />
                </button>
                <slot name="left" />
            </div>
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
        color: var(--app-primary);
    }

    &:focus-visible {
        outline: none;
        box-shadow: 0 0 0 3px var(--app-focus-ring);
    }
}

.rail-toggle {
    width: 2rem;
    height: 2rem;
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

/* The toggle, then what the view puts there (Add). */
.topbar-left {
    gap: 0.75rem;
}

.topbar-center {
    flex: 0 1 480px;
    justify-content: center;
}

.topbar-right {
    justify-content: flex-end;
}

/* A phone's bar is compact. */
@media (max-width: bp.$mobile-max) {
    .topbar-main {
        gap: 0.5rem;
        padding: 0 0.5rem;
    }

    .topbar-left {
        gap: 0.5rem;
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
