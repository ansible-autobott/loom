const HEX_HASH = /^[0-9a-f]{40}$/i
const BASE32_HASH = /^[a-z2-7]{32}$/i
const PASS_THROUGH = /^(magnet:|https?:)/i

// One entry per non-blank line. A bare info hash becomes a magnet link; links pass through.
export function parseAddLines(text: string): { valid: string[]; invalid: string[] } {
    // By dedupe key. A hash is the same in either case: the first spelling typed is kept.
    const valid = new Map<string, string>()
    const invalid = new Set<string>()
    const keep = (key: string, value: string) => {
        if (!valid.has(key)) valid.set(key, value)
    }
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim()
        if (!line) continue
        if (HEX_HASH.test(line) || BASE32_HASH.test(line)) {
            keep(`magnet:?xt=urn:btih:${line.toLowerCase()}`, `magnet:?xt=urn:btih:${line}`)
        } else if (PASS_THROUGH.test(line)) keep(line, line)
        else invalid.add(line)
    }
    return { valid: [...valid.values()], invalid: [...invalid] }
}

export function isTorrentFile(file: File): boolean {
    return file.name.toLowerCase().endsWith('.torrent')
}

// Base64 of the file bytes, encoded in chunks so a large file cannot overflow the call stack.
export async function fileToMetainfo(file: File): Promise<string> {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const chunk = 0x8000
    let binary = ''
    for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
    }
    return btoa(binary)
}
