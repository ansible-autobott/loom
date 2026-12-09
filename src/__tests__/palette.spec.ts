import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { contrast, tokenColor } from './colors'
import { compileSheet, injectStyles } from './styles'

/**
 * The palette's rules: over the source, every --app-* token a style reads is declared in
 * main.scss, and the retired names stay gone; over the compiled main.scss, every token meets its
 * WCAG AA contrast floor on the grounds it sits on, but for the shortfalls listed.
 */

// Paths, not URLs, as in styles.ts: jsdom's own URL class breaks Node's file-URL functions.
const HERE = fileURLToPath(import.meta.url)
const SRC = resolve(dirname(HERE), '..')
const ROOT = resolve(SRC, '..')

/** Every file under a folder as [path relative to `base`, contents], this spec left out. */
function filesUnder(dir: string, base: string): [string, string][] {
    return readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name))
        .filter((path) => path !== HERE)
        .map((path) => [relative(base, path), readFileSync(path, 'utf8')])
}

/** Every file under src/ as [path relative to src/, contents], this spec left out. */
const sources = () => filesUnder(SRC, SRC)

// The tests, which name a colour or a token to check it, not to draw it.
const TEST_FILE = /(^|\/)__tests__\/|\.spec\.ts$/

/** The app's own files under src/, as sources() gives them, the tests left out. */
const appSources = () => sources().filter(([path]) => !TEST_FILE.test(path))

/** What the app is built from (src/, public/ and index.html), relative to the repository, the
 * tests left out. */
const shipped = (): [string, string][] =>
    [
        ...filesUnder(SRC, ROOT),
        ...filesUnder(join(ROOT, 'public'), ROOT),
        ['index.html', readFileSync(join(ROOT, 'index.html'), 'utf8')] as [string, string]
    ].filter(([path]) => !TEST_FILE.test(path))

const styleSources = () => sources().filter(([path]) => /\.(vue|scss)$/.test(path))

/** The token names in a text that match the pattern's first group, each once. */
function names(text: string, pattern: RegExp): Set<string> {
    return new Set(Array.from(text.matchAll(pattern), (match) => match[1]!))
}

/** The text with a block cut out: from the header the pattern matches (up to and with its `{`)
 * to the brace that closes it. The text whole when the pattern matches nothing. */
function cutBlock(text: string, header: RegExp): string {
    const match = header.exec(text)
    if (!match) return text
    let depth = 0
    for (let i = text.indexOf('{', match.index); i >= 0 && i < text.length; i++) {
        if (text[i] === '{') depth++
        else if (text[i] === '}' && --depth === 0)
            return text.slice(0, match.index) + text.slice(i + 1)
    }
    throw new Error(`no closing brace for ${match[0]}`)
}

