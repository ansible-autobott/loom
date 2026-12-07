import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, nextTick, ref } from 'vue'
import { flagEmoji, lookupCountries, resetCountryCache, useCountries } from '../geo'
import { usePrefsStore } from '@/stores/prefs'

const reply = (body: unknown) =>
    vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(body) })

beforeEach(() => {
    resetCountryCache()
    setActivePinia(createPinia())
})

describe('lookupCountries', () => {
    it('batches unknown IPs and caches them', async () => {
        const f = reply([
            { ip: '1.1.1.1', country: 'AU', name: 'Australia' },
            { ip: '2001:db8::1', country: 'DE', name: 'Germany' }
        ])
        const first = await lookupCountries(['1.1.1.1', '2001:db8::1'], f)
        expect(first.get('1.1.1.1')).toEqual({ code: 'AU', name: 'Australia' })
        expect(f).toHaveBeenCalledTimes(1)
        expect(f.mock.calls[0][0]).toBe(
            `https://get.geojs.io/v1/ip/country.json?ip=${encodeURIComponent('1.1.1.1,2001:db8::1')}`
        )
        const second = await lookupCountries(['1.1.1.1', '2001:db8::1'], f)
        expect(f).toHaveBeenCalledTimes(1)
        expect(second.get('2001:db8::1')?.code).toBe('DE')
    })

    it('accepts a single object and skips entries without a country', async () => {
        const f = reply({ ip: '1.1.1.1', country: 'AU', name: 'Australia' })
        expect((await lookupCountries(['1.1.1.1'], f)).size).toBe(1)
        const g = reply([{ ip: '9.9.9.9', name: 'nowhere' }])
        expect((await lookupCountries(['9.9.9.9'], g)).size).toBe(0)
    })

    it('asks only for IPs that are not cached', async () => {
        const f = reply([{ ip: '1.1.1.1', country: 'AU', name: 'Australia' }])
        await lookupCountries(['1.1.1.1'], f)
        const g = reply([{ ip: '8.8.8.8', country: 'US', name: 'United States' }])
        const out = await lookupCountries(['1.1.1.1', '8.8.8.8'], g)
        expect(g.mock.calls[0][0]).toContain(encodeURIComponent('8.8.8.8'))
        expect(g.mock.calls[0][0]).not.toContain('1.1.1.1')
        expect(out.size).toBe(2)
    })

    it('splits into requests of at most 50 IPs', async () => {
        const ips = Array.from({ length: 120 }, (_, i) => `10.0.0.${i}`)
        const f = reply([])
        await lookupCountries(ips, f)
        expect(f).toHaveBeenCalledTimes(3)
    })

    it('returns an empty map on network failure and does not re-ask', async () => {
        const bad = vi.fn().mockRejectedValue(new Error('offline'))
        expect((await lookupCountries(['1.1.1.1'], bad)).size).toBe(0)
        const good = reply([{ ip: '1.1.1.1', country: 'AU', name: 'Australia' }])
        expect((await lookupCountries(['1.1.1.1'], good)).size).toBe(0)
        expect(good).not.toHaveBeenCalled()
    })

    it('returns an empty map on a bad response', async () => {
        const bad = vi.fn().mockResolvedValue({ ok: false, json: () => Promise.resolve([]) })
        expect((await lookupCountries(['1.1.1.1'], bad)).size).toBe(0)
    })
})

describe('flagEmoji', () => {
    it('builds regional indicator characters', () => {
        expect(flagEmoji('au')).toBe('\u{1F1E6}\u{1F1FA}')
    })
})

function harness(ips: ReturnType<typeof ref<string[]>>, f: typeof fetch) {
    vi.stubGlobal('fetch', f)
    let result!: ReturnType<typeof useCountries>
    const wrapper = mount(
        defineComponent({
            setup() {
                result = useCountries(ips as never)
                return () => null
            }
        })
    )
    return { ...result, wrapper }
}

describe('useCountries', () => {
    it('does not call geojs when the setting is off', async () => {
        const f = reply([])
        const ips = ref(['1.1.1.1'])
        harness(ips, f as never)
        ips.value = ['1.1.1.1', '2.2.2.2']
        await flushPromises()
        expect(f).not.toHaveBeenCalled()
    })

    it('looks up when on and rechecks IPs that appear during a request', async () => {
        usePrefsStore().set('peerCountryLookup', true)
        let release!: () => void
        const f = vi
            .fn()
            .mockImplementationOnce(
                () =>
                    new Promise((res) => {
                        release = () =>
                            res({
                                ok: true,
                                json: () =>
                                    Promise.resolve([
                                        { ip: '1.1.1.1', country: 'AU', name: 'Australia' }
                                    ])
                            })
                    })
            )
            .mockResolvedValue({
                ok: true,
                json: () => Promise.resolve([{ ip: '2.2.2.2', country: 'FR', name: 'France' }])
            })
        const ips = ref(['1.1.1.1'])
        const { countries } = harness(ips, f as never)
        await flushPromises()
        expect(f).toHaveBeenCalledTimes(1)
        ips.value = ['1.1.1.1', '2.2.2.2']
        await nextTick()
        expect(f).toHaveBeenCalledTimes(1)
        release()
        await flushPromises()
        expect(f).toHaveBeenCalledTimes(2)
        expect(countries.value.get('1.1.1.1')?.code).toBe('AU')
        expect(countries.value.get('2.2.2.2')?.code).toBe('FR')
    })

    it('does not resend after a failure when the same IPs come as a new array', async () => {
        usePrefsStore().set('peerCountryLookup', true)
        const f = vi.fn().mockRejectedValue(new Error('offline'))
        const ips = ref(['1.1.1.1'])
        harness(ips, f as never)
        await flushPromises()
        ips.value = ['1.1.1.1']
        await flushPromises()
        expect(f).toHaveBeenCalledTimes(1)
    })

    it('stops sending batches once the setting is switched off', async () => {
        const prefs = usePrefsStore()
        prefs.set('peerCountryLookup', true)
        const f = vi.fn().mockImplementation(async () => {
            prefs.set('peerCountryLookup', false)
            return { ok: true, json: () => Promise.resolve([]) }
        })
        harness(ref(Array.from({ length: 60 }, (_, i) => `10.0.0.${i}`)), f as never)
        await flushPromises()
        expect(f).toHaveBeenCalledTimes(1)
    })

    it('sends nothing more after unmount', async () => {
        usePrefsStore().set('peerCountryLookup', true)
        let release!: () => void
        const f = vi.fn().mockImplementationOnce(
            () =>
                new Promise((res) => {
                    release = () => res({ ok: true, json: () => Promise.resolve([]) })
                })
        )
        const ips = ref(['1.1.1.1'])
        const { wrapper } = harness(ips, f as never)
        ips.value = ['1.1.1.1', '2.2.2.2']
        await nextTick()
        wrapper.unmount()
        release()
        await flushPromises()
        expect(f).toHaveBeenCalledTimes(1)
    })
})
