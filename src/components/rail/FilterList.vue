<script setup lang="ts">
import { computed, ref } from 'vue'

// A rail list of filters: one row per item with its icon, label and count, the active one lit.
// With `limit`, a long list shows its first `limit` rows and a "show more" for the rest.
const props = defineProps<{
    items: { key: string; label: string; icon?: string; count: number }[]
    active: string | null
    limit?: number
}>()
defineEmits<{ select: [key: string] }>()

const expanded = ref(false)

const overflows = computed(() => props.limit !== undefined && props.items.length > props.limit)
const shown = computed(() =>
    overflows.value && !expanded.value ? props.items.slice(0, props.limit) : props.items
)
</script>

<template>
    <div class="filter-list">
        <button
            v-for="item in shown"
            :key="item.key"
            type="button"
            class="filter-row"
            :class="{ active: item.key === active, empty: item.count === 0 }"
            :aria-pressed="item.key === active"
            @click="$emit('select', item.key)"
        >
            <i v-if="item.icon" :class="item.icon" class="filter-icon" aria-hidden="true" />
            <span class="filter-label">{{ item.label }}</span>
            <span class="filter-count">{{ item.count }}</span>
        </button>
        <button
            v-if="overflows"
            type="button"
            class="filter-more"
            :aria-expanded="expanded"
            @click="expanded = !expanded"
        >
            {{ expanded ? 'Show less' : `Show ${items.length - limit!} more` }}
        </button>
    </div>
</template>

<style scoped lang="scss">
@use '@/assets/rail';

.filter-list {
    display: flex;
    flex-direction: column;
}

.filter-row,
.filter-more {
    @include rail.row;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
    padding: 0.35rem rail.$row-inset;
    background: transparent;
    color: var(--app-text-secondary);
    font-family: var(--font-family);
    font-size: 0.88rem;
    text-align: left;
    cursor: pointer;

    &:hover {
        @include rail.row-hover;
    }

    &:focus-visible {
        @include rail.row-focus;
    }
}

.filter-row {
    &.active {
        @include rail.row-active;
    }

    &.empty:not(.active) {
        color: var(--app-text-dim);

        .filter-count {
            opacity: 0.6;
        }
    }
}

.filter-icon {
    flex-shrink: 0;
    width: 1rem;
    font-size: 0.85rem;
    text-align: center;
}

.filter-label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.filter-count {
    flex-shrink: 0;
    padding: 0.05rem 0.4rem;
    border-radius: 12px;
    background: var(--app-background);
    font-size: 0.72rem;
    font-variant-numeric: tabular-nums;
    color: var(--app-text-secondary);
}

.filter-more {
    color: var(--app-text-dim);
    font-size: 0.78rem;
}
</style>
