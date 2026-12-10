import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import TorrentDropzone from '../TorrentDropzone.vue'

const add = vi.fn()
vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add }) }))

const mountIt = () =>
    mount(TorrentDropzone, {
        slots: { default: '<p>table</p>' },
        global: { plugins: [PrimeVue, ToastService] }
    })

const drag = (type: string, types: string[], files: File[]) => {
    const e = new Event(type, { bubbles: true, cancelable: true }) as Event & {
        dataTransfer: unknown
    }
    e.dataTransfer = { types, files }
    return e
}

const FILES = ['Files']
const TEXT = ['text/plain']
// Chrome on Linux can start a drag from a file manager with an empty types list.
const NONE: string[] = []

const NO_FILE_TOAST = {
    severity: 'warn',
    summary: 'The browser passed no file. Drag it out of the window and back in, then drop it.',
    life: 5000
}

describe('TorrentDropzone', () => {
    afterEach(() => vi.clearAllMocks())

    it('shows an overlay for file drags only', async () => {
        const w = mountIt()
        w.element.dispatchEvent(drag('dragenter', TEXT, []))
        await w.vm.$nextTick()
        expect(w.find('.overlay').exists()).toBe(false)
        w.element.dispatchEvent(drag('dragenter', FILES, []))
        await w.vm.$nextTick()
        expect(w.find('.overlay').exists()).toBe(true)
        w.element.dispatchEvent(drag('dragleave', FILES, []))
        await w.vm.$nextTick()
        expect(w.find('.overlay').exists()).toBe(false)
    })

    it('emits the torrent files and warns about the rest', async () => {
        const w = mountIt()
        const t = new File(['x'], 'a.torrent')
        w.element.dispatchEvent(drag('drop', FILES, [t, new File(['y'], 'b.txt')]))
        expect(w.emitted('drop')).toEqual([[[t]]])
        expect(add).toHaveBeenCalledWith({
            severity: 'warn',
            summary: 'Not a torrent file: b.txt',
            life: 5000
        })
    })

    it('does not open the dialog when no torrent file is left', () => {
        const w = mountIt()
        w.element.dispatchEvent(drag('drop', FILES, [new File(['y'], 'b.txt')]))
        expect(w.emitted('drop')).toBeUndefined()
        expect(add).toHaveBeenCalledTimes(1)
    })

    it('prevents a dragover with an empty types list on its own', () => {
        const w = mountIt()
        const over = drag('dragover', NONE, [])
        w.element.dispatchEvent(over)
        expect(over.defaultPrevented).toBe(true)
    })

    it('does not prevent a text dragover', () => {
        const w = mountIt()
        const over = drag('dragover', TEXT, [])
        w.element.dispatchEvent(over)
        expect(over.defaultPrevented).toBe(false)
    })

    it('shows the overlay for a drag with an empty types list', async () => {
        const w = mountIt()
        w.element.dispatchEvent(drag('dragenter', NONE, []))
        w.element.dispatchEvent(drag('dragover', NONE, []))
        await w.vm.$nextTick()
        expect(w.find('.overlay').exists()).toBe(true)
        w.element.dispatchEvent(drag('dragleave', NONE, []))
        await w.vm.$nextTick()
        expect(w.find('.overlay').exists()).toBe(false)
    })

    it('warns when a drop arrives without its file', async () => {
        const w = mountIt()
        w.element.dispatchEvent(drag('dragenter', NONE, []))
        await w.vm.$nextTick()
        expect(w.find('.overlay').exists()).toBe(true)
        const drop = drag('drop', NONE, [])
        w.element.dispatchEvent(drop)
        await w.vm.$nextTick()
        expect(drop.defaultPrevented).toBe(true)
        expect(w.find('.overlay').exists()).toBe(false)
        expect(w.emitted('drop')).toBeUndefined()
        expect(add).toHaveBeenCalledWith(NO_FILE_TOAST)
        expect(add).toHaveBeenCalledTimes(1)
    })

    it('warns when a Files drop arrives with an empty files list', () => {
        const w = mountIt()
        const drop = drag('drop', FILES, [])
        w.element.dispatchEvent(drop)
        expect(drop.defaultPrevented).toBe(true)
        expect(w.emitted('drop')).toBeUndefined()
        expect(add).toHaveBeenCalledWith(NO_FILE_TOAST)
        expect(add).toHaveBeenCalledTimes(1)
    })

    it('ignores drops without files', () => {
        const w = mountIt()
        w.element.dispatchEvent(drag('drop', TEXT, []))
        expect(w.emitted('drop')).toBeUndefined()
        expect(add).not.toHaveBeenCalled()
    })
})
