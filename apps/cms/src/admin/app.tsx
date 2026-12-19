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
    'carsua.menu.mainAdmin': 'Site admin'
  },
  uk: {
    'Auth.form.welcome.title': 'Cars UA CMS',
    'Auth.form.welcome.subtitle': 'Увійдіть, щоб керувати контентом carsua.app',
    'app.components.LeftMenu.navbrand.title': 'Cars UA',
    'app.components.LeftMenu.navbrand.workplace': 'CMS',
    'carsua.menu.mainAdmin': 'Адмінка сайту'
  },
  ru: {
    'Auth.form.welcome.title': 'Cars UA CMS',
    'Auth.form.welcome.subtitle': 'Войдите, чтобы управлять контентом carsua.app',
    'app.components.LeftMenu.navbrand.title': 'Cars UA',
    'app.components.LeftMenu.navbrand.workplace': 'CMS',
    'carsua.menu.mainAdmin': 'Админка сайта'
  }
}

// The site's own admin (apps/web /admin). An absolute https `to` is rendered by Strapi's main nav as a plain anchor (MainNav/NavLink.mjs `isExternalLink`), so the click leaves the SPA in the same tab; no `Component`, so no route is registered.
const SITE_ADMIN_URL = 'https://carsua.app/admin'

// Own inline icon: `@strapi/icons` is not a declared dependency of this app (npm lockfile of its own), the nav accepts any component.
const SiteAdminIcon = (props: Record<string, unknown>) =>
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
    createElement('path', { d: 'M7 17 17 7M8 7h9v9' })
  )

export default {
  register(app: StrapiApp) {
    app.addMenuLink({
      to: SITE_ADMIN_URL,
      icon: SiteAdminIcon,
      intlLabel: { id: 'carsua.menu.mainAdmin', defaultMessage: 'Site admin' },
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
