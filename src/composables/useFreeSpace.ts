import { computed, type Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { getFreeSpace } from '@/lib/api'
import { queryKeys } from './queryKeys'

export function useFreeSpace(path: Ref<string | undefined>, enabled: Ref<boolean>) {
    return useQuery({
        queryKey: computed(() => queryKeys.freeSpace(path.value)),
        // enabled guarantees a path, so the assertion below holds whenever the query runs.
        queryFn: () => getFreeSpace(path.value!),
        enabled: computed(() => enabled.value && !!path.value),
        refetchInterval: 60_000
    })
}
