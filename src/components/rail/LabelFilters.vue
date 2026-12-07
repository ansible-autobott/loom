<script setup lang="ts">
import { computed } from 'vue'
import RailSection from '@/components/shell/RailSection.vue'
import { ALL_KEY, UNLABELED, type Counts } from '@/lib/filters'
import { useListViewStore } from '@/stores/listView'
import FilterList from './FilterList.vue'

// The rail's Labels section. The counts arrive sorted by count, then name.
const props = defineProps<{ counts: Counts }>()

const listView = useListViewStore()

const pinned = computed(() => [{ key: ALL_KEY, label: 'All', count: props.counts.status.all }])

const items = computed(() => [
    ...props.counts.labels.map(([label, count]) => ({ key: label, label, count })),
    { key: UNLABELED, label: 'Unlabeled', count: props.counts.unlabeled }
])

function select(key: string) {
    listView.setFilter('label', key === ALL_KEY ? null : key)
}
</script>

<template>
    <RailSection title="Labels" storage-key="labels">
        <FilterList
            :items="items"
            :pinned="pinned"
            :active="listView.filters.label ?? ALL_KEY"
            :limit="3"
            @select="select"
        />
    </RailSection>
</template>
