<script setup lang="ts">
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import RadioButton from 'primevue/radiobutton'
import { useTorrentActions } from '@/composables/useTorrentActions'
import type { Torrent } from '@/lib/types'
import { usePrefsStore } from '@/stores/prefs'
import PathInput from './PathInput.vue'

// `selected` is what moves; `all` is the loaded list, which the known download dirs come from.
const props = defineProps<{ selected: Torrent[]; all: Torrent[] }>()
const emit = defineEmits<{ close: [] }>()

const { setLocation } = useTorrentActions()
const prefsStore = usePrefsStore()

const location = ref(props.selected[0]?.download_dir ?? '')
const move = ref(true)

const suggestions = computed(() => {
    const dirs = props.all.flatMap((t) => t.download_dir ?? [])
    return [...new Set([...prefsStore.prefs.commonPaths, ...dirs])]
})

function apply() {
    const path = location.value.trim()
    if (!path) return
    setLocation.mutate({ ids: props.selected.map((t) => t.id), location: path, move: move.value })
    emit('close')
}
</script>

<template>
    <Dialog
        visible
        modal
        class="loom-dialog"
        header="Set location"
        :style="{ width: '34rem' }"
        :breakpoints="{ '768px': '100vw' }"
        @update:visible="emit('close')"
    >
        <PathInput v-model="location" :suggestions="suggestions" />
        <div class="choices">
            <div class="choice">
                <RadioButton v-model="move" input-id="loc-move" :value="true" />
                <label for="loc-move">Move data</label>
            </div>
            <div class="choice">
                <RadioButton v-model="move" input-id="loc-there" :value="false" />
                <label for="loc-there">Data is already there</label>
            </div>
        </div>
        <template #footer>
            <Button label="Cancel" severity="secondary" text @click="emit('close')" />
            <Button label="Apply" :disabled="!location.trim()" @click="apply" />
        </template>
    </Dialog>
</template>

<style scoped lang="scss">
.choices {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin-top: 1rem;
}

.choice {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}
</style>
