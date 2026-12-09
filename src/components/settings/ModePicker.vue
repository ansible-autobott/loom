<script setup lang="ts">
import { MODES, type ThemeMode } from '@/theme'

// Light, dark or auto as a segmented control, one of them on (`modelValue`). A pick is said as
// `update:modelValue`; the page applies it.
defineProps<{ modelValue: ThemeMode; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [mode: ThemeMode] }>()
</script>

<template>
    <div class="mode-switch" role="radiogroup" aria-label="Colour mode">
        <button
            v-for="m in MODES"
            :key="m.name"
            type="button"
            class="mode-option"
            role="radio"
            :data-test="`mode-${m.name}`"
            :aria-checked="modelValue === m.name"
            :class="{ active: modelValue === m.name }"
            :disabled="disabled"
            @click="modelValue !== m.name && emit('update:modelValue', m.name)"
        >
            <i :class="m.icon" aria-hidden="true" />
            <span>{{ m.label }}</span>
        </button>
    </div>
</template>

<style scoped lang="scss">
/* A connected segmented control (one choice of three). */
.mode-switch {
    display: inline-flex;
    padding: 0.2rem;
    gap: 0.2rem;
    border: 1px solid var(--app-border);
    border-radius: var(--app-radius-lg);
    background: var(--app-surface-raised);
}

.mode-option {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.4rem 0.85rem;
    border: none;
    border-radius: var(--app-radius);
    background: transparent;
    color: var(--app-text-secondary);
    font-size: 0.82rem;
    font-weight: 500;
    font-family: var(--font-family);
    cursor: pointer;
    transition:
        background 0.15s,
        color 0.15s;

    i {
        font-size: 0.82rem;
    }

    &:hover {
        color: var(--app-primary);
    }

    &.active {
        background: var(--app-surface);
        color: var(--app-primary);
        font-weight: 600;
        box-shadow: var(--app-shadow);
    }

    &:disabled {
        cursor: default;
    }

    &:focus-visible {
        outline: none;
        box-shadow: 0 0 0 3px var(--app-focus-ring);
    }
}
</style>
