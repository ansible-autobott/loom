<script setup lang="ts">
import { THEMES, type ThemeName } from '@/theme'

// The colour themes as a row of swatch buttons, one of them on (`modelValue`). A pick is said as
// `update:modelValue`; the page applies it.
defineProps<{ modelValue: ThemeName; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [theme: ThemeName] }>()
</script>

<template>
    <div class="theme-options" role="radiogroup" aria-label="Theme">
        <button
            v-for="t in THEMES"
            :key="t.name"
            type="button"
            class="theme-option"
            role="radio"
            :data-test="`theme-${t.name}`"
            :aria-checked="modelValue === t.name"
            :class="{ active: modelValue === t.name }"
            :disabled="disabled"
            @click="modelValue !== t.name && emit('update:modelValue', t.name)"
        >
            <span class="theme-swatch" :style="{ background: t.swatch }" />
            <span>{{ t.label }}</span>
            <i v-if="modelValue === t.name" class="pi pi-check theme-check" />
        </button>
    </div>
</template>

<style scoped lang="scss">
.theme-options {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    width: 100%;
}

.theme-option {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    padding: 0.5rem 0.8rem;
    border: 1px solid var(--app-border);
    border-radius: var(--app-radius);
    background: var(--app-surface);
    color: var(--app-text-secondary);
    font-size: 0.85rem;
    font-weight: 500;
    font-family: var(--font-family);
    cursor: pointer;
    transition:
        background 0.15s,
        color 0.15s,
        border-color 0.15s;

    &:hover {
        background: var(--app-hover);
        color: var(--app-primary);
    }

    &.active {
        border-color: var(--app-primary);
        background: var(--app-primary-soft);
        color: var(--app-primary);
        font-weight: 600;
    }

    &:disabled {
        cursor: default;
    }

    &:focus-visible {
        outline: none;
        box-shadow: 0 0 0 3px var(--app-focus-ring);
    }
}

.theme-swatch {
    width: 0.85rem;
    height: 0.85rem;
    border-radius: 999px;
    flex-shrink: 0;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.25);
}

.theme-check {
    font-size: 0.75rem;
    color: var(--app-primary);
}
</style>
