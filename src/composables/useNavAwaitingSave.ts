import { useUiStore } from '@/stores/ui'

// A link a navigation waits on while a settings Save runs (useSessionForm) shows it: busy, with a
// spinner in place of its icon until the Save settles (LOOM-81). The settings sidebar's rows and the
// top bar's way back to the torrents (TorrentsLink) draw their link's state from these, by its path.
export function useNavAwaitingSave() {
    const ui = useUiStore()
    const waiting = (path: string) => ui.navAwaitingSave === path
    // The link's aria-busy: absent unless the navigation waits on it.
    const busy = (path: string) => (waiting(path) ? 'true' : undefined)
    // The link's icon: the spinner while the navigation waits on it, its own otherwise.
    const icon = (path: string, own: string) => (waiting(path) ? 'pi pi-spinner pi-spin' : own)
    return { busy, icon }
}
