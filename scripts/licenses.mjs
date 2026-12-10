// The dependency license policy of licenses.json, shared by `make license-check` (scripts/license-check.mjs) and the
// production build (rollup-plugin-license in vite.config.ts), so both judge a license the same way.
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// The repo root, by path: Vite and Vitest rewrite `new URL(<path>, import.meta.url)` as an asset URL.
const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * @typedef {{ license: string, checked: string }} Override
 * @typedef {{ allowed: string[], overrides: Record<string, Override> }} Policy
 */

/** @returns {Policy} the policy of licenses.json at the repo root */
export function loadPolicy() {
    return JSON.parse(readFileSync(join(root, 'licenses.json'), 'utf8'))
}

/**
 * Whether an SPDX license expression is allowed: an id on the allowlist, an OR expression with any allowed branch, or
 * an AND expression whose parts are all allowed. A missing license, UNKNOWN, UNLICENSED, and a license
 * license-checker only guessed from a file (it appends a *) are never allowed: they need an override.
 *
 * @param {string | undefined} expression
 * @param {string[]} allowed
 * @returns {boolean}
 */
export function isAllowed(expression, allowed) {
    if (!expression || expression.endsWith('*')) return false
    const tokens = expression.match(/\(|\)|[^\s()]+/g) ?? []
    let pos = 0
    const peek = () => tokens[pos]

    const atom = () => {
        const token = tokens[pos++]
        if (token === '(') {
            const value = or()
            if (tokens[pos++] !== ')') throw new Error('unbalanced parentheses')
            return value
        }
        if (token === undefined || token === ')') throw new Error('missing license id')
        // `<id> WITH <exception>`: the exception only grants extra rights, so the id decides.
        if (peek() === 'WITH') pos += 2
        return allowed.includes(token)
    }
    const and = () => {
        let value = atom()
        while (peek() === 'AND') {
            pos++
            value = atom() && value
        }
        return value
    }
    const or = () => {
        let value = and()
        while (peek() === 'OR') {
            pos++
            value = and() || value
        }
        return value
    }

    try {
        const value = or()
        return pos === tokens.length && value
    } catch {
        return false
    }
}

/**
 * The license a package counts as, after the overrides of the policy, and whether it is allowed.
 *
 * @param {string} name
 * @param {string} version
 * @param {string | undefined} license
 * @param {Policy} policy
 * @returns {{ ok: boolean, license: string }}
 */
export function verdict(name, version, license, policy) {
    const effective = policy.overrides[`${name}@${version}`]?.license ?? license ?? 'UNKNOWN'
    return { ok: isAllowed(effective, policy.allowed), license: effective }
}

/**
 * The notice of a package installed at the repo root's node_modules: its name, version, package.json license and the
 * text of its LICENSE file. For packages the build ships that never pass through rollup as a JS module (CSS and fonts,
 * the service worker's workbox runtime), which rollup-plugin-license therefore cannot see.
 *
 * @param {string} name
 * @returns {{ name: string, version: string, license: string | undefined, licenseText: string | undefined }}
 */
export function packageNotice(name) {
    const dir = join(root, 'node_modules', name)
    let pkg
    try {
        pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    } catch (err) {
        throw new Error(`cannot read the package.json of ${name}: ${err.message}`, { cause: err })
    }
    const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(f))
    const licenseText = file ? readFileSync(join(dir, file), 'utf8') : undefined
    return { name: pkg.name, version: pkg.version, license: pkg.license, licenseText }
}

/**
 * The notices of packages the build ships inside another package's dist, so neither rollup-plugin-license nor
 * packageNotice can find them: SortableJS, which vue-draggable-plus bundles into its own dist with no LICENSE file of
 * its own. Its version follows the "Sortable x.y.z" banner of node_modules/vue-draggable-plus/dist/vue-draggable-plus.js
 * (licenses.spec.ts checks it), so a vue-draggable-plus upgrade that bundles another SortableJS fails the tests.
 *
 * @type {{ name: string, version: string, license: string, licenseText: string }[]}
 */
export const inlinedNotices = [
    {
        name: 'sortablejs',
        version: '1.15.2',
        license: 'MIT',
        licenseText: `MIT License

Copyright (c) 2019 All contributors to Sortable

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`
    }
]
