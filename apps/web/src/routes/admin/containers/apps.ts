/** The apps behind the cards of `/admin`: where each one is hosted and which images it depends on. */

export const ADMIN_APPS = [
  {
    id: 'ng',
    logo: '/icons/apps/angular.svg',
    stack: 'Angular, Apollo GraphQL',
    hosting: 'static',
    images: ['caddy', 'api', 'postgres', 'ingest']
  },
  {
    id: 'vue',
    logo: '/icons/apps/vue.svg',
    stack: 'Vue 3, Pinia, TanStack Query',
    hosting: 'static',
    images: ['caddy', 'api', 'cms', 'postgres']
  },
  {
    id: 'console',
    logo: '/icons/apps/next.ico',
    stack: 'Next.js, Better Auth',
    hosting: 'vps',
    images: ['caddy', 'console', 'api', 'cms', 'postgres']
  },
  {
    id: 'cms',
    logo: '/icons/apps/strapi.svg',
    stack: 'Strapi 5',
    hosting: 'vps',
    images: ['caddy', 'cms', 'postgres']
  },
  {
    id: 'landing',
    logo: '/icons/apps/astro.svg',
    stack: 'Astro',
    hosting: 'pages',
    // Read at build time only: visitors get static files from Cloudflare.
    images: ['cms', 'api']
  },
  {
    id: 'wp',
    logo: '/icons/apps/wordpress.png',
    stack: 'WordPress, PHP, MariaDB',
    hosting: 'vps',
    images: ['caddy', 'wp', 'wp-db', 'wp-cli', 'api']
  },
  {
    id: 'partners',
    logo: '/icons/apps/dotnet.svg',
    stack: '.NET 10, Blazor',
    hosting: 'vps',
    images: ['caddy', 'partners', 'api', 'postgres']
  }
] as const

export type AdminAppId = (typeof ADMIN_APPS)[number]['id']

export const appsUsing = (image: string): AdminAppId[] =>
  ADMIN_APPS.filter(app => (app.images as readonly string[]).includes(image)).map(app => app.id)
