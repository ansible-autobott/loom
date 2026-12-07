<script setup lang="ts">
import { computed } from 'vue'
import { errorMessage } from '@/lib/errors'

// Shown while the daemon does not answer. It blocks nothing: the list keeps its last data and the
// polls keep retrying, and the banner goes on the next success. It says why: a wrong password or
// a proxy's page is not a lost connection.
const props = defineProps<{ error: unknown }>()

const reason = computed(() =>
    props.error ? errorMessage(props.error) : 'Lost connection to Transmission.'
)
</script>

<template>
    <div class="connection-banner" role="status">
        <i class="pi pi-exclamation-triangle" aria-hidden="true" />
        <span>{{ reason }} Retrying…</span>
    </div>
</template>

<style scoped lang="scss">
.connection-banner {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding: 0.4rem 1rem;
    background: var(--app-danger-soft);
    color: var(--app-danger);
    font-size: 0.85rem;
    font-weight: 500;
}
</style>
