import '@/core/zod-config' // first: see the comment in that file
import { bootstrapApplication } from '@angular/platform-browser'

import { appConfig } from '@/app.config'
import { App } from '@/app'

bootstrapApplication(App, appConfig).catch((err: unknown) => {
  console.error(err)
})
