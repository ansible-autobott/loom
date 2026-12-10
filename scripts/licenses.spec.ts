import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { inlinedNotices, isAllowed, packageNotice, verdict } from './licenses.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const allowed = ['MIT', 'ISC', 'Apache-2.0', 'OFL-1.1']

describe('isAllowed', () => {
    it('accepts a license on the allowlist', () => {
        expect(isAllowed('MIT', allowed)).toBe(true)
    })

    it('rejects a license off the allowlist', () => {
        expect(isAllowed('GPL-2.0-only', allowed)).toBe(false)
    })

    it('rejects a missing or unknown license', () => {
        expect(isAllowed(undefined, allowed)).toBe(false)
        expect(isAllowed('', allowed)).toBe(false)
        expect(isAllowed('UNKNOWN', allowed)).toBe(false)
        expect(isAllowed('UNLICENSED', allowed)).toBe(false)
    })

    it('rejects a license license-checker only guessed from a file (trailing *)', () => {
        expect(isAllowed('MIT*', allowed)).toBe(false)
    })

    it('accepts an OR expression when any branch is allowed', () => {
        expect(isAllowed('(MIT OR GPL-2.0-only)', allowed)).toBe(true)
        expect(isAllowed('GPL-2.0-only OR LGPL-2.1-only', allowed)).toBe(false)
    })

    it('accepts an AND expression only when every part is allowed', () => {
        expect(isAllowed('MIT AND ISC', allowed)).toBe(true)
        expect(isAllowed('(MIT AND GPL-2.0-only)', allowed)).toBe(false)
    })

    it('reads nested expressions', () => {
        expect(isAllowed('(MIT AND (ISC OR GPL-2.0-only))', allowed)).toBe(true)
        expect(isAllowed('(GPL-2.0-only AND (ISC OR MIT))', allowed)).toBe(false)
    })
})

describe('verdict', () => {
    const policy = {
        allowed,
        overrides: { 'odd-pkg@1.0.0': { license: 'MIT', checked: 'https://example.org/odd-pkg' } }
    }

    it('applies an override for that exact name and version', () => {
        expect(verdict('odd-pkg', '1.0.0', 'UNKNOWN', policy)).toEqual({ ok: true, license: 'MIT' })
    })

    it('does not apply an override to another version', () => {
        expect(verdict('odd-pkg', '1.0.1', 'UNKNOWN', policy)).toEqual({
            ok: false,
            license: 'UNKNOWN'
        })
    })

    it('reports a missing license as UNKNOWN', () => {
        expect(verdict('bare', '2.0.0', undefined, policy)).toEqual({
            ok: false,
            license: 'UNKNOWN'
        })
    })
})

describe('packageNotice', () => {
    it('reads the name, version, license and license text of an installed package', () => {
        const notice = packageNotice('@fontsource-variable/inter')
        expect(notice.name).toBe('@fontsource-variable/inter')
        expect(notice.version).toMatch(/^\d+\.\d+\.\d+/)
        expect(notice.license).toBe('OFL-1.1')
        expect(notice.licenseText).toContain('SIL Open Font License')
    })

    it('throws for a package that is not installed', () => {
        expect(() => packageNotice('no-such-package-loom')).toThrow(/no-such-package-loom/)
    })
})

describe('inlinedNotices', () => {
    // vue-draggable-plus ships SortableJS inside its own dist, under a banner that names the version.
    it('carries the SortableJS version that vue-draggable-plus bundles', () => {
        const dist = readFileSync(
            join(root, 'node_modules/vue-draggable-plus/dist/vue-draggable-plus.js'),
            'utf8'
        )
        const banner = dist.match(/^ \* Sortable (\d+\.\d+\.\d+)$/m)
        expect(banner).not.toBeNull()
        const sortable = inlinedNotices.find((n) => n.name === 'sortablejs')
        expect(sortable).toMatchObject({ version: banner![1], license: 'MIT' })
        expect(sortable!.licenseText).toContain('Copyright (c) 2019 All contributors to Sortable')
    })
})
