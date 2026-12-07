import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import type { Component } from 'vue'
import { TorrentStatus, type Torrent } from '@/lib/types'
import { usePrefsStore } from '@/stores/prefs'
import RemoveDialog from '../RemoveDialog.vue'
import LabelsDialog from '../LabelsDialog.vue'
import LocationDialog from '../LocationDialog.vue'
import PathInput from '../PathInput.vue'

const mocks = vi.hoisted(() => ({
    removeTorrents: vi.fn(),
    setTorrents: vi.fn(),
    setLocation: vi.fn()
}))

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    removeTorrents: mocks.removeTorrents,
    setTorrents: mocks.setTorrents,
    setLocation: mocks.setLocation
}))

const T = (id: number, extra: Partial<Torrent> = {}): Torrent => ({
    id,
    name: `t${id}`,
    status: TorrentStatus.Seed,
    ...extra
})

const mounted: VueWrapper[] = []

function mountIt(component: Component, props: Record<string, unknown>, commonPaths: string[] = []) {
    const pinia = createPinia()
    const wrapper = mount(component, {
        props,
        attachTo: document.body,
        global: {
            plugins: [
                pinia,
                PrimeVue,
                ToastService,
                [VueQueryPlugin, { queryClient: new QueryClient() }]
            ]
        }
    })
    mounted.push(wrapper)
    usePrefsStore().set('commonPaths', commonPaths)
    return wrapper
}

const byText = (sel: string, text: string) =>
    Array.from(document.querySelectorAll<HTMLElement>(sel)).find((e) =>
        e.textContent?.includes(text)
    )!

