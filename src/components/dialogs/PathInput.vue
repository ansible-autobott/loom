<script setup lang="ts">
import { ref } from 'vue'
import AutoComplete, { type AutoCompleteCompleteEvent } from 'primevue/autocomplete'

// A path field that offers known directories as the user types; any other path is still accepted.
const props = defineProps<{ suggestions: string[] }>()
const model = defineModel<string>({ required: true })

const shown = ref<string[]>([])

function complete(e: AutoCompleteCompleteEvent) {
    shown.value = props.suggestions.filter((s) => s.startsWith(e.query))
}
</script>

<template>
    <AutoComplete
        v-model="model"
        :suggestions="shown"
        :min-length="0"
        dropdown
        dropdown-mode="blank"
        fluid
        @complete="complete"
    />
</template>
