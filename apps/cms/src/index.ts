import type { Core } from '@strapi/strapi'
import { DEFAULT_LOCALE, type LocaleStore, syncLocales } from './bootstrap/locales'
import { type PermissionStore, syncPublicPermissions } from './bootstrap/permissions'
import { closeRegistration, type SettingsStore } from './bootstrap/registration'
import {
  createPublishDispatcher,
  PUBLISH_EVENTS,
  type PublishDispatcher,
  readPublishHooksConfig
} from './utils/publish-hooks'

const localeStore = (strapi: Core.Strapi): LocaleStore => {
  const locales = strapi.plugin('i18n').service('locales')
  return {
    codes: async () => (await locales.find()).map((l: { code: string }) => l.code),
    create: async locale => {
      await locales.create(locale)
    },
    getDefault: async () => (await locales.getDefaultLocale()) as string | undefined,
    setDefault: code => locales.setDefaultLocale({ code })
  }
}

const publicPermissionStore = async (strapi: Core.Strapi): Promise<PermissionStore> => {
  const role = await strapi.db.query('plugin::users-permissions.role').findOne({ where: { type: 'public' } })
  if (!role) throw new Error('users-permissions: the public role does not exist')
  const permissions = strapi.db.query('plugin::users-permissions.permission')
  return {
    list: () => permissions.findMany({ where: { role: role.id } }),
    add: async action => {
      await permissions.create({ data: { action, role: role.id } })
    },
    remove: async id => {
      await permissions.delete({ where: { id } })
    }
  }
}

const usersPermissionsSettings = (strapi: Core.Strapi): SettingsStore => {
  const store = strapi.store({ type: 'plugin', name: 'users-permissions', key: 'advanced' })
  return {
    get: async () => (await store.get({})) as Record<string, unknown> | null | undefined,
    set: value => store.set({ value })
  }
}

// Publish webhooks (plan 3.7): off unless CMS_PUBLISH_HOOKS=true. Module-level so `destroy` can drop a pending call.
let publishDispatcher: PublishDispatcher | undefined

export default {
  register() {},

  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    const locales = await syncLocales(localeStore(strapi))
    if (locales.created.length > 0)
      strapi.log.info(`i18n: created locales ${locales.created.join(', ')} (default ${DEFAULT_LOCALE})`)
    const permissions = await syncPublicPermissions(await publicPermissionStore(strapi))
    if (permissions.added.length > 0) strapi.log.info(`public role: granted ${permissions.added.join(', ')}`)
    if (permissions.removed.length > 0) strapi.log.warn(`public role: revoked ${permissions.removed.join(', ')}`)
    if (await closeRegistration(usersPermissionsSettings(strapi)))
      strapi.log.info('users-permissions: public registration turned off')

    const hooks = readPublishHooksConfig(process.env)
    if (hooks.enabled) {
      const dispatcher = createPublishDispatcher(hooks, {
        fetch: (url, init) => fetch(url, init),
        log: { info: message => strapi.log.info(message), warn: message => strapi.log.warn(message) }
      })
      for (const event of PUBLISH_EVENTS)
        strapi.eventHub.on(event, async payload => dispatcher.handle(payload as { uid?: string }))
      publishDispatcher = dispatcher
      const targets = [hooks.pagesUrl && 'pages', hooks.next && 'next'].filter(Boolean).join(', ')
      strapi.log.info(`publish hooks: on (${targets})`)
    }
  },

  destroy() {
    publishDispatcher?.stop()
  }
}
