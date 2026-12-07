import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { BUILTIN_DEFAULTS, completeColumns, type ColumnPref, type UiPrefs } from '@/lib/config'
import { COLUMNS } from '@/lib/columns'

const STORAGE_KEY = 'loom-prefs'
const KEYS = Object.keys(BUILTIN_DEFAULTS) as (keyof UiPrefs)[]
const COLUMN_IDS = new Set<string>(COLUMNS.map((c) => c.id))

function readLocal(): Partial<UiPrefs> {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
        if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
        const out: Record<string, unknown> = {}
        for (const k of KEYS) if (k in raw) out[k] = raw[k]
        if (Array.isArray(out.columns)) {
            out.columns = completeColumns(
                out.columns.filter(
                    (c): c is ColumnPref =>
                        typeof c === 'object' && c !== null && COLUMN_IDS.has(c.id)
                )
            )
        } else {
            delete out.columns
        }
        return out as Partial<UiPrefs>
    } catch {
        return {}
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
        localStorage.setItem(STORAGE_KEY, JSON.stringify(local.value))
    }

    function reset() {
        local.value = {}
        localStorage.removeItem(STORAGE_KEY)
    }

    return { prefs, init, set, reset }
})
