/** Static facts about every image of the project: the live status file only knows what runs on the server. */

export const GROUPS = ['edge', 'apps', 'ai', 'data', 'wordpress', 'logs', 'jobs', 'dev'] as const
export type Group = (typeof GROUPS)[number]

export type Where = 'prod' | 'local' | 'both'

export type CatalogEntry = {
  /** Compose service name (`api` stands for both colours). */
  id: string
  group: Group
  where: Where
  /** Not a long-running service: started for one task. */
  onDemand?: boolean
  stack: string
  /** Day of the first commit that had it in `infra/docker-compose*.yml`, and that commit. */
  added: string
  commit: string
  /** Services it opens connections to. */
  talksTo: readonly string[]
}

export const CATALOG: readonly CatalogEntry[] = [
  {
    id: 'postgres',
    group: 'data',
    where: 'both',
    stack: 'PostgreSQL 18 + pgvector',
    added: '2026-09-09',
    commit: 'dd5c0b92',
    talksTo: []
  },
  {
    id: 'alpr',
    group: 'ai',
    where: 'both',
    stack: 'Python, FastAPI, ONNX Runtime',
    added: '2026-09-27',
    commit: 'de276b38',
    talksTo: []
  },
  {
    id: 'mailpit',
    group: 'dev',
    where: 'local',
    stack: 'Mailpit (SMTP catcher)',
    added: '2026-10-13',
    commit: '47c8c6d7',
    talksTo: []
  },
  {
    id: 'caddy',
    group: 'edge',
    where: 'prod',
    stack: 'Caddy 2',
    added: '2026-10-15',
    commit: 'b0def816',
    talksTo: ['api', 'partners', 'cms', 'console', 'wp']
  },
  {
    id: 'api',
    group: 'apps',
    where: 'prod',
    stack: 'Node 24, NestJS, Fastify; React SPA files',
    added: '2026-10-15',
    commit: 'b0def816',
    talksTo: ['postgres', 'redis', 'alpr', 'asr', 'llm', 'loki']
  },
  {
    id: 'ingest',
    group: 'jobs',
    where: 'prod',
    onDemand: true,
    stack: 'Node, TypeScript CLIs (cron)',
    added: '2026-10-28',
    commit: 'e22cccd4',
    talksTo: ['postgres']
  },
  {
    id: 'redis',
    group: 'data',
    where: 'both',
    stack: 'Redis 8',
    added: '2026-11-22',
    commit: '40d2bbb5',
    talksTo: []
  },
  {
    id: 'loki',
    group: 'logs',
    where: 'both',
    stack: 'Grafana Loki',
    added: '2026-11-27',
    commit: 'cea5b871',
    talksTo: []
  },
  {
    id: 'vector',
    group: 'logs',
    where: 'both',
    stack: 'Vector (Rust)',
    added: '2026-11-27',
    commit: 'cea5b871',
    talksTo: ['loki']
  },
  {
    id: 'cms',
    group: 'apps',
    where: 'both',
    stack: 'Strapi (Node)',
    added: '2026-12-19',
    commit: '76f5b833',
    talksTo: ['postgres']
  },
  {
    id: 'console',
    group: 'apps',
    where: 'prod',
    stack: 'Next.js (Node)',
    added: '2026-12-25',
    commit: 'fb9484bb',
    talksTo: ['caddy', 'cms']
  },
  {
    id: 'llm',
    group: 'ai',
    where: 'prod',
    stack: 'llama.cpp, Gemma 4 E2B',
    added: '2026-12-28',
    commit: 'ba12782f',
    talksTo: []
  },
  {
    id: 'wp',
    group: 'wordpress',
    where: 'both',
    stack: 'WordPress, PHP-FPM 8.4',
    added: '2026-12-28',
    commit: '602a06b8',
    talksTo: ['wp-db']
  },
  {
    id: 'wp-db',
    group: 'wordpress',
    where: 'both',
    stack: 'MariaDB 12',
    added: '2026-12-28',
    commit: '602a06b8',
    talksTo: []
  },
  {
    id: 'wp-cli',
    group: 'wordpress',
    where: 'both',
    onDemand: true,
    stack: 'WP-CLI',
    added: '2026-12-28',
    commit: '602a06b8',
    talksTo: ['wp-db']
  },
  {
    id: 'wp-web',
    group: 'wordpress',
    where: 'local',
    stack: 'Caddy 2',
    added: '2026-12-28',
    commit: '2346bae5',
    talksTo: ['wp']
  },
  {
    id: 'partners',
    group: 'apps',
    where: 'both',
    stack: '.NET 10, Blazor',
    added: '2026-12-29',
    commit: '66088fd3',
    talksTo: ['caddy']
  },
  {
    id: 'asr',
    group: 'ai',
    where: 'both',
    stack: 'Rust, TinyASR',
    added: '2026-12-31',
    commit: '8fd7a9f7',
    talksTo: []
  }
]

/** `api-blue` / `api-green` are two copies of one catalog entry. */
export const catalogId = (service: string): string => (service.startsWith('api-') ? 'api' : service)

export const usedBy = (id: string): string[] => CATALOG.filter(e => e.talksTo.includes(id)).map(e => e.id)

/**
 * Public request paths behind Caddy, as `infra/Caddyfile` routes them. An array step is several services the previous
 * one calls side by side. A name that is not a catalog id is plain text.
 */
export const ROUTES: readonly { from: string; steps: readonly (string | readonly string[])[] }[] = [
  { from: 'carsua.app', steps: ['api', ['postgres', 'redis', 'alpr', 'asr', 'llm', 'loki']] },
  { from: 'carsua.app/admin-ng, /admin-vue', steps: ['static files (Angular, Vue)'] },
  { from: 'carsua.app/partners', steps: ['partners', 'caddy', 'api'] },
  { from: 'cms.carsua.app', steps: ['cms', 'postgres'] },
  { from: 'console.carsua.app', steps: ['console', 'caddy', 'api'] },
  { from: 'wp.carsua.app', steps: ['wp', 'wp-db'] }
]
