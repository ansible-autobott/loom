import { defineComponent, h } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, getActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'

/**
 * Runs a composable inside a mounted component, as the app would: with a fresh QueryClient
 * (no retries, so a failure shows at once), a fresh Pinia, PrimeVue and its ToastService.
 *
 * Mounting makes that Pinia the active one, so a test may call `usePrefsStore()` afterwards and
 * get the store the composable sees. The wrapper is unmounted by the global auto-unmount.
 *
 * Pass the `queryClient` of an earlier call to mount another consumer later on the same client,
 * as a component the app mounts later would be; it then shares the active Pinia too.
 */
export function withQuery<T>(
    composable: () => T,
    shared?: { queryClient: QueryClient }
): {
    result: T
    queryClient: QueryClient
    wrapper: VueWrapper
} {
    const queryClient =
        shared?.queryClient ?? new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const pinia = (shared && getActivePinia()) || createPinia()
    let result!: T
    const wrapper = mount(
        defineComponent({
            setup() {
                result = composable()
                return () => h('div')
            }
        }),
        {
            global: {
                plugins: [pinia, PrimeVue, ToastService, [VueQueryPlugin, { queryClient }]]
            }
        }
    )
    return { result, queryClient, wrapper }
}
