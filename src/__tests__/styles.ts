import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { compile, compileString, type FileImporter } from 'sass'
import { compileStyle, parse } from 'vue/compiler-sfc'

/**
 * The app's real styles, compiled for a jsdom document, so a test can read an element's computed
 * colour: jsdom cascades the rules (specificity, inheritance, custom properties), and Vitest
 * itself loads no CSS. Paths are relative to src/.
 */

// Paths, not URLs: jsdom puts a URL class of its own in the global scope, which Node's and Sass's
// file-URL functions reject.
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..')

// Vite's '@' alias (vite.config.ts), for the stylesheets' `@use '@/assets/...'`.
const alias: FileImporter<'sync'> = {
    findFileUrl: (url) => (url.startsWith('@/') ? pathToFileURL(resolve(SRC, url.slice(2))) : null)
}

/** A global stylesheet, such as `assets/main.scss`. */
export function compileSheet(path: string): string {
    return compile(resolve(SRC, path), { importers: [alias] }).css
}

/**
 * A single-file component's <style> blocks, scoped to its own scope id (`__scopeId`, which
 * @vitejs/plugin-vue sets), so they reach the elements the mounted component renders.
 */
export function compileComponentStyles(path: string, component: object): string {
    const scopeId = (component as { __scopeId?: string }).__scopeId
    const filename = resolve(SRC, path)
    const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename })
    return descriptor.styles
        .map((style) => {
            if (style.scoped && !scopeId) throw new Error(`${path}: the component has no scope id`)
            const source =
                style.lang === 'scss'
                    ? compileString(style.content, {
                          url: pathToFileURL(filename),
                          importers: [alias]
                      }).css
                    : style.content
            const result = compileStyle({
                source,
                filename,
                id: scopeId ?? '',
                scoped: style.scoped
            })
            if (result.errors.length) throw result.errors[0]
            return result.code
        })
        .join('\n')
}

/** Adds the sheets to the document's head; the returned function takes them out again. */
export function injectStyles(...sheets: string[]): () => void {
    const el = document.createElement('style')
    el.textContent = sheets.join('\n')
    document.head.appendChild(el)
    return () => el.remove()
}
