<script setup lang="ts">
// The whole page when the daemon is older than loom supports: loom makes no other calls then.
defineProps<{ version: string | null }>()
</script>

<template>
    <main class="unsupported">
        <div class="unsupported-card">
            <i class="pi pi-ban unsupported-icon" aria-hidden="true" />
            <h1>Unsupported Transmission version</h1>
            <p>
                Loom needs Transmission 4.1 or later. This daemon reports RPC version
                {{ version ?? 'unknown' }}.
            </p>
        </div>
    </main>
</template>

<style scoped lang="scss">
.unsupported {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100vh;
    height: 100dvh;
    padding: 1rem;
    background: var(--app-background);
}

.unsupported-card {
    max-width: 32rem;
    padding: 2rem;
    border: 1px solid var(--app-border);
    border-radius: var(--app-radius-lg);
    background: var(--app-surface);
    box-shadow: var(--app-shadow);
    text-align: center;

    h1 {
        margin: 0.75rem 0 0.5rem;
        font-family: var(--app-font-display);
        font-size: 1.25rem;
        color: var(--app-text-primary);
    }

    p {
        margin: 0;
        color: var(--app-text-secondary);
        line-height: 1.5;
    }
}

.unsupported-icon {
    font-size: 2rem;
    color: var(--app-danger);
}
</style>
