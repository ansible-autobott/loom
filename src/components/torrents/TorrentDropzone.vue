<script setup lang="ts">
import { ref } from 'vue'
import { useToast } from 'primevue/usetoast'
import { isTorrentFile } from '@/lib/addInput'

const emit = defineEmits<{ drop: [files: File[]] }>()
const toast = useToast()

const over = ref(false)
// dragenter and dragleave also fire for every child, so the overlay is kept by a depth count.
let depth = 0

// True when the drag may carry files: its types list holds "Files", or is empty. Chrome on Linux
// can start a drag from a file manager with an empty types list, and its drop may still carry no
// file. Text and link drags always carry a type, so they stay out.
const mayCarryFiles = (e: DragEvent) => {
    const types = e.dataTransfer?.types
    return types !== undefined && (types.length === 0 || types.includes('Files'))
}

function onEnter(e: DragEvent) {
    if (!mayCarryFiles(e)) return
    depth++
    over.value = true
}

function onOver(e: DragEvent) {
    // Without this the browser would open the file instead of dropping it.
    if (mayCarryFiles(e)) e.preventDefault()
}

function onLeave(e: DragEvent) {
    if (!mayCarryFiles(e)) return
    depth = Math.max(0, depth - 1)
    if (depth === 0) over.value = false
}

function onDrop(e: DragEvent) {
    if (!mayCarryFiles(e)) return
    e.preventDefault()
    depth = 0
    over.value = false
    const dropped = Array.from(e.dataTransfer?.files ?? [])
    if (dropped.length === 0) {
        // No file arrived: the types list was empty, or held "Files" with an empty files list.
        toast.add({
            severity: 'warn',
            summary:
                'The browser passed no file. Drag it out of the window and back in, then drop it.',
            life: 5000
        })
        return
    }
    const torrents = dropped.filter(isTorrentFile)
    for (const f of dropped.filter((f) => !isTorrentFile(f))) {
        toast.add({ severity: 'warn', summary: `Not a torrent file: ${f.name}`, life: 5000 })
    }
    if (torrents.length > 0) emit('drop', torrents)
}
</script>

<template>
    <div
        class="dropzone"
        @dragenter="onEnter"
        @dragover="onOver"
        @dragleave="onLeave"
        @drop="onDrop"
    >
        <slot />
        <div v-if="over" class="overlay" role="status">
            <i class="pi pi-download" aria-hidden="true" />
            <span>Drop .torrent files to add them</span>
        </div>
    </div>
</template>

<style scoped lang="scss">
// min-width: beside the detail panel, the table narrows instead of pushing the panel out.
.dropzone {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
}

.overlay {
    position: absolute;
    inset: 0;
    z-index: 10;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    border: 2px dashed var(--app-primary);
    // PrimeVue's content background follows the surface ramp, so it stays.
    background: color-mix(in srgb, var(--p-content-background) 85%, transparent);
    color: var(--app-primary);
    font-size: 1rem;
    // Lets the drop through to the zone itself.
    pointer-events: none;
}
</style>
