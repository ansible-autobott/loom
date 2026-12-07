import axios, {
    AxiosHeaders,
    type AxiosAdapter,
    type AxiosResponse,
    type RawAxiosHeaders
} from 'axios'
import {
    HttpError,
    RpcError,
    TimeoutError,
    UnexpectedResponseError,
    UnsupportedVersionError
} from './errors'

export const MIN_RPC_VERSION = '6.0.0'
export const DEFAULT_TIMEOUT_MS = 30_000

const SESSION_HEADER = 'X-Transmission-Session-Id'
const VERSION_HEADER = 'X-Transmission-Rpc-Version'

export interface TransmissionClient {
    call<T>(method: string, params?: Record<string, unknown>): Promise<T>
    readonly rpcVersion: string | null
    // Goes up each time a 409 brings a session id other than the one held: the daemon restarted,
    // and its torrent ids may now name other torrents.
    readonly sessionGeneration: number
}

interface RpcBody {
    jsonrpc: '2.0'
    result?: unknown
    error?: { code: number; message: string; data?: { error_string?: string; result?: unknown } }
}

function isRpcBody(data: unknown): data is RpcBody {
    if (typeof data !== 'object' || data === null) return false
    const d = data as Record<string, unknown>
    return d.jsonrpc === '2.0' && ('result' in d || 'error' in d)
}

const major = (v: string) => parseInt(v.split('.')[0], 10)

export function createTransmissionClient(opts: {
    url: string
    adapter?: AxiosAdapter
    // How long one request may wait for an answer.
    timeoutMs?: number
}): TransmissionClient {
    const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS
    // 409 is part of the handshake, so let every status through and decide here.
    const http = axios.create({ adapter: opts.adapter, validateStatus: () => true })
    let sessionId: string | null = null
    let rpcVersion: string | null = null
    let sessionGeneration = 0
    let unsupported: UnsupportedVersionError | null = null
    let nextId = 1

    // The timer is the client's own, not axios's `timeout`: that one is left to the adapter, and a
    // request must fail even through an adapter that ignores it. Aborting ends the request itself.
    function send(body: unknown): Promise<AxiosResponse> {
        const controller = new AbortController()
        let timer: ReturnType<typeof setTimeout> | undefined
        const timedOut = new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
                controller.abort()
                reject(new TimeoutError(timeoutMs))
            }, timeoutMs)
        })
        const request = http.post(opts.url, body, {
            headers: sessionId ? { [SESSION_HEADER]: sessionId } : {},
            signal: controller.signal
        })
        return Promise.race([request, timedOut]).finally(() => clearTimeout(timer))
    }

    function handleConflict(res: AxiosResponse) {
        const headers = AxiosHeaders.from(res.headers as RawAxiosHeaders)
        const id = (headers.get(SESSION_HEADER) as string | undefined) ?? sessionId
        if (sessionId !== null && id !== sessionId) sessionGeneration++
        sessionId = id
        rpcVersion = (headers.get(VERSION_HEADER) as string | undefined) ?? null
        if (rpcVersion === null || !(major(rpcVersion) >= major(MIN_RPC_VERSION))) {
            unsupported = new UnsupportedVersionError(rpcVersion, MIN_RPC_VERSION)
            throw unsupported
        }
    }

    return {
        get rpcVersion() {
            return rpcVersion
        },
        get sessionGeneration() {
            return sessionGeneration
        },
        async call<T>(method: string, params?: Record<string, unknown>): Promise<T> {
            if (unsupported) throw unsupported
            const body = { jsonrpc: '2.0', method, params, id: nextId++ }

            let res = await send(body)
            if (res.status === 409) {
                handleConflict(res)
                res = await send(body)
            }
            if (res.status < 200 || res.status >= 300) throw new HttpError(res.status)
            if (!isRpcBody(res.data)) throw new UnexpectedResponseError()

            const { error, result } = res.data
            if (error) {
                throw new RpcError(
                    error.code,
                    error.message,
                    error.data?.error_string,
                    error.data?.result
                )
            }
            return result as T
        }
    }
}
