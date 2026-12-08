<script setup lang="ts">
// One setting in a SettingsCard: its name and a line that says what it does at the left, its
// control at the right (the default slot). The control goes under the text when there is no room
// for both (a phone), and always for a `stacked` row, whose control is wide (a group of
// checkboxes, a picker, a text area). `labelFor` makes the name the label of the control's input.
// A rich description goes in the `desc` slot. `error` is the inline message of an invalid value,
// under the control. Attributes (a data-test) fall through to the row.
defineProps<{
    name: string
    desc?: string
    labelFor?: string
    stacked?: boolean
    error?: string | null
}>()
</script>

<template>
    <div class="settings-row" :class="{ stacked }">
        <div class="settings-row-text">
            <span class="settings-row-name">
                <label v-if="labelFor" :for="labelFor">{{ name }}</label>
                <template v-else>{{ name }}</template>
            </span>
            <span v-if="desc || $slots.desc" class="settings-row-desc">
                <slot name="desc">{{ desc }}</slot>
            </span>
        </div>
        <div class="settings-row-control">
            <slot />
            <small v-if="error" class="settings-row-error" role="alert">{{ error }}</small>
        </div>
    </div>
</template>

<style scoped lang="scss">
.settings-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem 1.5rem;
    padding: 0.85rem 0;
}
.settings-row + .settings-row {
    border-top: 1px solid var(--app-border);
}
.settings-row-text {
    display: flex;
    flex: 1 1 14rem;
    flex-direction: column;
    gap: 0.2rem;
    min-width: 0;
}
.settings-row-name {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.9rem;
    font-weight: 500;
    color: var(--app-text-primary);
}
.settings-row-desc {
    font-size: 0.8rem;
    color: var(--app-text-secondary);
}
.settings-row-control {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
}

/* A wide control: on a line of its own under the text, the full width of the card. */
.settings-row.stacked {
    align-items: stretch;
    flex-direction: column;
}
.settings-row.stacked .settings-row-text {
    flex: 0 0 auto;
}
.settings-row.stacked .settings-row-control {
    align-items: flex-start;
    flex-direction: column;
}

/* Small text in a tone takes the contrast-checked text token (main.scss). */
.settings-row-error {
    flex-basis: 100%;
    color: var(--app-danger-text);
}
</style>
