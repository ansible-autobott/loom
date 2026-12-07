import axios from 'axios'
import { HttpError, RpcError, TimeoutError, UnexpectedResponseError } from '@/lib/transmission'

// One wording for every error the user sees in a toast or banner.
export function errorMessage(err: unknown): string {
    if (err instanceof RpcError) return err.errorString ?? err.message
    if (err instanceof HttpError) {
        return err.status === 401 ? 'Transmission rejected the credentials.' : `HTTP ${err.status}`
    }
    if (err instanceof TimeoutError) return 'Transmission did not answer in time.'
    if (err instanceof UnexpectedResponseError) return err.message
    // The client lets every status through, so an axios error without a response is the network.
    if (axios.isAxiosError(err) && !err.response) return 'Cannot reach Transmission.'
    return String(err)
}
