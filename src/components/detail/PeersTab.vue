<script setup lang="ts">
import { computed } from 'vue'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import { useBreakpoints } from '@/composables/useBreakpoints'
import { flagEmoji, useCountries } from '@/lib/geo'
import { formatPercent, formatSpeed } from '@/lib/format'
import type { Peer, Torrent } from '@/lib/types'
import { usePrefsStore } from '@/stores/prefs'

const props = defineProps<{ torrent: Torrent }>()

const prefs = usePrefsStore()
const { isMobile } = useBreakpoints()

const peers = computed(() => props.torrent.peers ?? [])
const { countries } = useCountries(computed(() => peers.value.map((p) => p.address)))
// One address can be two peers, on two ports.
const peerKey = (p: Peer) => `${p.address}:${p.port}`
const country = (address: string) =>
    prefs.prefs.peerCountryLookup ? countries.value.get(address) : undefined
</script>

<template>
    <p v-if="!peers.length" class="empty">No peers connected.</p>
    <DataTable
        v-else
        :value="peers"
        :data-key="peerKey"
        size="small"
        class="peers"
        sort-field="rate_to_client"
        :sort-order="-1"
    >
        <Column field="address" header="Address" sortable>
            <template #body="{ data }">
                <span
                    v-if="country(data.address)"
                    class="flag"
                    :title="country(data.address)!.name"
                    >{{ flagEmoji(country(data.address)!.code) }}</span
                >
                <span class="addr">{{ data.address }}</span>
            </template>
        </Column>
        <Column v-if="!isMobile" field="client_name" header="Client" sortable />
        <Column field="progress" header="Progress" sortable class="num">
            <template #body="{ data }">{{ formatPercent(data.progress) }}</template>
        </Column>
        <Column field="rate_to_client" header="Down" sortable class="num">
            <template #body="{ data }">{{ formatSpeed(data.rate_to_client) }}</template>
        </Column>
        <Column field="rate_to_peer" header="Up" sortable class="num">
            <template #body="{ data }">{{ formatSpeed(data.rate_to_peer) }}</template>
        </Column>
        <Column field="is_encrypted" header="Enc.">
            <template #body="{ data }">
                <i
                    v-if="data.is_encrypted"
                    class="pi pi-lock"
                    role="img"
                    title="Encrypted"
                    aria-label="Encrypted"
                />
            </template>
        </Column>
        <Column v-if="!isMobile" field="flag_str" header="Flags" />
    </DataTable>
</template>

<style scoped lang="scss">
.empty {
    padding: 1rem 0;
    text-align: center;
    color: var(--app-text-dim);
    font-size: 0.85rem;
}

.peers {
    font-size: 0.85rem;
}

.flag {
    margin-right: 0.4rem;
}

.num {
    white-space: nowrap;
}
</style>
