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
