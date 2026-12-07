import { afterEach } from 'vitest'
import { enableAutoUnmount } from '@vue/test-utils'

// jsdom does not implement ResizeObserver; some PrimeVue components bind one in
// their mounted hook, so stub it for component tests.
if (typeof ResizeObserver === 'undefined') {
    global.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
    }
}

// jsdom does not implement matchMedia; PrimeVue Select uses it.
if (typeof window.matchMedia === 'undefined') {
    Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: (query: string) => ({
            matches: false,
            media: query,
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => true
        })
    })
}

// Every component a test mounts is unmounted when the test ends. One left mounted stays live for
// the rest of its file, and re-renders whenever the module-level state the specs share changes (a
// singleton composable, a router, a mocked ref), slowing every later test of the file; a timer it
// started can also fire once the test environment is gone, as PrimeVue's TabList's does. A test
// may unmount what it mounted before it ends: unmounting it again here is harmless.
enableAutoUnmount(afterEach)
