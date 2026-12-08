<script setup lang="ts">
import { computed } from 'vue'
import Dialog from 'primevue/dialog'
import { useBackButtonClose } from '@/composables/useBackButtonClose'
import { useBreakpoints } from '@/composables/useBreakpoints'
import type { TorrentId } from '@/lib/types'
import TorrentDetail from './TorrentDetail.vue'

const props = defineProps<{ id: TorrentId | null }>()
const emit = defineEmits<{ close: [] }>()

const { isMobile } = useBreakpoints()

// The dialog is mounted only while open, so it is open for as long as it exists.
useBackButtonClose(
    computed(() => true),
    () => emit('close'),
    isMobile
)
</script>

<template>
    <Dialog
        visible
        modal
        close-on-escape
        header="Torrent details"
        class="loom-dialog"
        :style="{ width: '48rem' }"
        :breakpoints="{ '768px': '100vw' }"
        @update:visible="emit('close')"
    >
        <TorrentDetail v-if="props.id !== null" :id="props.id" />
    </Dialog>
</template>
