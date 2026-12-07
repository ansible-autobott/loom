<script setup lang="ts">
import { computed } from 'vue'
import RailSection from '@/components/shell/RailSection.vue'
import type { Counts } from '@/lib/filters'
import type { Priority } from '@/lib/types'
import { useListViewStore } from '@/stores/listView'
import FilterList from './FilterList.vue'

// The rail's Priority section; counts come over the whole list, as Status's do.
const props = defineProps<{ counts: Counts }>()

const listView = useListViewStore()

const items = computed(() => [
    { key: 'all', label: 'All', icon: 'pi pi-list', count: props.counts.status.all },
    { key: '1', label: 'High', icon: 'pi pi-angle-double-up', count: props.counts.priority[1] },
    { key: '0', label: 'Normal', icon: 'pi pi-minus', count: props.counts.priority[0] },
    { key: '-1', label: 'Low', icon: 'pi pi-angle-double-down', count: props.counts.priority[-1] }
])

const active = computed(() => String(listView.filters.priority ?? 'all'))

function select(key: string) {
    listView.setFilter('priority', key === 'all' ? null : (Number(key) as Priority))
}
</script>

<template>
    <RailSection title="Priority" storage-key="priority">
        <FilterList :items="items" :active="active" @select="select" />
    </RailSection>
</template>
