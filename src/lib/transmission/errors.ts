export class RpcError extends Error {
    code: number
    errorString?: string
    result?: unknown

    constructor(code: number, message: string, errorString?: string, result?: unknown) {
        super(message)
        this.name = 'RpcError'
        this.code = code
        this.errorString = errorString
        this.result = result
    }
}

export class HttpError extends Error {
    status: number

    constructor(status: number, message = `HTTP ${status}`) {
        super(message)
        this.name = 'HttpError'
        this.status = status
    }
}

export class UnsupportedVersionError extends Error {
    version: string | null

    constructor(version: string | null, minVersion: string) {
        super(
            version
                ? `Transmission RPC ${version} is not supported (need >= ${minVersion})`
                : `Transmission did not report an RPC version (need >= ${minVersion})`
        )
        this.name = 'UnsupportedVersionError'
        this.version = version
    }
}

// The daemon did not answer in time: a half-open connection would otherwise hang the call forever.
export class TimeoutError extends Error {
    timeoutMs: number

    constructor(timeoutMs: number) {
        super(`Transmission did not answer within ${timeoutMs / 1000} s`)
        this.name = 'TimeoutError'
        this.timeoutMs = timeoutMs
    }
}

// A 2xx answer that is not JSON-RPC: what sits in front of the daemon (a proxy, an SSO login page)
// answered instead of Transmission.
export class UnexpectedResponseError extends Error {
    constructor() {
        super('Unexpected response — not Transmission RPC (proxy or login page?)')
        this.name = 'UnexpectedResponseError'
    }
}
