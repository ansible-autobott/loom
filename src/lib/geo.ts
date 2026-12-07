import { onScopeDispose, shallowRef, watch, type Ref } from 'vue'
import { usePrefsStore } from '@/stores/prefs'

export interface Country {
    code: string
    name: string
}

const ENDPOINT = 'https://get.geojs.io/v1/ip/country.json'
const BATCH = 50

// IPs the service answered for.
const cache = new Map<string, Country>()
// IPs already sent, answered or not, so an outage or an unanswered IP is not re-sent every poll.
const attempted = new Set<string>()

export const resetCountryCache = () => {
    cache.clear()
    attempted.clear()
}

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
    fetchFn: typeof fetch = (...a) => fetch(...a),
    shouldContinue: () => boolean = () => true
): Promise<Map<string, Country>> {
    const unknown = [...new Set(ips)].filter((ip) => !attempted.has(ip))
    for (let i = 0; i < unknown.length; i += BATCH) {
        if (!shouldContinue()) break
        const batch = unknown.slice(i, i + BATCH)
        for (const ip of batch) attempted.add(ip)
        await fetchBatch(batch, fetchFn)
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
    let stopped = false
    onScopeDispose(() => (stopped = true))

    const snapshot = () => {
        const out = new Map<string, Country>()
        for (const ip of ips.value) {
            const c = cache.get(ip)
            if (c) out.set(ip, c)
        }
        return out
    }

    async function run() {
        if (stopped) return
        if (!prefs.prefs.peerCountryLookup) {
            countries.value = new Map()
            return
        }
        // One request at a time. A failed request is not retried until the IPs change again.
        if (busy) {
            again = true
            return
        }
        const missing = ips.value.filter((ip) => !attempted.has(ip))
        if (missing.length) {
            busy = true
            await lookupCountries(
                missing,
                undefined,
                () => !stopped && prefs.prefs.peerCountryLookup
            )
            busy = false
        }
        countries.value = snapshot()
        if (again) {
            again = false
            void run()
        }
    }

    // The caller's array is new on every poll; only a change of content should re-run.
    watch([() => [...ips.value].sort().join(','), () => prefs.prefs.peerCountryLookup], run, {
        immediate: true
    })
    return { countries }
}
