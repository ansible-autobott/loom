<script setup lang="ts">
import Button from 'primevue/button'

// The Save and Reset of a section: Save needs a change and no invalid field.
defineProps<{ dirty: boolean; valid: boolean; saving?: boolean }>()
defineEmits<{ save: []; reset: [] }>()
</script>

<template>
    <div class="settings-actions">
        <Button
            label="Save"
            :disabled="!dirty || !valid"
            :loading="saving"
            @click="$emit('save')"
        />
        <Button
            label="Reset"
            severity="secondary"
            text
            :disabled="!dirty"
            @click="$emit('reset')"
        />
    </div>
</template>

<style scoped>
.settings-actions {
    display: flex;
    gap: 0.5rem;
    margin-top: 1rem;
}
</style>
