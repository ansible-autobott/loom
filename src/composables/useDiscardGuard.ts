// A form's guard against losing what was typed into it, copied from codex (its
// composables/useDiscardGuard.ts). While `dirty` says there is something not saved, leaving the
// route (a link, Back, the settings sidebar) asks first, and so does a move to another route that
// keeps the view when `onUpdate` is set; closing or reloading the tab has the browser ask
// (beforeunload). The question is PrimeVue's confirm dialog (App.vue mounts it), and closing it
// keeps the changes, as "Keep editing" does.
// It differs from codex's on purpose: a second question settles the first (LOOM-69).
import { onBeforeUnmount, watch } from 'vue'
import {
    isNavigationFailure,
    NavigationFailureType,
    onBeforeRouteLeave,
    onBeforeRouteUpdate,
    useRouter,
    type RouteLocationNormalized
} from 'vue-router'
import { useConfirm } from 'primevue/useconfirm'

// What the dialog says: its header and message, and the labels of the button that discards and
// of the one that keeps the changes.
export interface DiscardPrompt {
    header: string
    message: string
    discard?: string
    keep?: string
}

export interface DiscardGuardOptions {
    // What a route leave asks.
    prompt: DiscardPrompt
    // Guard a move to another route that keeps this view too (another page in the same view);
    // a function tells which moves are leaves (not a new address of the same page, say).
    onUpdate?: boolean | ((to: RouteLocationNormalized, from: RouteLocationNormalized) => boolean)
    // Whether closing or reloading the tab asks, while `dirty` holds (all of it by default): a
    // form whose changes go out by themselves as the tab closes (a keepalive write) need not ask.
    unloadDirty?: () => boolean
}

// Settles the question the dialog shows now, if any. There is one confirm dialog (App.vue's) for
// every guard, and a new question replaces the one it shows without settling it: a second guarded
// navigation while it asks (Back, say) would leave the first hanging. So asking again settles the
// open question first (LOOM-69), and so does a navigation that lands while it asks (LOOM-92).
// A guard's question settles as true, not as kept: vue-router has a newer navigation pending, so
// it cancels this one at its next check and the navigation never completes. A guard's false would
// abort it instead, and an aborted Back or Forward has vue-router move the browser's history back,
// while the newer navigation still runs: the address would no longer match the page.
let settleOpen: (() => void) | null = null

export function useDiscardGuard(dirty: () => boolean, options: DiscardGuardOptions) {
    const confirm = useConfirm()

    // Asks `prompt`; resolves true when the person discards (or a newer question takes the dialog
    // over, or a navigation lands), false when they keep the changes.
    function ask(prompt: DiscardPrompt): Promise<boolean> {
        settleOpen?.()
        return new Promise((resolve) => {
            const settle = () => answer(true)
            const answer = (discard: boolean) => {
                if (settleOpen === settle) settleOpen = null
                resolve(discard)
            }
            settleOpen = settle
            confirm.require({
                header: prompt.header,
                message: prompt.message,
                icon: 'pi pi-exclamation-triangle',
                rejectProps: {
                    label: prompt.keep ?? 'Keep editing',
                    severity: 'secondary',
                    outlined: true
                },
                acceptProps: { label: prompt.discard ?? 'Discard', severity: 'danger' },
                accept: () => answer(true),
                reject: () => answer(false),
                onHide: () => answer(false)
            })
        })
    }

    const guard = () => !dirty() || ask(options.prompt)
    onBeforeRouteLeave(guard)
    // A move onto the address already shown (a Forward that undoes a Back, say) leaves nothing, so
    // it does not ask (LOOM-92).
    const onUpdate = options.onUpdate
    if (onUpdate)
        onBeforeRouteUpdate((to, from) => {
            if (to.fullPath === from.fullPath) return true
            if (typeof onUpdate === 'function' && !onUpdate(to, from)) return true
            return guard()
        })

    // Keeps the browser's history on this page when a navigation is kept (LOOM-92). For an aborted
    // Back or Forward vue-router moves the history back by the last popstate's step only: after two
    // Backs, it lands one entry short and the address no longer matches the page. For an aborted
    // push it does not move the history at all, though a Back still waiting may have left it off
    // the page. So the page's history position is kept, and the rest of the way is moved too,
    // without a navigation: at once after a push, and after a Back or Forward once vue-router's own
    // move has landed (its popstate, which vue-router's listener, added first, has already read).
    // Two history.go calls in one task are not reliable in browsers, so this waits for vue-router's
    // move instead of replacing it. A memory history has no positions.
    const router = useRouter()
    const history = router.options.history
    const position = () => {
        const at = history.state.position
        return typeof at === 'number' ? at : null
    }
    let pagePosition = position()
    let realigning = false
    const stopRealigning = () => {
        realigning = false
        window.removeEventListener('popstate', realign)
    }
    function realign() {
        stopRealigning()
        const at = position()
        if (at !== null && pagePosition !== null && at !== pagePosition)
            history.go(pagePosition - at, false)
    }
    const stopAfterEach = router.afterEach((to, _from, failure) => {
        if (!failure) {
            pagePosition = position()
            // A question still open asks about a navigation this one has overtaken (a Forward
            // back onto the page while a Back asks, say): it can never complete, so the question
            // goes, settled as a newer question would settle it.
            if (settleOpen) {
                settleOpen()
                confirm.close()
            }
            return
        }
        if (realigning || !isNavigationFailure(failure, NavigationFailureType.aborted)) return
        // A Back or Forward has already moved the address to where it was going; a push has not.
        if (history.location !== to.fullPath) {
            realign()
            return
        }
        realigning = true
        window.addEventListener('popstate', realign)
    })
    // vue-router hands the person's own Back or Forward to its listeners (this one runs after
    // vue-router's, before the popstate reaches realign), but not its own move: a realign still
    // waiting is not for this popstate, and must not take it.
    const stopListening = history.listen(stopRealigning)
    onBeforeUnmount(() => {
        stopAfterEach()
        stopListening()
        stopRealigning()
    })

    // The browser's own question; it asks only for a listener that cancels the event (setting
    // returnValue is what older browsers look for). This form's own listener, so another form's
    // does not take it away. Listened for only while there is something to lose: a page with a
    // beforeunload listener is kept out of the browser's back/forward cache.
    const askBeforeUnload = (event: BeforeUnloadEvent) => {
        if (options.unloadDirty && !options.unloadDirty()) return
        event.preventDefault()
        event.returnValue = ''
    }
    watch(
        dirty,
        (on) => {
            if (on) window.addEventListener('beforeunload', askBeforeUnload)
            else window.removeEventListener('beforeunload', askBeforeUnload)
        },
        { immediate: true }
    )
    onBeforeUnmount(() => window.removeEventListener('beforeunload', askBeforeUnload))
}
