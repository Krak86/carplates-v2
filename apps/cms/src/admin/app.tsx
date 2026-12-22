import type { StrapiApp } from '@strapi/strapi/admin'
import { createElement } from 'react'
import authLogo from './extensions/logo-auth.png'
import menuLogo from './extensions/logo-menu.png'

// Brand: the same blue as the main app (apps/web `--color-primary`: hsl(222 89% 55%) light, hsl(217 91% 65%) dark) and its logo.
// Hex on purpose: the Strapi design system feeds these tokens through styled-components, so there is no sRGB fallback slot like in our CSS.
// Only the tokens we change are listed; Strapi merges them into its light / dark theme.
const lightColors = {
  primary100: '#ecf1fe',
  primary200: '#d8e3fd',
  primary500: '#2663f2',
  primary600: '#2663f2',
  primary700: '#0d4fe7',
  buttonPrimary500: '#2663f2',
  buttonPrimary600: '#0d4fe7'
}

const darkColors = {
  primary500: '#5593f7',
  primary600: '#5593f7',
  primary700: '#327df5',
  buttonPrimary500: '#5593f7',
  buttonPrimary600: '#327df5'
}

// UI strings use "-" not an em dash. Keys are Strapi's own (node_modules/@strapi/admin translations/en.json).
const brandStrings = {
  en: {
    'Auth.form.welcome.title': 'Cars UA CMS',
    'Auth.form.welcome.subtitle': 'Log in to manage the content of carsua.app',
    'app.components.LeftMenu.navbrand.title': 'Cars UA',
    'app.components.LeftMenu.navbrand.workplace': 'CMS',
    'carsua.menu.site': 'Site',
    'carsua.menu.mainAdmin': 'Site admin',
    'carsua.menu.vueAdmin': 'Vue admin'
  },
  uk: {
    'Auth.form.welcome.title': 'Cars UA CMS',
    'Auth.form.welcome.subtitle': 'Увійдіть, щоб керувати контентом carsua.app',
    'app.components.LeftMenu.navbrand.title': 'Cars UA',
    'app.components.LeftMenu.navbrand.workplace': 'CMS',
    'carsua.menu.site': 'Сайт',
    'carsua.menu.mainAdmin': 'Адмінка сайту',
    'carsua.menu.vueAdmin': 'Vue-адмінка'
  },
  ru: {
    'Auth.form.welcome.title': 'Cars UA CMS',
    'Auth.form.welcome.subtitle': 'Войдите, чтобы управлять контентом carsua.app',
    'app.components.LeftMenu.navbrand.title': 'Cars UA',
    'app.components.LeftMenu.navbrand.workplace': 'CMS',
    'carsua.menu.site': 'Сайт',
    'carsua.menu.mainAdmin': 'Админка сайта',
    'carsua.menu.vueAdmin': 'Vue-админка'
  }
}

// The main site and its own admin (apps/web /admin). Local Strapi (any localhost port) links the local site (`pnpm dev`, :5173), every other host the production one. Decided at runtime from the hostname, so one build serves both. An absolute http(s) `to` is rendered by Strapi's main nav as a plain anchor (MainNav/NavLink.mjs `isExternalLink`), so the click leaves the SPA in the same tab; no `Component`, so no route is registered.
const SITE_ORIGIN = ['localhost', '127.0.0.1'].includes(window.location.hostname)
  ? 'http://localhost:5173'
  : 'https://carsua.app'
const SITE_URL = `${SITE_ORIGIN}/`
const SITE_ADMIN_URL = `${SITE_ORIGIN}/admin`
// The Vue content admin (apps/admin-vue); in local dev the site's Vite proxy forwards it to :5174.
const VUE_ADMIN_URL = `${SITE_ORIGIN}/admin-vue/`

// Own inline icons: `@strapi/icons` is not a declared dependency of this app (npm lockfile of its own), the nav accepts any component.
const makeIcon = (path: string) => (props: Record<string, unknown>) =>
  createElement(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 2,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      ...props
    },
    createElement('path', { d: path })
  )
const SiteIcon = makeIcon(
  'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.300 6.300-3.800 9c-2.500-2.700-3.800-5.700-3.800-9s1.300-6.300 3.800-9'
)
const SiteAdminIcon = makeIcon('M7 17 17 7M8 7h9v9')
const VueAdminIcon = makeIcon('M4 5h5l3 5 3-5h5L12 20 4 5Z')

export default {
  register(app: StrapiApp) {
    app.addMenuLink({
      to: SITE_URL,
      icon: SiteIcon,
      intlLabel: { id: 'carsua.menu.site', defaultMessage: 'Site' },
      permissions: []
    })
    app.addMenuLink({
      to: SITE_ADMIN_URL,
      icon: SiteAdminIcon,
      intlLabel: { id: 'carsua.menu.mainAdmin', defaultMessage: 'Site admin' },
      permissions: []
    })
    app.addMenuLink({
      to: VUE_ADMIN_URL,
      icon: VueAdminIcon,
      intlLabel: { id: 'carsua.menu.vueAdmin', defaultMessage: 'Vue admin' },
      permissions: []
    })
  },
  config: {
    locales: ['uk', 'ru'],
    auth: { logo: authLogo },
    menu: { logo: menuLogo },
    theme: { light: { colors: lightColors }, dark: { colors: darkColors } },
    translations: brandStrings,
    // Strapi's tutorials / release-notes promos have no use for a two-person admin.
    tutorials: false,
    notifications: { releases: false }
  },
  bootstrap(_app: StrapiApp) {}
}
