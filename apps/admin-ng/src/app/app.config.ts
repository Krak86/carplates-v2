import { provideHttpClient } from '@angular/common/http'
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core'
import { provideRouter, withComponentInputBinding } from '@angular/router'
import { provideApollo } from 'apollo-angular'

import { routes } from '@/app.routes'
import { apolloOptions } from '@/core/apollo'

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(),
    provideRouter(routes, withComponentInputBinding()),
    provideApollo(apolloOptions)
  ]
}
