<script setup lang="ts">
import { ref } from 'vue'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Dialog from 'primevue/dialog'
import { useTorrentActions } from '@/composables/useTorrentActions'
import type { TorrentId } from '@/lib/types'

const props = defineProps<{ ids: TorrentId[] }>()
const emit = defineEmits<{ close: [] }>()

const { remove } = useTorrentActions()
const deleteLocalData = ref(false)

// The mutation reports its own failure, so the dialog does not wait for it.
function confirm() {
    remove.mutate({ ids: props.ids, deleteLocalData: deleteLocalData.value })
    emit('close')
}
</script>

<template>
    <Dialog
        visible
        modal
        class="loom-dialog"
        header="Remove torrents"
        :style="{ width: '28rem' }"
        :breakpoints="{ '768px': '100vw' }"
        @update:visible="emit('close')"
    >
        <p>Remove {{ ids.length }} torrent(s) from Transmission?</p>
        <div class="field">
            <Checkbox v-model="deleteLocalData" input-id="remove-data" binary />
            <label for="remove-data">Delete local data</label>
        </div>
        <template #footer>
            <Button label="Cancel" severity="secondary" text @click="emit('close')" />
            <Button label="Remove" severity="danger" @click="confirm" />
        </template>
    </Dialog>
</template>

<style scoped lang="scss">
.field {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-top: 1rem;
}
</style>
