<script setup lang="ts">
import { useId } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { SETTINGS_GROUPS, type SettingsSection } from '@/lib/settings'
import { useUiStore } from '@/stores/ui'

// The settings sidebar, adapted from codex's: a way back to the torrents, then every section in
// its group (lib/settings.ts). It works out its state from the route alone and takes no props from
// the pages, so it mounts the same beside them (`aside`) and in the phone's drawer (`drawer`).
const props = withDefaults(defineProps<{ variant?: 'aside' | 'drawer' }>(), {
    variant: 'aside'
})

const route = useRoute()

const isOpen = (key: SettingsSection) => route.params.section === key
const current = (open: boolean) => (open ? 'page' : undefined)

// A click on a row waits while a Save runs (useSessionForm): that row shows a spinner in place of
// its icon until the Save settles (LOOM-81).
const ui = useUiStore()
const waiting = (path: string) => ui.navAwaitingSave === path
const busy = (path: string) => (waiting(path) ? 'true' : undefined)
const icon = (path: string, fallback: string) =>
    waiting(path) ? 'pi pi-spinner pi-spin' : fallback

// The groups' names, by id: unique, in case the sidebar is mounted twice.
const uid = useId()
const groupId = (group: string) => `${uid}-${group}`
</script>

<template>
    <nav
        class="settings-sidebar"
        :class="`settings-sidebar-${props.variant}`"
        aria-label="Settings"
    >
        <RouterLink to="/" class="nav-item nav-back" :aria-busy="busy('/')" data-test="nav-back">
            <i :class="icon('/', 'pi pi-arrow-left')" aria-hidden="true" /><span class="nav-label"
                >Back to torrents</span
            >
        </RouterLink>

        <div
            v-for="g in SETTINGS_GROUPS"
            :key="g.id"
            class="nav-block"
            role="group"
            :aria-labelledby="groupId(g.id)"
        >
            <p :id="groupId(g.id)" class="nav-group">{{ g.label }}</p>
            <RouterLink
                v-for="e in g.sections"
                :key="e.key"
                class="nav-item"
                :class="{ active: isOpen(e.key) }"
                :to="`/settings/${e.key}`"
                :aria-current="current(isOpen(e.key))"
                :aria-busy="busy(`/settings/${e.key}`)"
                :data-test="`nav-${e.key}`"
            >
                <i :class="icon(`/settings/${e.key}`, e.icon)" aria-hidden="true" /><span
                    class="nav-label"
                    >{{ e.label }}</span
                >
            </RouterLink>
        </div>
    </nav>
</template>

<style scoped lang="scss">
@use '@/assets/rail';

/* A plain vertical list, its entries drawn as the rail's rows (assets/_rail.scss): square, one
   against the next, the entry of the page open lit as a selected tag is, with a coral bar. Its
   small text (the group labels, the way back, the icons) uses --app-text-secondary, which keeps its
   contrast on the page and in the phone's drawer alike. */
.settings-sidebar {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
}

/* Beside the page, it stays in view while the page scrolls, 2rem below the top bar as codex's: the
   page's own top padding, which codex puts on its scroller and Loom on .settings-page. */
.settings-sidebar-aside {
    position: sticky;
    top: 2rem;
}

.nav-block {
    display: flex;
    flex-direction: column;
}

.nav-group {
    margin: 1rem 0 0.3rem;
    padding: 0 0.75rem;
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--app-text-secondary);
}

.nav-item {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-width: 0;
    padding: 0.42rem 0.75rem;
    @include rail.row;
    color: var(--app-text-secondary);
    font-size: 0.9rem;
    font-weight: 500;
    text-decoration: none;

    i {
        width: 1rem;
        flex-shrink: 0;
        text-align: center;
        font-size: 0.85rem;
        color: var(--app-text-secondary);
    }

    &:hover {
        @include rail.row-hover;
    }

    &:focus-visible {
        @include rail.row-focus;
    }

    /* The open page's entry: the rail's current row, its coral bar and icon marking where the user
       is, its label in the primary's text tone (6.36:1 on the tint, the plain primary 4.47:1). */
    &.active {
        @include rail.row-current;
        color: var(--app-primary-text);
        font-weight: 600;

        i {
            color: var(--app-accent-text);
        }
    }
}

/* In the phone's drawer, its entries line up with the drawer's title and the Filters rows. */
.settings-sidebar-drawer {
    .nav-group,
    .nav-item {
        padding-inline: rail.$row-inset;
    }
}

.nav-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
</style>
