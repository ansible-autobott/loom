import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import TorrentsView from '@/views/TorrentsView.vue'

// What a route tells the shell (App.vue), so the shell never has to know the views.
declare module 'vue-router' {
    interface RouteMeta {
        // The view brings its own navigation: no app rail beside it on a desktop.
        railless?: boolean
        // The title of the phone's sheet that holds #rail ("Filters" when unset).
        sheetTitle?: string
    }
}

const routes: RouteRecordRaw[] = [
    { path: '/', name: 'torrents', component: TorrentsView },
    { path: '/settings', redirect: '/settings/speed' },
    {
        path: '/settings/:section',
        name: 'settings',
        component: () => import('@/views/SettingsView.vue'),
        // Settings draws its own sidebar; on a phone the sidebar fills the sheet.
        meta: { railless: true, sheetTitle: 'Settings' }
    },
    { path: '/:pathMatch(.*)*', redirect: '/' }
]

// Hash history: Transmission's file server has no fallback to index.html, so a deep link must
// keep its route after the '#'.
export function createAppRouter() {
    return createRouter({ history: createWebHashHistory(), routes })
}
