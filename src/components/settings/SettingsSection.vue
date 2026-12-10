<script setup lang="ts">
import { useId } from 'vue'

// One section of a settings page, the one shape every page of the settings uses: a title, a
// line under it that says what the section is for, and what acts on the whole section at the
// right of the title (the `actions` slot: New group, Add library, …). The body follows (the
// default slot): a SettingsCard of rows, or an editor's own list. A rich description goes in the
// `description` slot. `badge` is a short word beside the title (Preview).
//
// Sections that follow one another are spaced apart here, so a page only lays them out. Without
// a title (an editor shown inside a dialog that has its own) only the actions show. On a phone
// the actions take a line of their own under the description. Attributes (an id to scroll to,
// a data-test) fall through to the section.
const props = defineProps<{ title?: string; description?: string; badge?: string }>()

const titleId = useId()
</script>

<template>
    <section class="settings-section" :aria-labelledby="props.title ? titleId : undefined">
        <header
            v-if="props.title || $slots.actions || props.description || $slots.description"
            class="settings-section-head"
        >
            <div class="settings-section-text">
                <h3 v-if="props.title" :id="titleId" class="settings-section-title">
                    {{ props.title }}
                    <span v-if="props.badge" class="settings-section-badge">{{ props.badge }}</span>
                </h3>
                <p
                    v-if="props.description || $slots.description"
                    class="settings-section-desc"
                    data-test="section-description"
                >
                    <slot name="description">{{ props.description }}</slot>
                </p>
            </div>
            <div v-if="$slots.actions" class="settings-section-actions">
                <slot name="actions" />
            </div>
        </header>
        <slot />
    </section>
</template>

<style scoped lang="scss">
@use '@/assets/breakpoints' as bp;

.settings-section {
    scroll-margin-top: 1rem;
}
.settings-section + .settings-section {
    margin-top: 2.5rem;
}

.settings-section-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 0.9rem;
}

.settings-section-text {
    min-width: 0;
}

.settings-section-title {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    font-size: 1.05rem;
    font-weight: 600;
    color: var(--app-text-primary);
}

.settings-section-badge {
    padding: 0.05rem 0.45rem;
    border-radius: 999px;
    background: var(--app-primary-soft);
    color: var(--app-text-secondary);
    font-size: 0.65rem;
    font-weight: 600;
}

.settings-section-desc {
    max-width: 44rem;
    margin: 0.3rem 0 0;
    color: var(--app-text-secondary);
    font-size: 0.85rem;
}

/* The actions keep their width (a button's label never wraps); the text beside them wraps. */
.settings-section-actions {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 0.5rem;
    white-space: nowrap;
}

@media (max-width: bp.$mobile-max) {
    .settings-section-head {
        flex-direction: column;
        align-items: stretch;
        gap: 0.6rem;
    }
    .settings-section-actions {
        align-self: flex-start;
    }
}
</style>
