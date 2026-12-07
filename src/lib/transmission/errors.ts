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