describe('palette tokens in the source', () => {
    it('declares in main.scss every --app-* token a style reads', () => {
        const declared = names(
            readFileSync(join(SRC, 'assets/main.scss'), 'utf8'),
            /(--app-[\w-]+)\s*:/g
        )
        const undeclared = styleSources().flatMap(([path, text]) =>
            [...names(text, /var\(\s*(--app-[\w-]+)/g)]
                .filter((name) => !declared.has(name))
                .map((name) => `${path}: ${name}`)
        )
        expect(undeclared).toEqual([])
    })

    // The coral is restrained (LOOM-112): the Add button, the active Settings entry and the app
    // icon, nothing else; everything else is the primary's blue. Only the Add button, the whole of
    // it the coral call to action, may read an accent token anywhere. The Settings sidebar may read
    // one only in its active entry's block, and the rail's mixins only in the current row, which
    // draws that entry. The sidebar's other entries and group labels stay blue, main.scss declares
    // the tokens and reads none, and the rail's other rows are FilterList's too.
    it('reads the coral accent only where the design puts it', () => {
        const allowed = new Set(['components/topbar/AddButton.vue'])
        const cuts: Record<string, RegExp> = {
            'assets/_rail.scss': /@mixin\s+row-current\b[^{]*\{/,
            'components/settings/SettingsSidebar.vue': /&\.active\b[^{]*\{/
        }
        const strays = appSources()
            .filter(([path]) => !allowed.has(path))
            .map(([path, text]): [string, string] => [
                path,
                cuts[path] ? cutBlock(text, cuts[path]) : text
            ])
            .flatMap(([path, text]) =>
                [...names(text, /var\(\s*(--app-(?:on-)?accent[\w-]*)/g)].map(
                    (name) => `${path}: ${name}`
                )
            )
        expect(strays).toEqual([])
    })

    // The rail's current row is let through for the Settings entry alone: another list that took
    // it would turn coral.
    it('draws the coral current row only in the Settings sidebar', () => {
        const users = styleSources()
            .filter(([, text]) => /@include\s+(?:[\w-]+\.)?row-current\b/.test(text))
            .map(([path]) => path)
        expect(users).toEqual(['components/settings/SettingsSidebar.vue'])
    })

    // Nor is the coral written by value: every shade of the accent main.scss declares (the fill, its
    // hover and the text tone of each scope) stays there, the fill's in the app icon too. A text
    // tone or the hover is as coral as the fill, so each is held, not the fill's alone.
    it('writes no coral by value outside main.scss and the app icon', () => {
        const corals = [
            ...names(
                readFileSync(join(SRC, 'assets/main.scss'), 'utf8'),
                /--app-accent[\w-]*\s*:\s*(#[\da-f]+)/gi
            )
        ]
        expect(corals).toContain('#e1543b')
        const coral = new RegExp(corals.join('|'), 'i')
        const allowed = new Set(['src/assets/main.scss', 'public/icons/icon.svg'])
        const strays = shipped()
            .filter(([path, text]) => !allowed.has(path) && coral.test(text))
            .map(([path]) => path)
        expect(strays).toEqual([])
    })

    // The soft accent fills went with the rename: a tint of coral has no role.
    it('has no soft accent fill', () => {
        const leftovers = sources().flatMap(([path, text]) =>
            [...names(text, /(--app-accent-soft[\w-]*)/g)].map((name) => `${path}: ${name}`)
        )
        expect(leftovers).toEqual([])
    })

    // One palette is left: the theme classes and the data colours nothing read went with the
    // theme choice.
    it('has no theme class or data colour left from the theme choice', () => {
        const leftovers = sources().flatMap(([path, text]) =>
            [...names(text, /(--app-data-[\w-]*|theme-(?:glacier|amber|moss|iris|rose))/g)].map(
                (name) => `${path}: ${name}`
            )
        )
        expect(leftovers).toEqual([])
    })

    // PrimeVue's primary and its red ramp are the preset's, not the app's palette: a style of the
    // app's own takes the --app-* token for the role (--app-primary, --app-danger-text).
    it("takes no PrimeVue primary or red token in the app's own styles", () => {
        const strays = styleSources().flatMap(([path, text]) =>
            [...names(text, /(--p-primary-color|--p-red-[\w-]+)/g)].map(
                (name) => `${path}: ${name}`
            )
        )
        expect(strays).toEqual([])
    })

    it('leaves the stored theme out of the pre-paint script', () => {
        const indexHtml = readFileSync(resolve(SRC, '..', 'index.html'), 'utf8')
        expect(indexHtml).not.toContain('loom-theme')
    })
})

// WCAG AA: 4.5:1 for text; 3:1 for icons, control edges, focus rings and the tones of a bar.
const TEXT = 4.5
const GRAPHIC = 3

// The grounds a token sits on, each as its layers, bottom first: a translucent fill is painted
// onto what it covers.
const GROUNDS = {
    bg: ['--app-background'],
    sf: ['--app-surface'],
    rs: ['--app-surface-raised'],
    hov: ['--app-surface', '--app-hover'],
    hovS: ['--app-surface', '--app-hover-strong'],
    // The empty part of a progress bar.
    track: ['--app-border'],
    // The active row of the Settings sidebar and the rail.
    act: ['--app-background', '--app-primary-soft'],
    selected: ['--app-selected-bg'],
    // The Add button's coral fill, at rest and under the pointer.
    accent: ['--app-accent'],
    'accent-hover': ['--app-accent-hover'],
    'primary-soft on rs': ['--app-surface-raised', '--app-primary-soft'],
    'danger-soft on bg': ['--app-background', '--app-danger-soft'],
    'danger-soft on rs': ['--app-surface-raised', '--app-danger-soft'],
    'success-soft on sf': ['--app-surface', '--app-success-soft'],
    'success-soft on bg': ['--app-background', '--app-success-soft'],
    // The frame's hovers sit on its background, not on a surface.
    'hov on bg': ['--app-background', '--app-hover'],
    'hovS on bg': ['--app-background', '--app-hover-strong']
} as const satisfies Record<string, readonly string[]>

type Ground = keyof typeof GROUNDS

const PLAIN: Ground[] = ['bg', 'sf', 'rs', 'hov']

// Each token, its floor, and the grounds it is held to: the design's token tables (LOOM-112).
const FLOORS: [token: string, floor: number, grounds: Ground[]][] = [
    ['--app-text-primary', TEXT, PLAIN],
    ['--app-text-secondary', TEXT, PLAIN],
    ['--app-text-dim', TEXT, [...PLAIN, 'act']],
    ['--app-text-dim', GRAPHIC, ['track']],
    ['--app-dim-text', TEXT, PLAIN],
    ['--app-dim-text', GRAPHIC, ['track']],
    ['--app-primary', TEXT, [...PLAIN, 'act']],
    ['--app-primary', GRAPHIC, ['track']],
    ['--app-primary-hover', TEXT, [...PLAIN, 'act', 'primary-soft on rs']],
    ['--app-primary-text', TEXT, [...PLAIN, 'act']],
    ['--app-on-selected', TEXT, ['selected']],
    // The active Settings entry's bar and icon, on the page beside the settings.
    ['--app-accent-text', TEXT, [...PLAIN, 'act']],
    ['--app-on-accent', TEXT, ['accent', 'accent-hover']],
    ['--app-danger', TEXT, [...PLAIN, 'danger-soft on bg', 'danger-soft on rs']],
    ['--app-danger', GRAPHIC, ['track']],
    ['--app-danger-text', TEXT, PLAIN],
    ['--app-success', TEXT, [...PLAIN, 'success-soft on sf', 'success-soft on bg']],
    ['--app-success', GRAPHIC, ['track']],
    ['--app-fav', TEXT, PLAIN],
    ['--app-fav', GRAPHIC, ['track']],
    ['--app-fav-text', TEXT, PLAIN],
    ['--app-border-strong', GRAPHIC, [...PLAIN, 'hovS']],
    ['--app-focus-ring', GRAPHIC, PLAIN]
]

// The frame (the top bar, the sidebar and the phone's rail sheet) on its own palette, the same in
// both modes: the cells of the design's frame table. The speeds are there to catch an alias the
// frame forgot to declare, which would resolve on <html> to the canvas colour.
const FRAME_FLOORS: [token: string, floor: number, grounds: Ground[]][] = [
    ['--app-text-primary', TEXT, ['bg', 'hovS on bg']],
    ['--app-text-secondary', TEXT, ['bg', 'hovS on bg']],
    ['--app-text-dim', TEXT, ['bg', 'rs', 'hovS on bg', 'act']],
    ['--app-primary', TEXT, ['bg', 'rs', 'hovS on bg', 'act']],
    ['--app-primary-hover', TEXT, ['bg']],
    // The active rail filter's label, and its count on the count's track.
    ['--app-primary-text', TEXT, ['bg', 'hovS on bg', 'act', 'track']],
    ['--speed-up', TEXT, ['bg', 'hovS on bg']],
    ['--speed-down', TEXT, ['bg', 'hovS on bg']],
    ['--app-danger', TEXT, ['bg', 'hovS on bg']],
    ['--app-success', TEXT, ['bg', 'hovS on bg']],
    // The canvas's small-text tones, the favourite and the selected row, which nothing in the frame
    // reads yet: each is the frame's own, so one the frame forgot would show here.
    ['--app-danger-text', TEXT, ['bg', 'hovS on bg']],
    ['--app-fav', TEXT, ['bg', 'hovS on bg']],
    ['--app-fav-text', TEXT, ['bg', 'hovS on bg']],
    ['--app-dim-text', TEXT, ['bg', 'rs', 'hovS on bg', 'act']],
    ['--app-on-selected', TEXT, ['selected']],
    // The active Settings entry's bar and icon in the phone's drawer; the Add button in the top
    // bar, its fill against the frame and its ink on the fill.
    ['--app-accent-text', TEXT, ['bg', 'rs', 'hovS on bg', 'act']],
    ['--app-accent', GRAPHIC, ['bg']],
    ['--app-on-accent', TEXT, ['accent', 'accent-hover']],
    ['--app-border-strong', GRAPHIC, ['bg', 'sf', 'rs', 'hov on bg', 'hovS on bg', 'act']],
    ['--app-focus-ring', GRAPHIC, ['bg', 'hovS on bg']]
]

// The cells under their floor on purpose, with the ratio the design measured: the bold cells of
// its token tables. A cell that falls short and is not here fails, and so does one here that
// no longer falls short, or that falls further.
const expectedShortfalls: Record<string, number> = {
    // The dim text keeps its light tone for its 18 text uses; the small text has --app-dim-text.
    'light: --app-text-dim on bg': 3.86,
    'light: --app-text-dim on sf': 4.45,
    'light: --app-text-dim on rs': 4.21,
    'light: --app-text-dim on hov': 4.04,
    'light: --app-text-dim on act': 3.32,
    // On the active row the primary is only a fill's edge; its text there is --app-primary-text.
    'light: --app-primary on act': 4.47,
    'light: --app-success on success-soft on bg': 4.01,
    'dark: --app-danger on danger-soft on rs': 4.2
}

// Where the tokens are read: the canvas in each mode, and the frame on each canvas. The frame does
// not flip with the mode, but it sits in a page that does.
const SCOPES = {
    light: { dark: false, frame: false },
    dark: { dark: true, frame: false },
    'frame on light': { dark: false, frame: true },
    'frame on dark': { dark: true, frame: true }
} as const

type Scope = keyof typeof SCOPES

/** Runs `read` on an element in the scope: <body>, or a top bar for the frame. */
function inScope<T>(scope: Scope, read: (parent: Element) => T): T {
    const { dark, frame } = SCOPES[scope]
    document.documentElement.classList.toggle('dark-mode', dark)
    const parent = frame ? document.body.appendChild(document.createElement('header')) : null
    parent?.classList.add('topbar')
    try {
        return read(parent ?? document.body)
    } finally {
        parent?.remove()
        document.documentElement.classList.remove('dark-mode')
    }
}

describe('palette contrast', () => {
    let removeStyles: () => void
    beforeAll(() => {
        removeStyles = injectStyles(compileSheet('assets/main.scss'))
    })
    afterAll(() => removeStyles())

    // Every cell of the scope's floors under its floor, keyed as expectedShortfalls is.
    function shortfalls(scope: Scope): Record<string, number> {
        return inScope(scope, (parent) => {
            const found: Record<string, number> = {}
            for (const [token, floor, grounds] of SCOPES[scope].frame ? FRAME_FLOORS : FLOORS) {
                for (const ground of grounds) {
                    const [bottom, ...layers] = GROUNDS[ground].map((name) =>
                        tokenColor(name, parent)
                    )
                    const ratio = contrast(tokenColor(token, parent), bottom!, ...layers)
                    if (ratio < floor) found[`${scope}: ${token} on ${ground}`] = ratio
                }
            }
            return found
        })
    }

    it.each(Object.keys(SCOPES) as Scope[])(
        'meets every floor in the %s scope, but for the listed shortfalls',
        (scope) => {
            const found = shortfalls(scope)
            const expected = Object.entries(expectedShortfalls).filter(([cell]) =>
                cell.startsWith(`${scope}: `)
            )
            expect(Object.keys(found).sort()).toEqual(expected.map(([cell]) => cell).sort())
            for (const [cell, ratio] of expected) expect(found[cell], cell).toBeCloseTo(ratio, 1)
        }
    )

    // At 1.11:1 the frame all but melts into the dark page, so on the dark canvas a lit seam of
    // Harbor Mist carries its edge; on the light canvas a dark groove does.
    it.each([
        ['frame on light', { r: 0, g: 0, b: 0, a: 0.45 }],
        ['frame on dark', { r: 126, g: 165, b: 193, a: 0.2 }]
    ] as const)('draws the seam of the %s scope', (scope, seam) => {
        expect(inScope(scope, (parent) => tokenColor('--app-chrome-seam', parent))).toEqual(seam)
    })
})

describe('the browser colour', () => {
    // The frame's Nordic Moon, the same in both modes, as the manifest's (pwa.spec.ts).
    it('paints the browser chrome in the frame colour', () => {
        const indexHtml = readFileSync(resolve(SRC, '..', 'index.html'), 'utf8')
        expect(indexHtml).toContain('<meta name="theme-color" content="#0b1e2a">')
    })
})
