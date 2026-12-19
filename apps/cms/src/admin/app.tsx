import type { StrapiApp } from '@strapi/strapi/admin'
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
    'app.components.LeftMenu.navbrand.workplace': 'CMS'
  },
  uk: {
    'Auth.form.welcome.title': 'Cars UA CMS',
    'Auth.form.welcome.subtitle': 'Увійдіть, щоб керувати контентом carsua.app',
    'app.components.LeftMenu.navbrand.title': 'Cars UA',
    'app.components.LeftMenu.navbrand.workplace': 'CMS'
  },
  ru: {
    'Auth.form.welcome.title': 'Cars UA CMS',
    'Auth.form.welcome.subtitle': 'Войдите, чтобы управлять контентом carsua.app',
    'app.components.LeftMenu.navbrand.title': 'Cars UA',
    'app.components.LeftMenu.navbrand.workplace': 'CMS'
  }
}

export default {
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
