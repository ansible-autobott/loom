import { shallowRef, watch, type Ref } from 'vue'
import { usePrefsStore } from '@/stores/prefs'

export interface Country {
    code: string
    name: string
}

const ENDPOINT = 'https://get.geojs.io/v1/ip/country.json'
const BATCH = 50

// IPs the service answered for. Failures and unknown IPs are not stored, so they can be retried.
const cache = new Map<string, Country>()

export const resetCountryCache = () => cache.clear()

interface GeoEntry {
    ip?: string
    country?: string
    name?: string
}

async function fetchBatch(ips: string[], fetchFn: typeof fetch) {
    try {
        const res = await fetchFn(`${ENDPOINT}?ip=${encodeURIComponent(ips.join(','))}`)
        if (!res.ok) return
        const body: unknown = await res.json()
        const entries = (Array.isArray(body) ? body : [body]) as GeoEntry[]
        for (const e of entries) {
            if (
                e &&
                typeof e.ip === 'string' &&
                typeof e.country === 'string' &&
                /^[A-Za-z]{2}$/.test(e.country)
            ) {
                cache.set(e.ip, { code: e.country.toUpperCase(), name: e.name ?? e.country })
            }
        }
    } catch {
        // Offline or blocked: the flags simply stay off.
    }
}

export async function lookupCountries(
    ips: string[],
    fetchFn: typeof fetch = (...a) => fetch(...a)
): Promise<Map<string, Country>> {
    const unknown = [...new Set(ips)].filter((ip) => !cache.has(ip))
    for (let i = 0; i < unknown.length; i += BATCH) {
        await fetchBatch(unknown.slice(i, i + BATCH), fetchFn)
    }
    const out = new Map<string, Country>()
    for (const ip of ips) {
        const c = cache.get(ip)
        if (c) out.set(ip, c)
    }
    return out
}

// Regional indicator symbols: "AU" becomes the Australian flag, with no image or CDN involved.
export const flagEmoji = (code: string): string =>
    [...code.toUpperCase()].map((ch) => String.fromCodePoint(0x1f1a5 + ch.charCodeAt(0))).join('')

export function useCountries(ips: Ref<string[]>) {
    const prefs = usePrefsStore()
    const countries = shallowRef(new Map<string, Country>())
    let busy = false
    let again = false

    const snapshot = () => {
        const out = new Map<string, Country>()
        for (const ip of ips.value) {
            const c = cache.get(ip)
            if (c) out.set(ip, c)
        }
        return out
    }

    async function run() {
        if (!prefs.prefs.peerCountryLookup) {
            countries.value = new Map()
            return
        }
        // One request at a time. A failed request is not retried until the IPs change again.
        if (busy) {
            again = true
            return
        }
        const missing = ips.value.filter((ip) => !cache.has(ip))
        if (missing.length) {
            busy = true
            await lookupCountries(missing)
            busy = false
        }
        countries.value = snapshot()
        if (again) {
            again = false
            void run()
        }
    }

    watch([ips, () => prefs.prefs.peerCountryLookup], run, { immediate: true })
    return { countries }
}
