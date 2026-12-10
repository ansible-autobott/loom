import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { useColumnResize } from '@/composables/useColumnResize'
import type { ColumnId } from '@/lib/columns'
import { COLUMN_WIDTH_MIN, type ColumnPref } from '@/lib/config'
import { usePrefsStore } from '@/stores/prefs'

// Name, a hidden column, ETA and Ratio, as the prefs store them.
const STORED: ColumnPref[] = [
    { id: 'name', width: 300, enabled: true },
    { id: 'hash', width: 100, enabled: false },
    { id: 'eta', width: 100, enabled: true },
    { id: 'ratio', width: 80, enabled: true }
]
const ENABLED = STORED.filter((c) => c.enabled)

function pointer(type: string, clientX: number, init: PointerEventInit = {}) {
    return new PointerEvent(type, { pointerId: 1, button: 0, clientX, ...init })
}

// A header cell drawn `drawn` px wide, with a resize handle in it. The handle captures the pointer:
// jsdom has no pointer capture, so the calls are recorded.
function headerCell(drawn: number) {
    const table = document.createElement('table')
    const row = table.createTHead().insertRow()
    const th = document.createElement('th')
    Object.defineProperty(th, 'offsetWidth', { value: drawn })
    const handle = document.createElement('span')
    th.appendChild(handle)
    row.appendChild(th)
    document.body.appendChild(table)
    const captured = new Set<number>()
    const setPointerCapture = vi.fn((id: number) => void captured.add(id))
    Object.assign(handle, {
        setPointerCapture,
        hasPointerCapture: (id: number) => captured.has(id),
        releasePointerCapture: (id: number) => void captured.delete(id)
    })
    return { handle, setPointerCapture }
}

function setup(enabled: readonly { id: ColumnId }[] = ENABLED) {
    const scope = effectScope()
    const resize = scope.run(() => useColumnResize(() => enabled))!
    // The pointerdown reaches the composable through the handle's own listener, as the header
    // binds it, so the event's currentTarget is the handle.
    function press(id: ColumnId, drawn: number, x: number, init: PointerEventInit = {}) {
        const cell = headerCell(drawn)
        cell.handle.addEventListener('pointerdown', (e) => resize.start(id, e as PointerEvent), {
            once: true
        })
        cell.handle.dispatchEvent(pointer('pointerdown', x, init))
        const send = (type: string, clientX: number, more: PointerEventInit = {}) =>
            cell.handle.dispatchEvent(pointer(type, clientX, more))
        return { ...cell, send }
    }
    return { resize, scope, press }
}

const widths = () => usePrefsStore().prefs.columns.map((c) => [c.id, c.width])

