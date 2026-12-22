import { createRouter, createWebHistory } from 'vue-router'

import ContentGapsView from '@/views/ContentGapsView.vue'
import DraftsView from '@/views/DraftsView.vue'
import HomeView from '@/views/HomeView.vue'

// `BASE_URL` is Vite's `base` (/admin-vue/), so every route lives under it.
export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/drafts', name: 'drafts', component: DraftsView },
    { path: '/content-gaps', name: 'content-gaps', component: ContentGapsView }
  ]
})
