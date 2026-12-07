<script setup lang="ts">
import { ref } from 'vue'
import AutoComplete, { type AutoCompleteCompleteEvent } from 'primevue/autocomplete'

// A chip field for labels: known labels are suggested, and any typed text can become a new one.
const props = defineProps<{ suggestions: string[] }>()
const labels = defineModel<string[]>({ required: true })

const shown = ref<string[]>([])

// The typed text is tracked from the input events, not read back from the DOM.
const typed = ref('')

function complete(e: AutoCompleteCompleteEvent) {
    typed.value = e.query
    const q = e.query.trim().toLowerCase()
    shown.value = props.suggestions.filter(
        (l) => !labels.value.includes(l) && l.toLowerCase().includes(q)
    )
}

function onInput(e: Event) {
    if (e.target instanceof HTMLInputElement) typed.value = e.target.value
}

// An Enter on the text field with no suggestion highlighted adds the typed text as a new label.
// Enter on a highlighted suggestion is PrimeVue's; so is Enter during IME composition.
function onEnter(e: KeyboardEvent) {
    if (!(e.target instanceof HTMLInputElement) || e.isComposing) return
    if (e.target.getAttribute('aria-activedescendant')) return
    const text = typed.value.trim()
    if (!text) return
    if (!labels.value.includes(text)) labels.value = [...labels.value, text]
    typed.value = ''
    e.target.value = ''
    e.preventDefault()
    e.stopPropagation()
}
</script>

<template>
    <AutoComplete
        v-model="labels"
        :suggestions="shown"
        multiple
        fluid
        :min-length="0"
        placeholder="Add a label"
        @complete="complete"
        @input.capture="onInput"
        @keydown.enter.capture="onEnter"
    />
</template>