describe('useColumnResize', () => {
    beforeEach(() => {
        localStorage.clear()
        setActivePinia(createPinia())
        usePrefsStore().set('columns', STORED)
    })
    afterEach(() => {
        document.body.innerHTML = ''
    })

    it('captures the pointer on the handle and follows it with a live width', () => {
        const { resize, press } = setup()
        const set = vi.spyOn(usePrefsStore(), 'set')
        const { send, setPointerCapture } = press('eta', 100, 500)
        expect(setPointerCapture).toHaveBeenCalledWith(1)
        expect(resize.live.value).toEqual({ id: 'eta', width: 100 })

        send('pointermove', 530)
        expect(resize.live.value).toEqual({ id: 'eta', width: 130 })
        send('pointermove', 460)
        expect(resize.live.value).toEqual({ id: 'eta', width: 60 })
        // Nothing is stored before the release.
        expect(set).not.toHaveBeenCalled()
    })

    it('draws a column no narrower than the narrowest width while dragged', () => {
        const { resize, press } = setup()
        press('eta', 100, 500).send('pointermove', 300)
        expect(resize.live.value).toEqual({ id: 'eta', width: COLUMN_WIDTH_MIN })
    })

    it('stores the dragged width once, on release, and drops the live width', () => {
        const { resize, press } = setup()
        const set = vi.spyOn(usePrefsStore(), 'set')
        const { send } = press('eta', 100, 500)
        send('pointermove', 520)
        send('pointerup', 540)
        expect(set).toHaveBeenCalledTimes(1)
        expect(widths()).toEqual([
            ['name', 300],
            ['hash', 100],
            ['eta', 140],
            ['ratio', 80]
        ])
        expect(resize.live.value).toBeNull()
    })

    it('stores within the limits', () => {
        const { press } = setup()
        press('eta', 100, 500).send('pointerup', 400)
        expect(widths()[2]).toEqual(['eta', COLUMN_WIDTH_MIN])
    })

    // LOOM-97: the filling Name keeps the width it was dropped at, and stops filling.
    it('stops a dragged filling Name filling', () => {
        const { press } = setup()
        press('name', 900, 900).send('pointerup', 800)
        expect(widths()[0]).toEqual(['name', 800])
        expect(usePrefsStore().prefs.nameFills).toBe(false)
    })

    // A click on the handle, or a drag back to where it began.
    it.each([
        ['a column', 'eta', 100],
        ['the filling Name', 'name', 900]
    ] as const)('stores nothing after a drag of 0 of %s', (_, id, drawn) => {
        const { resize, press } = setup()
        const set = vi.spyOn(usePrefsStore(), 'set')
        const { send } = press(id, drawn, 500)
        send('pointermove', 560)
        send('pointerup', 500)
        expect(set).not.toHaveBeenCalled()
        expect(resize.live.value).toBeNull()
    })

    // LOOM-77: a stretched last column is not widened.
    it('stores nothing when the rules keep the stored width', () => {
        usePrefsStore().set('nameFills', false)
        const { press } = setup()
        const set = vi.spyOn(usePrefsStore(), 'set')
        press('ratio', 600, 500).send('pointerup', 550)
        expect(set).not.toHaveBeenCalled()
    })

    it('stores nothing for a column the prefs no longer hold', () => {
        const { resize, press } = setup()
        const { send } = press('eta', 100, 500)
        usePrefsStore().set(
            'columns',
            STORED.filter((c) => c.id !== 'eta')
        )
        const set = vi.spyOn(usePrefsStore(), 'set')
        send('pointerup', 550)
        expect(set).not.toHaveBeenCalled()
        expect(resize.live.value).toBeNull()
    })

    it.each(['pointercancel', 'lostpointercapture'])(
        'drops the drag on %s, storing nothing',
        (type) => {
            const { resize, press } = setup()
            const set = vi.spyOn(usePrefsStore(), 'set')
            const { send } = press('eta', 100, 500)
            send('pointermove', 550)
            send(type, 550)
            expect(resize.live.value).toBeNull()
            send('pointermove', 600)
            send('pointerup', 600)
            expect(resize.live.value).toBeNull()
            expect(set).not.toHaveBeenCalled()
        }
    )

    it('follows the pointer that came down, not another one', () => {
        const { resize, press } = setup()
        const { send } = press('eta', 100, 500)
        send('pointermove', 600, { pointerId: 2 })
        send('pointerup', 600, { pointerId: 2 })
        expect(resize.live.value).toEqual({ id: 'eta', width: 100 })
        send('pointerup', 520)
        expect(widths()[2]).toEqual(['eta', 120])
    })

    it('starts no drag with another button than the main one', () => {
        const { resize, press } = setup()
        const { setPointerCapture } = press('eta', 100, 500, { button: 2 })
        expect(setPointerCapture).not.toHaveBeenCalled()
        expect(resize.live.value).toBeNull()
    })

    it('drops a drag left running when another starts', () => {
        const { resize, press } = setup()
        const first = press('eta', 100, 500)
        press('ratio', 80, 700)
        expect(resize.live.value).toEqual({ id: 'ratio', width: 80 })
        first.send('pointerup', 600)
        expect(widths()[2]).toEqual(['eta', 100])
        expect(resize.live.value).toEqual({ id: 'ratio', width: 80 })
    })

    it('drops the drag on cancel, and on the end of its scope, releasing the pointer', () => {
        const { resize, press, scope } = setup()
        const first = press('eta', 100, 500)
        resize.cancel()
        expect(resize.live.value).toBeNull()
        expect(first.handle.hasPointerCapture(1)).toBe(false)

        const second = press('eta', 100, 500)
        second.send('pointermove', 550)
        scope.stop()
        expect(resize.live.value).toBeNull()
        expect(second.handle.hasPointerCapture(1)).toBe(false)
        second.send('pointerup', 550)
        expect(widths()[2]).toEqual(['eta', 100])
    })

    // The handle holds the pointer, so the drag needs no listener on the document or the window,
    // and leaves none on the handle.
    it('listens on the handle alone, and only during the drag', () => {
        const onDocument = vi.spyOn(document, 'addEventListener')
        const onWindow = vi.spyOn(window, 'addEventListener')
        const { press } = setup()
        const { handle, send } = press('eta', 100, 500)
        const added = vi.spyOn(handle, 'addEventListener')
        const removed = vi.spyOn(handle, 'removeEventListener')
        send('pointermove', 520)
        send('pointerup', 520)
        expect(onDocument).not.toHaveBeenCalled()
        expect(onWindow).not.toHaveBeenCalled()
        expect(added).not.toHaveBeenCalled()
        expect(removed.mock.calls.map(([type]) => type).sort()).toEqual([
            'lostpointercapture',
            'pointercancel',
            'pointermove',
            'pointerup'
        ])
    })
})
