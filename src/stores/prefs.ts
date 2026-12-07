import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { BUILTIN_DEFAULTS, sanitizePrefs, type UiPrefs } from '@/lib/config'

const STORAGE_KEY = 'loom-prefs'

function readLocal(): Partial<UiPrefs> {
    try {
        return sanitizePrefs(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'))
    } catch {
        return {}
    }
}

// Storage can be full or blocked; the in-memory value still applies for this session.
function persist(local: Partial<UiPrefs> | null) {
    try {
        if (local) localStorage.setItem(STORAGE_KEY, JSON.stringify(local))
        else localStorage.removeItem(STORAGE_KEY)
    } catch {
        // ignored on purpose
    }
}

export const usePrefsStore = defineStore('prefs', () => {
    const server = ref<Partial<UiPrefs>>({})
    const local = ref<Partial<UiPrefs>>({})

    // Per key, the highest layer that defines it wins (columns is replaced whole).
    const prefs = computed<UiPrefs>(() => ({
        ...BUILTIN_DEFAULTS,
        ...server.value,
        ...local.value
    }))

    function init(serverDefaults: Partial<UiPrefs>) {
        server.value = serverDefaults
        local.value = readLocal()
    }

    function set<K extends keyof UiPrefs>(key: K, value: UiPrefs[K]) {
        local.value = { ...local.value, [key]: value }
        persist(local.value)
    }

    function reset() {
        local.value = {}
        persist(null)
    }

    return { prefs, init, set, reset }
})
