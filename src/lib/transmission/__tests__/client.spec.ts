import { describe, it, expect, vi, afterEach } from 'vitest'
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import { createTransmissionClient } from '../client'
import {
    HttpError,
    RpcError,
    TimeoutError,
    UnexpectedResponseError,
    UnsupportedVersionError
} from '../errors'

interface Scripted {
    status?: number
    headers?: Record<string, string>
    data?: unknown
}
interface Recorded {
    headers: Record<string, string>
    body: Record<string, unknown>
}

function setup(script: Scripted[]) {
    const requests: Recorded[] = []
    let i = 0
    const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
        const step = script[i++] ?? { status: 500 }
        requests.push({
            headers: config.headers.toJSON() as Record<string, string>,
            body: JSON.parse(config.data)
        })
        const res: AxiosResponse = {
            data: step.data,
            status: step.status ?? 200,
            statusText: '',
            headers: step.headers ?? {},
            config
        }
        return res
    }
    const client = createTransmissionClient({ url: '/rpc', adapter })
    return { client, requests }
}

// The error a call rejects with, or null when it resolves. E types the error for a test that reads its fields.
const rejection = <E = unknown>(p: Promise<unknown>): Promise<E | null> =>
    p.then(
        () => null,
        (e: E) => e
    )

const conflict = (version = '6.0.0', id = 'abc'): Scripted => ({
    status: 409,
    headers: { 'x-transmission-session-id': id, 'x-transmission-rpc-version': version }
})
const ok = (result: unknown, id = 1): Scripted => ({
    data: { jsonrpc: '2.0', result, id }
})

describe('transmission client', () => {
    it('retries once with the session id from a 409', async () => {
        const { client, requests } = setup([conflict(), ok({ x: 1 })])
        expect(client.rpcVersion).toBeNull()
        await expect(client.call('session_get')).resolves.toEqual({ x: 1 })
        expect(requests[1].headers['X-Transmission-Session-Id']).toBe('abc')
        expect(client.rpcVersion).toBe('6.0.0')
    })

    // A new session id means the daemon restarted, and may have renumbered its torrents.
    it('counts a new session id as a new session generation', async () => {
        const { client } = setup([
            conflict('6.0.0', 'abc'),
            ok({}),
            conflict('6.0.0', 'abc'),
            ok({}),
            conflict('6.0.0', 'xyz'),
            ok({})
        ])
        expect(client.sessionGeneration).toBe(0)
        await client.call('session_get')
        // The first handshake is not a restart.
        expect(client.sessionGeneration).toBe(0)
        await client.call('session_get')
        expect(client.sessionGeneration).toBe(0)
        await client.call('session_get')
        expect(client.sessionGeneration).toBe(1)
    })

    it('fails after a second 409 in a row', async () => {
        const { client } = setup([conflict(), conflict()])
        await expect(client.call('session_get')).rejects.toMatchObject({
            name: 'HttpError',
            status: 409
        })
    })

    it('sends a JSON-RPC 2.0 envelope with increasing ids', async () => {
        const { client, requests } = setup([conflict(), ok({}, 1), ok({}, 2)])
        await client.call('torrent_get', { fields: ['id'] })
        await client.call('session_get')
        expect(requests[0].body).toEqual({
            jsonrpc: '2.0',
            method: 'torrent_get',
            params: { fields: ['id'] },
            id: 1
        })
        expect(requests[2].body.id).toBe(2)
    })

    it('maps an error object to RpcError', async () => {
        const { client } = setup([
            conflict(),
            {
                data: {
                    jsonrpc: '2.0',
                    error: { code: 7, message: 'x', data: { error_string: 'port closed' } },
                    id: 1
                }
            }
        ])
        const err = await rejection(client.call('port_test'))
        expect(err).toBeInstanceOf(RpcError)
        expect(err).toMatchObject({ code: 7, message: 'x', errorString: 'port closed' })
    })

    it('throws UnsupportedVersionError when a 409 has no version header', async () => {
        const { client, requests } = setup([
            { status: 409, headers: { 'x-transmission-session-id': 'abc' } }
        ])
        const err = await rejection<UnsupportedVersionError>(client.call('session_get'))
        expect(err).toBeInstanceOf(UnsupportedVersionError)
        expect(err?.version).toBeNull()
        await expect(client.call('session_get')).rejects.toBeInstanceOf(UnsupportedVersionError)
        expect(requests).toHaveLength(1)
    })

    it('throws UnsupportedVersionError when the version is below 6.0.0', async () => {
        const { client, requests } = setup([conflict('5.4.0')])
        const err = await rejection<UnsupportedVersionError>(client.call('session_get'))
        expect(err).toBeInstanceOf(UnsupportedVersionError)
        expect(err?.version).toBe('5.4.0')
        await expect(client.call('x')).rejects.toBeInstanceOf(UnsupportedVersionError)
        expect(requests).toHaveLength(1)
    })

    it('throws HttpError on 401', async () => {
        const { client } = setup([{ status: 401 }])
        await expect(client.call('session_get')).rejects.toMatchObject({
            name: 'HttpError',
            status: 401
        })
    })

    // An SSO login page or a proxy's own page answers 200 with HTML: not an HTTP failure.
    it('throws UnexpectedResponseError when a 2xx body is not JSON-RPC', async () => {
        const { client } = setup([conflict(), { data: '<html></html>' }])
        const err = await rejection(client.call('session_get'))
        expect(err).toBeInstanceOf(UnexpectedResponseError)
        expect(err).not.toBeInstanceOf(HttpError)
    })

    describe('timeout', () => {
        afterEach(() => {
            vi.useRealTimers()
        })

        // A half-open connection: the request is sent and nothing ever comes back.
        function hung() {
            const signals: AbortSignal[] = []
            const adapter: AxiosAdapter = (config) => {
                if (config.signal) signals.push(config.signal as AbortSignal)
                return new Promise(() => {})
            }
            return { adapter, signals }
        }

        it('fails a request that never answers after 30 s by default', async () => {
            vi.useFakeTimers()
            const { adapter, signals } = hung()
            const client = createTransmissionClient({ url: '/rpc', adapter })
            const result = rejection(client.call('session_get'))

            await vi.advanceTimersByTimeAsync(29_999)
            let settled = false
            void result.then(() => (settled = true))
            await Promise.resolve()
            expect(settled).toBe(false)

            await vi.advanceTimersByTimeAsync(1)
            const err = await result
            expect(err).toBeInstanceOf(TimeoutError)
            // The request itself is aborted, not left running.
            expect(signals[0].aborted).toBe(true)
        })

        it('takes the timeout from timeoutMs', async () => {
            vi.useFakeTimers()
            const { adapter } = hung()
            const client = createTransmissionClient({ url: '/rpc', adapter, timeoutMs: 500 })
            const result = rejection(client.call('session_get'))
            await vi.advanceTimersByTimeAsync(500)
            expect(await result).toBeInstanceOf(TimeoutError)
        })
    })
})
