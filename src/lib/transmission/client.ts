import axios, {
    AxiosHeaders,
    type AxiosAdapter,
    type AxiosResponse,
    type RawAxiosHeaders
} from 'axios'
import { HttpError, RpcError, UnsupportedVersionError } from './errors'

export const MIN_RPC_VERSION = '6.0.0'

const SESSION_HEADER = 'X-Transmission-Session-Id'
const VERSION_HEADER = 'X-Transmission-Rpc-Version'

export interface TransmissionClient {
    call<T>(method: string, params?: Record<string, unknown>): Promise<T>
    readonly rpcVersion: string | null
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
}): TransmissionClient {
    // 409 is part of the handshake, so let every status through and decide here.
    const http = axios.create({ adapter: opts.adapter, validateStatus: () => true })
    let sessionId: string | null = null
    let rpcVersion: string | null = null
    let unsupported: UnsupportedVersionError | null = null
    let nextId = 1

    function send(body: unknown): Promise<AxiosResponse> {
        return http.post(opts.url, body, {
            headers: sessionId ? { [SESSION_HEADER]: sessionId } : {}
        })
    }

    function handleConflict(res: AxiosResponse) {
        const headers = AxiosHeaders.from(res.headers as RawAxiosHeaders)
        sessionId = (headers.get(SESSION_HEADER) as string | undefined) ?? sessionId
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
        async call<T>(method: string, params?: Record<string, unknown>): Promise<T> {
            if (unsupported) throw unsupported
            const body = { jsonrpc: '2.0', method, params, id: nextId++ }

            let res = await send(body)
            if (res.status === 409) {
                handleConflict(res)
                res = await send(body)
            }
            if (res.status < 200 || res.status >= 300) throw new HttpError(res.status)
            if (!isRpcBody(res.data)) throw new HttpError(res.status)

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