describe('dialogs', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.removeTorrents.mockResolvedValue(undefined)
        mocks.setTorrents.mockResolvedValue(undefined)
        mocks.setLocation.mockResolvedValue(undefined)
    })
    afterEach(() => {
        mounted.splice(0).forEach((w) => w.unmount())
        document.body.innerHTML = ''
    })

    it('removes and keeps local data by default', async () => {
        const wrapper = mountIt(RemoveDialog, { ids: [1, 2] })
        await flushPromises()
        byText('button', 'Remove').click()
        await flushPromises()
        expect(mocks.removeTorrents).toHaveBeenCalledWith([1, 2], false)
        expect(wrapper.emitted('close')).toHaveLength(1)
    })

    it('removes with delete_local_data when checked', async () => {
        mountIt(RemoveDialog, { ids: [1] })
        await flushPromises()
        document.querySelector<HTMLInputElement>('input[type=checkbox]')!.click()
        await flushPromises()
        byText('button', 'Remove').click()
        await flushPromises()
        expect(mocks.removeTorrents).toHaveBeenCalledWith([1], true)
    })

    it('prefills labels shared by the whole selection', async () => {
        const selected = [T(1, { labels: ['a', 'b'] }), T(2, { labels: ['a'] })]
        mountIt(LabelsDialog, { selected, all: selected })
        await flushPromises()
        const chips = Array.from(document.querySelectorAll('.p-autocomplete-chip')).map((e) =>
            e.textContent?.trim()
        )
        expect(chips).toEqual(['a'])
        expect(document.body.textContent).toContain('replaces')
        byText('button', 'Save').click()
        await flushPromises()
        expect(mocks.setTorrents).toHaveBeenCalledWith([1, 2], { labels: ['a'] })
    })

    it('shows no note when labels agree', async () => {
        const selected = [T(1, { labels: ['a'] }), T(2, { labels: ['a'] })]
        mountIt(LabelsDialog, { selected, all: selected })
        await flushPromises()
        expect(document.body.textContent).not.toContain('replaces')
    })

    describe('LabelsDialog free text', () => {
        const selected = [T(1, { labels: ['a'] })]
        const all = [...selected, T(2, { labels: ['alpha', 'beta'] })]

        async function typeText(text: string) {
            const input = document.querySelector<HTMLInputElement>('.p-autocomplete input')!
            input.focus()
            input.value = text
            input.dispatchEvent(new Event('input', { bubbles: true }))
            await flushPromises()
            return input
        }
        const enter = (el: Element, init: KeyboardEventInit = {}) =>
            el.dispatchEvent(
                new KeyboardEvent('keydown', {
                    key: 'Enter',
                    code: 'Enter',
                    bubbles: true,
                    cancelable: true,
                    ...init
                })
            )
        const chips = () =>
            Array.from(document.querySelectorAll('.p-autocomplete-chip')).map((e) =>
                e.textContent?.trim()
            )

        it('adds typed text on Enter', async () => {
            mountIt(LabelsDialog, { selected, all })
            await flushPromises()
            const input = await typeText('zzz')
            enter(input)
            await flushPromises()
            await flushPromises()
            expect(chips()).toEqual(['a', 'zzz'])
        })

        it('adds only the highlighted suggestion on Enter', async () => {
            mountIt(LabelsDialog, { selected, all })
            await flushPromises()
            const input = await typeText('al')
            // The suggestions arrive after the AutoComplete's typing delay.
            await vi.waitFor(() =>
                expect(
                    document.querySelectorAll('li.p-autocomplete-option').length
                ).toBeGreaterThan(0)
            )
            input.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true })
            )
            await flushPromises()
            enter(input)
            await flushPromises()
            expect(chips()).toEqual(['a', 'alpha'])
        })

        it('adds nothing on Enter during IME composition', async () => {
            mountIt(LabelsDialog, { selected, all })
            await flushPromises()
            const input = await typeText('zzz')
            enter(input, { isComposing: true })
            await flushPromises()
            expect(chips()).toEqual(['a'])
        })

        it('saves typed text not yet confirmed with Enter', async () => {
            mountIt(LabelsDialog, { selected, all })
            await flushPromises()
            await typeText('zzz')
            byText('button', 'Save').click()
            await flushPromises()
            expect(mocks.setTorrents).toHaveBeenCalledWith([1], { labels: ['a', 'zzz'] })
        })

        it('does not save the typed part of a suggestion that was picked', async () => {
            mountIt(LabelsDialog, { selected, all })
            await flushPromises()
            await typeText('al')
            await vi.waitFor(() =>
                expect(
                    document.querySelectorAll('li.p-autocomplete-option').length
                ).toBeGreaterThan(0)
            )
            byText('li.p-autocomplete-option', 'alpha').dispatchEvent(
                new MouseEvent('click', { bubbles: true })
            )
            await flushPromises()
            expect(chips()).toEqual(['a', 'alpha'])
            byText('button', 'Save').click()
            await flushPromises()
            expect(mocks.setTorrents).toHaveBeenCalledWith([1], { labels: ['a', 'alpha'] })
        })

        it('does not throw on Enter from a chip list', async () => {
            mountIt(LabelsDialog, { selected, all })
            await flushPromises()
            const list = document.querySelector('ul.p-autocomplete-input-multiple')!
            expect(() => enter(list)).not.toThrow()
            expect(chips()).toEqual(['a'])
        })
    })

    it('moves data by default', async () => {
        const selected = [T(1, { download_dir: '/d/one' }), T(2, { download_dir: '/d/two' })]
        const wrapper = mountIt(LocationDialog, { selected, all: selected })
        await flushPromises()
        expect(document.querySelector<HTMLInputElement>('input[type=text]')!.value).toBe('/d/one')
        byText('button', 'Apply').click()
        await flushPromises()
        expect(mocks.setLocation).toHaveBeenCalledWith([1, 2], '/d/one', true)
        expect(wrapper.emitted('close')).toHaveLength(1)
    })

    it('sets the location without moving when data is already there', async () => {
        const selected = [T(1, { download_dir: '/d/one' })]
        mountIt(LocationDialog, { selected, all: selected })
        await flushPromises()
        byText('label', 'Data is already there').click()
        await flushPromises()
        byText('button', 'Apply').click()
        await flushPromises()
        expect(mocks.setLocation).toHaveBeenCalledWith([1], '/d/one', false)
    })

    it('suggests common paths and known download dirs', async () => {
        const selected = [T(1, { download_dir: '/d/one' })]
        const all = [...selected, T(2, { download_dir: '/d/one' }), T(3, { download_dir: '/x' })]
        const wrapper = mountIt(LocationDialog, { selected, all }, ['/common', '/d/one'])
        await flushPromises()
        expect(wrapper.findComponent(PathInput).props('suggestions')).toEqual([
            '/common',
            '/d/one',
            '/x'
        ])
    })

    it('filters PathInput suggestions by prefix, case-sensitively', async () => {
        mountIt(PathInput, { modelValue: '', suggestions: ['/Data/a', '/data/b', '/other'] })
        const input = document.querySelector<HTMLInputElement>('input')!
        input.value = '/data'
        input.dispatchEvent(new Event('input'))
        await vi.waitFor(() => expect(document.querySelectorAll('li[role=option]')).toHaveLength(1))
        expect(document.querySelector('li[role=option]')!.textContent).toContain('/data/b')
    })
})
