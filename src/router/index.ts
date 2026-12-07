import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import TorrentsView from '@/views/TorrentsView.vue'

const routes: RouteRecordRaw[] = [
    { path: '/', name: 'torrents', component: TorrentsView },
    { path: '/settings', redirect: '/settings/speed' },
    {
        path: '/settings/:section',
        name: 'settings',
        component: () => import('@/views/SettingsView.vue')
    },
    { path: '/:pathMatch(.*)*', redirect: '/' }
]

// Hash history: Transmission's file server has no fallback to index.html, so a deep link must
// keep its route after the '#'.
export function createAppRouter() {
    return createRouter({ history: createWebHashHistory(), routes })
}
