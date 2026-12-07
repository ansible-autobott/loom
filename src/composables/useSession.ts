import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useToast } from 'primevue/usetoast'
import { getSession, setSession } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import type { SessionSetArgs } from '@/lib/types'
import { queryKeys } from './queryKeys'

// Shared by the reader below and useServerPolling, the only observer that polls.
export function sessionQueryOptions() {
    return {
        queryKey: queryKeys.session,
        queryFn: () => getSession()
    }
}

export function useSession() {
    return useQuery({
        ...sessionQueryOptions(),
        // A reader: it fetches only when there is no data yet; useServerPolling polls.
        refetchInterval: false,
        staleTime: Infinity
    })
}

export function useSetSession() {
    const qc = useQueryClient()
    const toast = useToast()
    return useMutation({
        mutationFn: (args: SessionSetArgs) => setSession(args),
        // Refetched even after a failure, so controls fall back to what the daemon really has.
        onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.session }),
        onError: (err: unknown) => {
            toast.add({ severity: 'error', summary: errorMessage(err), life: 5000 })
        }
    })
}
