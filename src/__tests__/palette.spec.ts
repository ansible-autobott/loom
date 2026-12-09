import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * The palette's rules over the source: every --app-* token a style reads is declared in
 * main.scss, and the retired names stay gone.
 */

// Paths, not URLs, as in styles.ts: jsdom's own URL class breaks Node's file-URL functions.
const HERE = fileURLToPath(import.meta.url)
const SRC = resolve(dirname(HERE), '..')

/** Every file under src/ as [path relative to src/, contents], this spec left out. */
function sources(): [string, string][] {
    return readdirSync(SRC, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name))
        .filter((path) => path !== HERE)
        .map((path) => [relative(SRC, path), readFileSync(path, 'utf8')])
}

const styleSources = () => sources().filter(([path]) => /\.(vue|scss)$/.test(path))

/** The token names in a text that match the pattern's first group, each once. */
function names(text: string, pattern: RegExp): Set<string> {
    return new Set(Array.from(text.matchAll(pattern), (match) => match[1]!))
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

    // The blue that was the theme's accent is the primary now; the accent name is free for the
    // coral, so an old use left behind would turn coral the day the accent is declared.
    it('has no --app-accent token left from before the rename to --app-primary', () => {
        const leftovers = sources().flatMap(([path, text]) =>
            [...names(text, /(--app-accent[\w-]*)/g)].map((name) => `${path}: ${name}`)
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

    it('leaves the stored theme out of the pre-paint script', () => {
        const indexHtml = readFileSync(resolve(SRC, '..', 'index.html'), 'utf8')
        expect(indexHtml).not.toContain('loom-theme')
    })
})
