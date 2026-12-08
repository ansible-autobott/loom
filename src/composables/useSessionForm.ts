import { computed, reactive, shallowRef, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { diffSession } from '@/lib/sessionForm'
import type { Session } from '@/lib/types'
import { useDiscardGuard } from './useDiscardGuard'
import { useSession, useSetSession } from './useSession'

// A draft of some session keys for a settings form. While nothing is edited it follows the
// daemon; once the user has changed a value, a refetch leaves the draft alone until they save or
// reset. The draft lives in the component, so leaving the form drops it: while it holds a change,
// leaving asks first, and so does a switch to another section (a move within the same route).
export function useSessionForm(keys: (keyof Session)[]) {
    const { data: session } = useSession()
    const setSession = useSetSession()
    const toast = useToast()
    const draft = reactive<Partial<Session>>({})
    // The session the draft was last copied from: edits are measured against it, not against a
    // newer session that arrived while the user was typing.
    const baseline = shallowRef<Session | null>(null)

    function copyFromSession() {
        const s = session.value
        if (!s) return
        baseline.value = s
        const target = draft as Record<string, unknown>
        for (const k of keys) {
            const v = s[k]
            target[k] = Array.isArray(v) ? [...v] : v
        }
    }

    const changes = computed(() => (baseline.value ? diffSession(baseline.value, draft) : {}))
    const dirty = computed(() => Object.keys(changes.value).length > 0)

    useDiscardGuard(() => dirty.value, {
        prompt: {
            header: 'Discard changes',
            message: 'Your changes to these settings are not saved. Discard them?'
        },
        onUpdate: true
    })

    watch(
        session,
        () => {
            if (!dirty.value) copyFromSession()
        },
        { immediate: true }
    )

    async function save() {
        if (!dirty.value) return
        try {
            // Resolves after the session was refetched (the mutation's onSettled awaits it).
            await setSession.mutateAsync(changes.value)
        } catch {
            return // useSetSession already toasted; the draft keeps the user's values
        }
        copyFromSession()
        toast.add({ severity: 'success', summary: 'Settings saved', life: 3000 })
    }

    return {
        draft,
        dirty,
        save,
        reset: copyFromSession,
        saving: computed(() => setSession.isPending.value)
    }
}
