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

const drag = (type: string, files: File[] | null) => {
    const e = new Event(type, { bubbles: true, cancelable: true }) as Event & {
        dataTransfer: unknown
    }
    e.dataTransfer = files ? { types: ['Files'], files } : { types: ['text/plain'], files: [] }
    return e
}

describe('TorrentDropzone', () => {
    afterEach(() => vi.clearAllMocks())

    it('shows an overlay for file drags only', async () => {
        const w = mountIt()
        w.element.dispatchEvent(drag('dragenter', null))
        await w.vm.$nextTick()
        expect(w.find('.overlay').exists()).toBe(false)
        w.element.dispatchEvent(drag('dragenter', []))
        await w.vm.$nextTick()
        expect(w.find('.overlay').exists()).toBe(true)
        w.element.dispatchEvent(drag('dragleave', []))
        await w.vm.$nextTick()
        expect(w.find('.overlay').exists()).toBe(false)
    })

    it('emits the torrent files and warns about the rest', async () => {
        const w = mountIt()
        const t = new File(['x'], 'a.torrent')
        w.element.dispatchEvent(drag('drop', [t, new File(['y'], 'b.txt')]))
        expect(w.emitted('drop')).toEqual([[[t]]])
        expect(add).toHaveBeenCalledWith({
            severity: 'warn',
            summary: 'Not a torrent file: b.txt',
            life: 5000
        })
    })

    it('does not open the dialog when no torrent file is left', () => {
        const w = mountIt()
        w.element.dispatchEvent(drag('drop', [new File(['y'], 'b.txt')]))
        expect(w.emitted('drop')).toBeUndefined()
        expect(add).toHaveBeenCalledTimes(1)
    })

    // Chrome on Linux can start a drag from a file manager with an empty types list.
    const emptyDrag = (type: string) => {
        const e = new Event(type, { bubbles: true, cancelable: true }) as Event & {
            dataTransfer: unknown
        }
        e.dataTransfer = { types: [], files: [] }
        return e
    }

    it('prevents a dragover with an empty types list on its own', () => {
        const w = mountIt()
        const over = emptyDrag('dragover')
        w.element.dispatchEvent(over)
        expect(over.defaultPrevented).toBe(true)
    })

    it('does not prevent a text dragover', () => {
        const w = mountIt()
        const over = drag('dragover', null)
        w.element.dispatchEvent(over)
        expect(over.defaultPrevented).toBe(false)
    })

    it('shows the overlay for a drag with an empty types list', async () => {
        const w = mountIt()
        w.element.dispatchEvent(emptyDrag('dragenter'))
        w.element.dispatchEvent(emptyDrag('dragover'))
        await w.vm.$nextTick()
        expect(w.find('.overlay').exists()).toBe(true)
        w.element.dispatchEvent(emptyDrag('dragleave'))
        await w.vm.$nextTick()
        expect(w.find('.overlay').exists()).toBe(false)
    })

    it('warns when a drop arrives without its file', async () => {
        const w = mountIt()
        w.element.dispatchEvent(emptyDrag('dragenter'))
        const drop = emptyDrag('drop')
        w.element.dispatchEvent(drop)
        await w.vm.$nextTick()
        expect(drop.defaultPrevented).toBe(true)
        expect(w.find('.overlay').exists()).toBe(false)
        expect(w.emitted('drop')).toBeUndefined()
        expect(add).toHaveBeenCalledWith({
            severity: 'warn',
            summary:
                'The browser passed no file. Drag it out of the window and back in, then drop it.',
            life: 5000
        })
        expect(add).toHaveBeenCalledTimes(1)
    })

    it('ignores drops without files', () => {
        const w = mountIt()
        w.element.dispatchEvent(drag('drop', null))
        expect(w.emitted('drop')).toBeUndefined()
        expect(add).not.toHaveBeenCalled()
    })
})
