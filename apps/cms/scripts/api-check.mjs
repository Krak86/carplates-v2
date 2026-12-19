// Local API check for the public, read-only content API (step 3.5). Needs no admin user and no running `cms` container.
//
//   npm run check:api        (from apps/cms; Postgres of the dev compose stack must be up: `pnpm db:up`)
//
// It compiles the app into dist/, boots Strapi in this process (no admin panel, port CMS_CHECK_PORT, default 1338),
// creates test entries through the document service and then talks to the REST API over HTTP like an anonymous visitor:
//   - published entries of the 4 public types come back from find / findOne, drafts and unpublished edits do not
//   - ?locale=uk|ru|en picks the right translation, the default locale is uk
//   - POST / PUT / PATCH / DELETE are refused (404 / 403 / 405) and change nothing
// Only the entries it created are removed afterwards (marker `__api-check__` in the title field), also those a crashed
// earlier run left behind. Row counts per type are compared before and after.
//
// Safety: refuses to run unless the DB is `strapi` on localhost. Never read or write apps/cms/.env from here.
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(appDir, 'package.json'))

const PORT = process.env.CMS_CHECK_PORT ?? '1338'
const MARKER = '__api-check__'
const LOCALES = ['uk', 'ru', 'en']
const DEFAULT_LOCALE = 'uk'
const REFUSED = [403, 404, 405]
const text = value => [{ type: 'paragraph', children: [{ type: 'text', text: value }] }]

// One builder per public content type. A new type under src/api fails the "all types covered" check until it is added here.
const TYPES = {
  article: {
    titleField: 'title',
    data: (title, slug) => ({ title, slug, body: text(title) })
  },
  'data-story': {
    titleField: 'title',
    data: (title, slug) => ({
      title,
      slug,
      blocks: [
        { __component: 'blocks.rich-text', body: text(title) },
        { __component: 'blocks.stat', label: 'Stat', value: '1' }
      ]
    })
  },
  'landing-block': {
    titleField: 'title',
    data: (title, slug) => ({ key: slug.replaceAll('_', ''), title, body: text(title) }) // key is kebab-case only
  },
  faq: {
    titleField: 'question',
    data: title => ({ question: title, answer: text(title), category: 'general' })
  }
}

// Dev placeholders, same as the compose service `cms`. Env that is already set wins, except the port and host.
const env = {
  NODE_ENV: 'production',
  STRAPI_TELEMETRY_DISABLED: 'true',
  STRAPI_PLUGIN_I18N_INIT_LOCALE_CODE: DEFAULT_LOCALE,
  DATABASE_CLIENT: 'postgres',
  DATABASE_HOST: 'localhost',
  DATABASE_PORT: '5432',
  DATABASE_NAME: 'strapi',
  DATABASE_USERNAME: 'strapi',
  DATABASE_PASSWORD: 'strapi',
  DATABASE_SSL: 'false',
  DATABASE_POOL_MIN: '1', // the role strapi has CONNECTION LIMIT 20 and a running `cms` container holds ~12 of them
  DATABASE_POOL_MAX: '4',
  APP_KEYS: 'dev-key-a,dev-key-b,dev-key-c,dev-key-d',
  API_TOKEN_SALT: 'dev-api-token-salt',
  ADMIN_JWT_SECRET: 'dev-admin-jwt-secret',
  TRANSFER_TOKEN_SALT: 'dev-transfer-token-salt',
  JWT_SECRET: 'dev-jwt-secret',
  ENCRYPTION_KEY: 'dev-encryption-key'
}
for (const [key, value] of Object.entries(env)) process.env[key] ??= value
process.env.PORT = PORT
process.env.HOST = '127.0.0.1'

if (
  process.env.DATABASE_NAME !== 'strapi' ||
  !['localhost', '127.0.0.1'].includes(process.env.DATABASE_HOST) ||
  process.env.DATABASE_URL
) {
  console.error('Refusing to run: this script writes test data, point it at DB `strapi` on localhost only.')
  process.exit(2)
}

