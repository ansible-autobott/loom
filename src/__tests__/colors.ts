/**
 * Colours as a test reads them from the real styles (styles.ts), and their WCAG 2.x contrast.
 */

/** An sRGB colour: channels 0-255, alpha 0-1. */
export interface Rgba {
    r: number
    g: number
    b: number
    a: number
}

/** A computed colour, `rgb(…)` or `rgba(…)`, or a hex colour, `#rrggbb`. */
export function parseColor(text: string): Rgba {
    const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(text.trim())
    if (hex) {
        const [r, g, b] = hex.slice(1).map((channel) => parseInt(channel, 16)) as [
            number,
            number,
            number
        ]
        return { r, g, b, a: 1 }
    }
    const rgb = /^rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)$/.exec(
        text.trim()
    )
    if (!rgb) throw new Error(`not a colour: "${text}"`)
    const [r, g, b] = rgb.slice(1, 4).map(Number) as [number, number, number]
    return { r, g, b, a: rgb[4] === undefined ? 1 : Number(rgb[4]) }
}

/**
 * The colour a token resolves to on an element (<body> by default). jsdom gives a custom property
 * as its raw text, a var() or a hex, so the token is read through a probe element's colour, which
 * jsdom resolves. A token not declared there throws, rather than read as the inherited colour.
 */
export function tokenColor(name: string, parent: Element = document.body): Rgba {
    if (!getComputedStyle(parent).getPropertyValue(name).trim()) {
        throw new Error(`${name} is not declared`)
    }
    const probe = document.createElement('span')
    probe.style.color = `var(${name})`
    parent.appendChild(probe)
    try {
        return parseColor(getComputedStyle(probe).color)
    } finally {
        probe.remove()
    }
}

/** Layers, bottom first, painted into one opaque colour. The bottom layer must be opaque. */
export function flatten(bottom: Rgba, ...layers: Rgba[]): Rgba {
    if (bottom.a !== 1) throw new Error('the bottom layer is translucent')
    return layers.reduce(
        (under, top) => ({
            r: top.r * top.a + under.r * (1 - top.a),
            g: top.g * top.a + under.g * (1 - top.a),
            b: top.b * top.a + under.b * (1 - top.a),
            a: 1
        }),
        bottom
    )
}

// WCAG 2.x relative luminance.
function luminance({ r, g, b }: Rgba): number {
    const [lr, lg, lb] = [r, g, b].map((channel) => {
        const c = channel / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }) as [number, number, number]
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
}

/**
 * The WCAG 2.x contrast ratio of a foreground on a ground given as its layers, bottom first. A
 * translucent foreground is painted onto the ground first.
 */
export function contrast(foreground: Rgba, ground: Rgba, ...groundLayers: Rgba[]): number {
    const under = flatten(ground, ...groundLayers)
    const [a, b] = [luminance(flatten(under, foreground)), luminance(under)]
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}
