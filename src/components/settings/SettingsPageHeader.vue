<script setup lang="ts">
// The header of a page of a space's settings (General, an app's page, a library's page): a
// picture at the left (the space's initial, or the icon of the app or the library), the page's
// name and a line under it, and at the right what acts on the whole page (the default slot: the
// app's Enabled switch, a library's scan status). A rule under it parts it from the page.
defineProps<{
    title: string
    subtitle?: string
    // The subtitle is a slug or a path, set in the mono face.
    mono?: boolean
    // One of the two pictures: an icon's classes, or the initial of a space.
    icon?: string
    initial?: string
}>()
</script>

<template>
    <header class="page-head">
        <span v-if="initial" class="space-avatar" aria-hidden="true">{{ initial }}</span>
        <span v-else-if="icon" class="app-icon"><i :class="icon" aria-hidden="true" /></span>
        <div class="page-head-text">
            <h2 class="page-head-title">{{ title }}</h2>
            <p v-if="subtitle" class="page-head-sub" :class="{ mono }">{{ subtitle }}</p>
        </div>
        <div v-if="$slots.default" class="page-head-end">
            <slot />
        </div>
    </header>
</template>

<style scoped lang="scss">
/* The text wraps beside the picture, and the end slot goes under the text when there is no room
   for both (a phone). */
.page-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem 0.85rem;
    padding-bottom: 1rem;
    margin-bottom: 1.5rem;
    border-bottom: 1px solid var(--app-border);
}

/* The space's initial, as the Spaces list and the switcher show it, a size up. */
.space-avatar {
    width: 44px;
    height: 44px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--app-radius);
    background: var(--app-primary);
    color: var(--app-background);
    font-weight: 700;
    font-size: 1.1rem;
}

/* An app's icon in a chip tinted as the nav tints the app that is open. */
.app-icon {
    width: 44px;
    height: 44px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--app-radius);
    background: var(--app-primary-soft);
    color: var(--app-primary);
    font-size: 1.1rem;
}

.page-head-text {
    flex: 1 1 12rem;
    min-width: 0;
}
.page-head-title {
    margin: 0;
    font-size: 1.25rem;
    overflow-wrap: anywhere;
}
.page-head-sub {
    margin: 0.15rem 0 0;
    color: var(--app-text-secondary);
    font-size: 0.85rem;

    &.mono {
        color: var(--app-text-dim);
        font-family: var(--app-font-mono);
        font-size: 0.8rem;
        overflow-wrap: anywhere;
    }
}
.page-head-end {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-shrink: 0;
}
</style>
