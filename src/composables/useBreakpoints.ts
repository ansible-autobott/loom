import { ref, onScopeDispose, type Ref } from 'vue'
import { MOBILE_MAX, TABLET_MAX } from '@/lib/breakpoints'

interface Breakpoints {
    isMobile: Ref<boolean>
    isTablet: Ref<boolean>
    isDesktop: Ref<boolean>
}

/**
 * Reactive viewport flags backed by matchMedia. Event-driven (no resize
 * handler), SSR/JSDOM-safe, and self-cleaning via onScopeDispose. Exactly one
 * of the three flags is true at a time.
 */
export function useBreakpoints(): Breakpoints {
    const isMobile = ref(false)
    const isTablet = ref(false)
    const isDesktop = ref(true)

    if (typeof window === 'undefined' || !window.matchMedia) {
        return { isMobile, isTablet, isDesktop }
    }

    const mobileMq = window.matchMedia(`(max-width: ${MOBILE_MAX}px)`)
    const tabletMq = window.matchMedia(`(max-width: ${TABLET_MAX}px)`)

    const update = () => {
        isMobile.value = mobileMq.matches
        isTablet.value = !mobileMq.matches && tabletMq.matches
        isDesktop.value = !tabletMq.matches
    }
    update()

    mobileMq.addEventListener('change', update)
    tabletMq.addEventListener('change', update)
    onScopeDispose(() => {
        mobileMq.removeEventListener('change', update)
        tabletMq.removeEventListener('change', update)
    })

    return { isMobile, isTablet, isDesktop }
}
