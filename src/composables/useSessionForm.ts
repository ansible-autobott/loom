import { computed, reactive, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, type RouteLocationNormalized } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { diffSession } from '@/lib/sessionForm'
import type { Session } from '@/lib/types'
import { useUiStore } from '@/stores/ui'
import { useDiscardGuard } from './useDiscardGuard'
import { useSession, useSetSession } from './useSession'

// A draft of some session keys for a settings form. While nothing is edited it follows the
// daemon; once the user has changed a value, a refetch leaves the draft alone until they save or
// reset. The draft lives in the component, so leaving the form drops it: while it holds a change,
// leaving asks first, and so does a switch to another section (a move within the same route).
// A leave while Save runs waits for it: it goes on once the Save succeeds, and asks if it fails.
export function useSessionForm(keys: (keyof Session)[]) {
    const { data: session } = useSession()
    const setSession = useSetSession()
    const toast = useToast()
    const draft = reactive<Partial<Session>>({})
    // The session the draft was last copied from: edits are measured against it, not against a
    // newer session that arrived while the user was typing.
    const baseline = shallowRef<Session | null>(null)

    // Copies `from`'s values of `only` into `to`. Arrays are copied, so no two hold the same one.
    function copyKeys(
        to: Partial<Session>,
        from: Partial<Session>,
        only: readonly (keyof Session)[]
    ) {
        const target = to as Record<string, unknown>
        for (const k of only) {
            const v = from[k]
            target[k] = Array.isArray(v) ? [...v] : v
        }
    }

    function copyFromSession() {
        const s = session.value
        if (!s) return
        baseline.value = s
        copyKeys(draft, s, keys)
    }

    const changes = computed(() => (baseline.value ? diffSession(baseline.value, draft) : {}))
    const dirty = computed(() => Object.keys(changes.value).length > 0)

    // The Save in flight. A leave or a section switch waits for it before the discard guard asks:
    // the draft stays dirty until the refetch after the Save, so asking then would offer to drop
    // what is being saved. These guards run before the discard guard's, as vue-router runs a
    // component's guards in the order they were added.
    // While one waits, the ui store holds where it goes, so the link that leads there (a sidebar row,
    // the top bar's way back) can show it is busy (LOOM-81). A later navigation takes the mark over; the last to finish clears it.
    let pendingSave: Promise<void> | null = null
    const ui = useUiStore()
    const awaitSave = async (to: RouteLocationNormalized) => {
        if (!pendingSave) return
        ui.setNavAwaitingSave(to.path)
        try {
            await pendingSave
        } finally {
            if (ui.navAwaitingSave === to.path) ui.setNavAwaitingSave(null)
        }
    }
    onBeforeRouteLeave(awaitSave)
    onBeforeRouteUpdate(awaitSave)

    useDiscardGuard(() => dirty.value, {
        prompt: {
            header: 'Discard changes',
            message: 'Your changes to these settings are not saved. Discard them?'
        },
        onUpdate: true
    })

    // While a Save runs, persist() decides what the draft takes from the refetch after it: the
    // user may have typed every sent value back meanwhile, which leaves the draft clean but is
    // still their edit to keep (LOOM-84).
    watch(
        session,
        () => {
            if (!dirty.value && !pendingSave) copyFromSession()
        },
        { immediate: true }
    )

    async function save() {
        if (!dirty.value) return
        const run = persist()
        pendingSave = run
        try {
            await run
        } finally {
            if (pendingSave === run) pendingSave = null
        }
    }

    // The inputs stay live while the Save runs (LOOM-84). Once it succeeds the draft follows the
    // daemon again, except the values the user changed meanwhile: they stay, still to be saved.
    async function persist() {
        const sent: Partial<Session> = {}
        copyKeys(sent, draft, keys)
        try {
            // Resolves after the session was refetched (the mutation's onSettled awaits it).
            await setSession.mutateAsync(changes.value)
        } catch {
            // useSetSession already toasted; the draft keeps the user's values. A clean draft
            // follows the daemon again, as the session watcher skipped the refetch.
            if (!dirty.value) copyFromSession()
            return
        }
        const typedMeanwhile = diffSession(sent, draft)
        copyFromSession()
        copyKeys(draft, typedMeanwhile, Object.keys(typedMeanwhile) as (keyof Session)[])
        toast.add({ severity: 'success', summary: 'Settings saved', life: 3000 })
    }

    // Drops the draft's changes. Not while a Save runs (SettingsActions disables Reset then): the
    // Save would end with the old values left as an unsaved edit (LOOM-84).
    function reset() {
        if (pendingSave) return
        copyFromSession()
    }

    return {
        draft,
        dirty,
        save,
        reset,
        saving: computed(() => setSession.isPending.value)
    }
}
