import { join } from 'node:path'

/** `scripts/`: the cwd of every `tsx` job. */
export const SCRIPTS_DIR = join(import.meta.dirname, '..', '..')
/** The repository root: the cwd of every `pnpm <script>` and `docker compose` step. */
export const ROOT_DIR = join(SCRIPTS_DIR, '..')

/** Compose files, relative to `ROOT_DIR` (steps run there, so the command lines carry no absolute, space-prone paths). */
export const COMPOSE_DEV = 'infra/docker-compose.yml'
export const COMPOSE_ALPR = 'infra/docker-compose.alpr.yml'
export const COMPOSE_ASR = 'infra/docker-compose.asr.yml'