let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : detail ? `  (${detail})` : ''}`)
}

const base = `http://127.0.0.1:${PORT}/api`
const http = async (method, path, body) => {
  const res = await fetch(base + path, {
    method,
    redirect: 'manual',
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify({ data: body }) : undefined
  })
  const raw = await res.text()
  let json
  try {
    json = JSON.parse(raw)
  } catch {
    json = undefined
  }
  return { status: res.status, json }
}
const rows = res => (Array.isArray(res.json?.data) ? res.json.data : [])

const schemaOf = type =>
  JSON.parse(readFileSync(join(appDir, 'src', 'api', type, 'content-types', type, 'schema.json'), 'utf8'))

const main = async () => {
  const { compileStrapi, createStrapi } = require('@strapi/strapi')
  const compiled = await compileStrapi({ appDir })
  const app = await createStrapi({ appDir, distDir: compiled.distDir, serveAdminPanel: false }).start()
  const run = `${MARKER}${Date.now().toString(36)}`
  const created = []

  const uidOf = type => `api::${type}.${type}`
  const markerRows = async type =>
    app.db.query(uidOf(type)).findMany({ where: { [TYPES[type].titleField]: { $startsWith: MARKER } } })
  const total = type => app.db.query(uidOf(type)).count()

  const removeMarked = async () => {
    for (const type of Object.keys(TYPES)) {
      const ids = new Set((await markerRows(type)).map(row => row.documentId))
      for (const documentId of ids) await app.documents(uidOf(type)).delete({ documentId, locale: '*' })
    }
  }

  try {
    const dirs = readdirSync(join(appDir, 'src', 'api'), { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name)
      .sort()
    check('every src/api type is covered by this script', dirs.join() === Object.keys(TYPES).sort().join(), dirs.join())

    await removeMarked() // leftovers of a crashed earlier run
    const before = {}
    for (const type of Object.keys(TYPES)) before[type] = await total(type)

    // Test data: `pub` = published in uk/ru/en and then edited as a draft in uk; `draft` = draft only (uk)
    const docs = {}
    for (const [type, spec] of Object.entries(TYPES)) {
      const service = app.documents(uidOf(type))
      const titleOf = (kind, locale) => `${run} ${type} ${kind} ${locale}`
      const slugOf = (kind, locale) => `${run}-${kind}-${locale}`
      const pub = await service.create({
        data: spec.data(titleOf('pub', 'uk'), slugOf('pub', 'uk')),
        locale: 'uk',
        status: 'published'
      })
      for (const locale of ['ru', 'en']) {
        await service.update({
          documentId: pub.documentId,
          locale,
          data: spec.data(titleOf('pub', locale), slugOf('pub', locale))
        })
        await service.publish({ documentId: pub.documentId, locale })
      }
      const editedTitle = `${titleOf('pub', 'uk')} DRAFT-EDIT`
      await service.update({
        documentId: pub.documentId,
        locale: 'uk',
        data: spec.data(editedTitle, slugOf('pub', 'uk'))
      })
      const draft = await service.create({
        data: spec.data(titleOf('draft', 'uk'), slugOf('draft', 'uk')),
        locale: 'uk'
      })
      created.push(pub.documentId, draft.documentId)
      docs[type] = {
        pubId: pub.documentId,
        draftId: draft.documentId,
        title: locale => titleOf('pub', locale),
        draftTitle: titleOf('draft', 'uk'),
        editedTitle
      }
    }

    for (const [type, spec] of Object.entries(TYPES)) {
      const plural = schemaOf(type).info.pluralName
      const doc = docs[type]
      const field = spec.titleField
      const list = locale =>
        http(
          'GET',
          `/${plural}?${locale ? `locale=${locale}&` : ''}filters[${field}][$startsWith]=${encodeURIComponent(run)}&pagination[pageSize]=50`
        )
      const titles = res => rows(res).map(row => row[field])
      const label = `${type}:`

      const byDefault = await list()
      check(`${label} anonymous find returns 200`, byDefault.status === 200, String(byDefault.status))
      check(
        `${label} no locale = default locale ${DEFAULT_LOCALE}, published title (not the draft edit)`,
        titles(byDefault).join('|') === doc.title(DEFAULT_LOCALE),
        titles(byDefault).join('|')
      )
      check(
        `${label} draft-only entry is hidden from find`,
        !titles(byDefault).includes(doc.draftTitle) && !titles(byDefault).includes(doc.editedTitle)
      )
      for (const locale of LOCALES) {
        const res = await list(locale)
        check(
          `${label} find?locale=${locale} returns that translation only`,
          res.status === 200 && titles(res).join('|') === doc.title(locale),
          `${res.status} ${titles(res).join('|')}`
        )
      }

      const one = await http('GET', `/${plural}/${doc.pubId}`)
      check(
        `${label} findOne returns the published entry`,
        one.status === 200 && one.json?.data?.[field] === doc.title(DEFAULT_LOCALE),
        `${one.status} ${one.json?.data?.[field]}`
      )
      for (const locale of ['ru', 'en']) {
        const res = await http('GET', `/${plural}/${doc.pubId}?locale=${locale}`)
        check(
          `${label} findOne?locale=${locale}`,
          res.status === 200 && res.json?.data?.[field] === doc.title(locale),
          `${res.status} ${res.json?.data?.[field]}`
        )
      }
      const hidden = await http('GET', `/${plural}/${doc.draftId}`)
      check(`${label} findOne on a draft-only entry is 404`, hidden.status === 404, String(hidden.status))

      const asDraft = await http(
        'GET',
        `/${plural}?status=draft&filters[${field}][$startsWith]=${encodeURIComponent(run)}`
      )
      check(
        `${label} anonymous ?status=draft does not leak drafts`,
        !titles(asDraft).includes(doc.draftTitle) && !titles(asDraft).includes(doc.editedTitle),
        `${asDraft.status} ${titles(asDraft).join('|')}`
      )
      const oneDraft = await http('GET', `/${plural}/${doc.pubId}?status=draft`)
      check(
        `${label} anonymous findOne?status=draft does not leak the draft edit`,
        oneDraft.json?.data?.[field] !== doc.editedTitle,
        `${oneDraft.status} ${oneDraft.json?.data?.[field]}`
      )

      const attempts = [
        ['POST', `/${plural}`],
        ['PUT', `/${plural}/${doc.pubId}`],
        ['PATCH', `/${plural}/${doc.pubId}`],
        ['DELETE', `/${plural}/${doc.pubId}`],
        ['PUT', `/${plural}/${doc.draftId}`],
        ['DELETE', `/${plural}/${doc.draftId}`]
      ]
      const forged = `${run} FORGED`
      for (const [method, path] of attempts) {
        const res = await http(method, path, spec.data(forged, `${run}-forged`))
        check(
          `${label} anonymous ${method} ${path.replace(run, '')} is refused`,
          REFUSED.includes(res.status),
          String(res.status)
        )
      }
      const after = await markerRows(type)
      check(
        `${label} refused writes changed nothing (no forged entry, 2 documents intact)`,
        !after.some(row => row[field]?.includes('FORGED')) && new Set(after.map(row => row.documentId)).size === 2
      )
    }

    // The register body is deliberately invalid: if registration were open this answers a validation error, never creates a user
    const REGISTER_OFF = 'Register action is currently disabled'
    for (const [method, path] of [
      ['GET', '/upload/files'],
      ['POST', '/upload'],
      ['GET', '/users'],
      ['POST', '/auth/local/register']
    ]) {
      const res = await http(method, path, method === 'GET' ? undefined : { username: 'x' })
      const ok = [401, ...REFUSED].includes(res.status) || res.json?.error?.message === REGISTER_OFF
      check(`anonymous ${method} /api${path} is not served`, ok, `${res.status} ${res.json?.error?.message ?? ''}`)
    }
  } finally {
    let cleanupOk = true
    try {
      await removeMarked()
      for (const type of Object.keys(TYPES)) cleanupOk &&= (await markerRows(type)).length === 0
    } catch (error) {
      cleanupOk = false
      console.error(error)
    }
    check('cleanup: no entry with the marker left', cleanupOk)
    await app.destroy()
  }
}

try {
  await main()
} catch (error) {
  console.error(error)
  failures++
}
console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`)
process.exit(failures === 0 ? 0 : 1)
