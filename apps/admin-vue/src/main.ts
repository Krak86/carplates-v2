// Must stay the first import (CSP: Zod runs jitless; see the file).
import '@/core/zod-config'

import { createPinia } from 'pinia'
import { createApp } from 'vue'

import App from '@/App.vue'
import { router } from '@/router'

import '@/styles.css'

createApp(App).use(createPinia()).use(router).mount('#app')
