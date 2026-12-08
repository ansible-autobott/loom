// `make license-check`: fail when a production dependency's license is not allowed by licenses.json. It reads the
// installed production tree (dependencies, not devDependencies), so run `make prepare` first. A package whose metadata
// is wrong but whose real license is fine gets an override in licenses.json, keyed <name>@<version>, with "checked"
// saying where the real license was confirmed.
import { init } from 'license-checker-rseidelsohn'
import { fileURLToPath } from 'node:url'
import { loadPolicy, verdict } from './licenses.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const policy = loadPolicy()

init({ start: root, production: true, excludePrivatePackages: true }, (err, packages) => {
    if (err) {
        console.error(`❌ license-checker failed: ${err.message}`)
        process.exit(1)
    }
    const offenders = []
    for (const [id, info] of Object.entries(packages)) {
        const at = id.lastIndexOf('@')
        const name = id.slice(0, at)
        const version = id.slice(at + 1)
        const license = Array.isArray(info.licenses) ? info.licenses.join(' AND ') : info.licenses
        const { ok, license: effective } = verdict(name, version, license, policy)
        if (!ok) offenders.push(`${name}@${version}: ${effective}`)
    }
    if (offenders.length > 0) {
        console.error('❌ licenses not allowed by licenses.json:')
        for (const line of offenders) console.error(`  ${line}`)
        process.exit(1)
    }
    console.log(`✅ ${Object.keys(packages).length} production packages have allowed licenses`)
})
