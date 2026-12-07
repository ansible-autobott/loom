import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { withQuery } from '@/__tests__/withQuery'
import { queryKeys } from '@/composables/queryKeys'
import { useSession, useSetSession } from '@/composables/useSession'
import { RpcError } from '@/lib/transmission'

const mocks = vi.hoisted(() => ({ getSession: vi.fn(), setSession: vi.fn(), toastAdd: vi.fn() }))

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    getSession: mocks.getSession,
    setSession: mocks.setSession
}))

vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: mocks.toastAdd }) }))

describe('useSetSession', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.getSession.mockResolvedValue({ alt_speed_enabled: false })
    })

    it('refetches the session after a change', async () => {
        mocks.setSession.mockResolvedValue(undefined)
        const { result, queryClient } = withQuery(() => ({
            session: useSession(),
            set: useSetSession()
        }))
        await flushPromises()
        expect(mocks.getSession).toHaveBeenCalledTimes(1)

        await result.set.mutateAsync({ alt_speed_enabled: true })
        await flushPromises()
        expect(mocks.setSession).toHaveBeenCalledWith({ alt_speed_enabled: true })
        expect(mocks.getSession).toHaveBeenCalledTimes(2)
        expect(queryClient.getQueryState(queryKeys.session)?.isInvalidated).toBe(false)
    })

    it('toasts the RPC error string when the change fails', async () => {
        mocks.setSession.mockRejectedValue(new RpcError(1, 'Server error', 'bad port'))
        const { result } = withQuery(useSetSession)

        result.mutate({ peer_port: 0 })
        await flushPromises()
        expect(mocks.toastAdd).toHaveBeenCalledWith({
            severity: 'error',
            summary: 'bad port',
            life: 5000
        })
    })
})
