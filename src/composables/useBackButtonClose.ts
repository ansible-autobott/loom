import { onBeforeUnmount, watch, type Ref } from 'vue'

// Make the device Back button close a modal instead of leaving the page, by mirroring "open" with
// one throwaway same-URL history entry. Adapted from codex, cut to one level and no route guard
// (loom's dialogs are modal, so no route change happens behind one).
//
// The entry is pushed on opening only (never inside a popstate handler, where pushState is
// unreliable). Back pops it and we call `close`. When the UI closes on its own (the X, Escape,
// the mask), we pop the surplus entry with history.back() and swallow its popstate.
// `enabled` gates it (mobile only; on desktop Back navigates normally).
export function useBackButtonClose(open: Ref<boolean>, close: () => void, enabled: Ref<boolean>) {
    let owned = false
    // A history.back() of our own, whose popstate must be ignored.
    let selfPops = 0

    function onPopState() {
        if (selfPops > 0) {
            selfPops--
            return
        }
        if (!owned) return
        owned = false
        close()
    }

    function reconcile(isOpen: boolean) {
        if (!enabled.value) return
        if (isOpen && !owned) {
            history.pushState({ __backClose: true }, '')
            owned = true
        } else if (!isOpen && owned) {
            owned = false
            selfPops++
            history.back()
        }
    }

    watch(open, reconcile, { immediate: true })

    window.addEventListener('popstate', onPopState)
    onBeforeUnmount(() => {
        window.removeEventListener('popstate', onPopState)
        // The dialog is unmounted to close it, so its entry is still ours to pop.
        if (owned) history.back()
    })
}
