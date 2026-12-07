import { describe, it, expect } from 'vitest'
import { fileToMetainfo, isTorrentFile, parseAddLines } from '../addInput'

describe('parseAddLines', () => {
    it('parses mixed input', () => {
        const hash = 'a'.repeat(40)
        expect(
            parseAddLines(
                `\n ${hash} \nmagnet:?xt=urn:btih:x\nhttps://h/t.torrent\nfoo\nhttps://h/t.torrent`
            )
        ).toEqual({
            valid: [`magnet:?xt=urn:btih:${hash}`, 'magnet:?xt=urn:btih:x', 'https://h/t.torrent'],
            invalid: ['foo']
        })
    })

    it('accepts base32 and uppercase hashes, keeping the typed case', () => {
        const b32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.slice(0, 32)
        const hex = 'ABCDEF0123'.repeat(4)
        expect(parseAddLines(`${b32}\n${hex}`).valid).toEqual([
            `magnet:?xt=urn:btih:${b32}`,
            `magnet:?xt=urn:btih:${hex}`
        ])
    })

    it('matches prefixes case-insensitively and rejects wrong-length hashes', () => {
        expect(parseAddLines('MAGNET:?xt=1\nHTTP://a\n' + 'a'.repeat(39))).toEqual({
            valid: ['MAGNET:?xt=1', 'HTTP://a'],
            invalid: ['a'.repeat(39)]
        })
    })

    it('deduplicates after the hash-to-magnet conversion', () => {
        const hash = 'b'.repeat(40)
        const magnet = `magnet:?xt=urn:btih:${hash}`
        expect(parseAddLines(`${hash}\n${magnet}`).valid).toEqual([magnet])
    })

    it('treats one hash typed in two cases as one, keeping the first spelling', () => {
        const upper = 'ABCDEF0123'.repeat(4)
        const lower = upper.toLowerCase()
        expect(parseAddLines(`${upper}\n${lower}`).valid).toEqual([`magnet:?xt=urn:btih:${upper}`])
        expect(parseAddLines(`${lower}\n${upper}`).valid).toEqual([`magnet:?xt=urn:btih:${lower}`])
    })
})

describe('files', () => {
    it('encodes a file as base64', async () => {
        expect(await fileToMetainfo(new File(['hello'], 'a.torrent'))).toBe('aGVsbG8=')
    })

    it('encodes a 5 MB file without overflowing the stack', async () => {
        const big = new File([new Uint8Array(5 * 1024 * 1024)], 'big.torrent')
        expect((await fileToMetainfo(big)).length).toBe(Math.ceil((5 * 1024 * 1024) / 3) * 4)
    })

    it('recognises torrent files by extension, case-insensitively', () => {
        expect(isTorrentFile(new File([''], 'A.TORRENT'))).toBe(true)
        expect(isTorrentFile(new File([''], 'a.txt'))).toBe(false)
    })
})
