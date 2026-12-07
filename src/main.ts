import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import ConfirmationService from 'primevue/confirmationservice'
import CustomTheme from './theme'
import 'primeflex/primeflex.css'
import 'primeicons/primeicons.css'
import '@fontsource-variable/inter'
import '@/assets/main.scss'

import App from './App.vue'
import { loadServerDefaults } from './lib/config'
import { createAppRouter } from './router'
import { usePrefsStore } from './stores/prefs'

// Async so startup steps that must finish before mount (Task 6) can be awaited without a
// top-level await, which Vite's default build target rejects.
async function bootstrap() {
    const app = createApp(App)

    app.use(PrimeVue, {
        theme: {
            preset: CustomTheme,
            options: {
                darkModeSelector: '.dark-mode'
            }
        }
    })
    app.use(ToastService)
    app.use(ConfirmationService)
    app.use(createPinia())
    usePrefsStore().init(await loadServerDefaults())

    const queryClient = new QueryClient({
        defaultOptions: {
            queries: {
                refetchOnWindowFocus: false,
                retry: 1
            }
        }
    })
    app.use(VueQueryPlugin, { queryClient })
    app.use(createAppRouter())

    app.mount('#app')
}

bootstrap()
