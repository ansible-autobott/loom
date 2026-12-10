import { vi } from 'vitest'

/**
 * What jsdom lacks for the torrent grid (TorrentGrid): a laid-out scroller, Element.scrollTo and
 * pointer capture. Shared by the specs that mount the grid, directly or through TorrentTable.
 */

/**
 * Gives the grid's scroller (`.tt-scroller`) a size. jsdom lays nothing out, and the virtualizer
 * reads the scroller's size from clientWidth and clientHeight, and its scroll range from
 * scrollHeight, which `scrollHeight` reports as the test needs it. Every other element keeps
 * jsdom's zeros. It also adds the Element.scrollTo jsdom lacks, which the virtualizer calls on
 * mount to keep its place: it sets scrollTop and sends the scroll event. The size goes with
 * vi.restoreAllMocks(); the returned function takes scrollTo back out.
 */
export function sizeTheScroller(size: {
    width: number
    height: number
    scrollHeight: () => number
}): () => void {
    const sized = (el: Element) => el.classList.contains('tt-scroller')
    const spy = (name: 'clientWidth' | 'clientHeight' | 'scrollHeight', value: () => number) => {
        const own = Object.getOwnPropertyDescriptor(Element.prototype, name)!.get!
        vi.spyOn(Element.prototype, name, 'get').mockImplementation(function (this: Element) {
            return sized(this) ? value() : own.call(this)
        })
    }
    spy('clientWidth', () => size.width)
    spy('clientHeight', () => size.height)
    spy('scrollHeight', size.scrollHeight)

    const ownScrollTo = (Element.prototype as Partial<Element>).scrollTo
    Element.prototype.scrollTo = function (this: Element, options?: ScrollToOptions | number) {
        if (typeof options === 'object' && options.top !== undefined) this.scrollTop = options.top
        this.dispatchEvent(new Event('scroll'))
    } as Element['scrollTo']
    return () => {
        if (ownScrollTo) Element.prototype.scrollTo = ownScrollTo
        else delete (Element.prototype as Partial<Element>).scrollTo
    }
}

/**
 * Pointer capture, which jsdom lacks and a column's resize handle takes: the captured pointers are
 * kept in a set. Returns the undo.
 */
export function stubPointerCapture(): () => void {
    const captured = new Set<number>()
    Object.assign(Element.prototype, {
        setPointerCapture: (id: number) => void captured.add(id),
        hasPointerCapture: (id: number) => captured.has(id),
        releasePointerCapture: (id: number) => void captured.delete(id)
    })
    return () => {
        const proto = Element.prototype as Partial<Element>
        delete proto.setPointerCapture
        delete proto.hasPointerCapture
        delete proto.releasePointerCapture
    }
}
