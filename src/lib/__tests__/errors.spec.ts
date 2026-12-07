import { describe, it, expect } from 'vitest'
import { AxiosError } from 'axios'
import { errorMessage } from '../errors'
import { HttpError, RpcError, TimeoutError, UnexpectedResponseError } from '@/lib/transmission'

describe('errorMessage', () => {
    it('prefers the RPC error_string over the message', () => {
        expect(errorMessage(new RpcError(1, 'Server error', 'no such file'))).toBe('no such file')
        expect(errorMessage(new RpcError(1, 'Server error'))).toBe('Server error')
    })

    it('names rejected credentials and other HTTP statuses', () => {
        expect(errorMessage(new HttpError(401))).toBe('Transmission rejected the credentials.')
        expect(errorMessage(new HttpError(502))).toBe('HTTP 502')
    })

    it('reports a network failure as unreachable', () => {
        expect(errorMessage(new AxiosError('Network Error', 'ERR_NETWORK'))).toBe(
            'Cannot reach Transmission.'
        )
    })

    it('says the daemon did not answer in time', () => {
        expect(errorMessage(new TimeoutError(30_000))).toBe('Transmission did not answer in time.')
    })

    it('names a response that is not Transmission RPC', () => {
        expect(errorMessage(new UnexpectedResponseError())).toBe(
            'Unexpected response — not Transmission RPC (proxy or login page?)'
        )
    })

    it('falls back to the string form of anything else', () => {
        expect(errorMessage(new Error('boom'))).toBe('Error: boom')
        expect(errorMessage('plain')).toBe('plain')
    })
})
