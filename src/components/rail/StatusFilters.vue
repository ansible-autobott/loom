<script setup lang="ts">
import { computed } from 'vue'
import RailSection from '@/components/shell/RailSection.vue'
import { STATUS_FILTERS, type StatusFilter } from '@/lib/torrentStatus'
import { useListViewStore } from '@/stores/listView'
import FilterList from './FilterList.vue'

// The rail's Status section. The counts come from the view, taken over the whole list, so a
// status keeps its count while another filter narrows the table.
const props = defineProps<{ counts: Record<StatusFilter, number> }>()

const listView = useListViewStore()

const LOOK: Record<StatusFilter, { label: string; icon: string }> = {
    all: { label: 'All', icon: 'pi pi-list' },
    active: { label: 'Active', icon: 'pi pi-bolt' },
    downloading: { label: 'Downloading', icon: 'pi pi-download' },
    complete: { label: 'Complete', icon: 'pi pi-check-circle' },
    stopped: { label: 'Stopped', icon: 'pi pi-pause-circle' },
    checking: { label: 'Checking', icon: 'pi pi-sync' },
    seeding: { label: 'Seeding', icon: 'pi pi-upload' },
    error: { label: 'Error', icon: 'pi pi-exclamation-triangle' }
}

const items = computed(() =>
    STATUS_FILTERS.map((key) => ({ key, ...LOOK[key], count: props.counts[key] }))
)

function select(key: string) {
    listView.setFilter('status', key as StatusFilter)
}
</script>

<template>
    <RailSection title="Status" storage-key="status">
        <FilterList :items="items" :active="listView.filters.status" @select="select" />
    </RailSection>
</template>
