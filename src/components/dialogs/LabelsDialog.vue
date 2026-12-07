<script setup lang="ts">
import { computed, ref } from 'vue'
import AutoComplete, { type AutoCompleteCompleteEvent } from 'primevue/autocomplete'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import { useTorrentActions } from '@/composables/useTorrentActions'
import { countBy } from '@/lib/filters'
import type { Torrent } from '@/lib/types'

// `selected` is what the labels apply to; `all` is the loaded list, which the suggestions come from.
const props = defineProps<{ selected: Torrent[]; all: Torrent[] }>()
const emit = defineEmits<{ close: [] }>()

const { setLabels } = useTorrentActions()

const labelsOf = (t: Torrent) => t.labels ?? []

// Starts with the labels every selected torrent has.
const common = computed(() => {
    const [first, ...rest] = props.selected
    if (!first) return []
    return labelsOf(first).filter((l) => rest.every((t) => labelsOf(t).includes(l)))
})
// Saving replaces each torrent's labels, so a label only some had is dropped.
const differ = computed(() =>
    props.selected.some((t) => new Set(labelsOf(t)).size !== common.value.length)
)

const labels = ref<string[]>([...common.value])
const known = computed(() => countBy(props.all).labels.map(([l]) => l))
const shown = ref<string[]>([])

// The typed text is tracked from the input events, not read back from the DOM.
const typed = ref('')

function complete(e: AutoCompleteCompleteEvent) {
    typed.value = e.query
    const q = e.query.trim().toLowerCase()
    shown.value = known.value.filter(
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

function save() {
    setLabels.mutate({ ids: props.selected.map((t) => t.id), labels: labels.value })
    emit('close')
}
</script>

<template>
    <Dialog
        visible
        modal
        class="loom-dialog"
        header="Set labels"
        :style="{ width: '30rem' }"
        :breakpoints="{ '768px': '100vw' }"
        @update:visible="emit('close')"
    >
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
        <p v-if="differ" class="note">
            The selected torrents have different labels. Saving replaces the labels of every one of
            them with this list.
        </p>
        <template #footer>
            <Button label="Cancel" severity="secondary" text @click="emit('close')" />
            <Button label="Save" @click="save" />
        </template>
    </Dialog>
</template>

<style scoped lang="scss">
.note {
    margin: 0.75rem 0 0;
    color: var(--app-text-dim);
    font-size: 0.85rem;
}
</style>
