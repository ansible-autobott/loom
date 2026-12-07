import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { withQuery } from '@/__tests__/withQuery'
import { useFreeSpace } from '@/composables/useFreeSpace'

const mocks = vi.hoisted(() => ({ getFreeSpace: vi.fn() }))

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    getFreeSpace: mocks.getFreeSpace
}))

describe('useFreeSpace', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.getFreeSpace.mockImplementation(async (path: string) => ({
            path,
            size_bytes: 10,
            total_size: 20
        }))
    })

    it('asks only while enabled and given a path', async () => {
        const path = ref<string | undefined>(undefined)
        const enabled = ref(false)
        const { result } = withQuery(() => useFreeSpace(path, enabled))
        await flushPromises()

        path.value = '/data'
        await flushPromises()
        expect(mocks.getFreeSpace).not.toHaveBeenCalled()

        enabled.value = true
        path.value = ''
        await flushPromises()
        expect(mocks.getFreeSpace).not.toHaveBeenCalled()

        path.value = '/data'
        await flushPromises()
        expect(mocks.getFreeSpace).toHaveBeenCalledWith('/data')
        expect(result.data.value?.path).toBe('/data')
    })

    it('asks again for a new path', async () => {
        const path = ref<string | undefined>('/a')
        const { result } = withQuery(() => useFreeSpace(path, ref(true)))
        await flushPromises()

        path.value = '/b'
        await flushPromises()
        expect(mocks.getFreeSpace.mock.calls.map((c) => c[0])).toEqual(['/a', '/b'])
        expect(result.data.value?.path).toBe('/b')
    })
})
