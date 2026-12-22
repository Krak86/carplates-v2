// Must stay the first import (CSP: Zod runs jitless; see the file).
import '@/core/zod-config'

import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { createApp } from 'vue'

import App from '@/App.vue'
import { createQueryClient } from '@/lib/query-client'
import { router } from '@/router'

import '@/styles.css'

createApp(App).use(createPinia()).use(router).use(VueQueryPlugin, { queryClient: createQueryClient() }).mount('#app')
