import { type Type } from '@nestjs/common'
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { createDb, type Db } from '@carplates/db'

import { DbModule } from '../db/db.module.js'
import { MissedModule } from '../missed/missed.module.js'
import { TEST_DB_NAME } from './int-setup.js'

/** Throws unless DATABASE_URL (set by the globalSetup) points at the dedicated test DB. Never touch the dev DB. */
export function assertTestDatabaseEnv(): string {
  const url = process.env.DATABASE_URL ?? ''
  const name = url ? decodeURIComponent(new URL(url).pathname.slice(1)) : ''
  if (name !== TEST_DB_NAME) throw new Error(`integration specs need DATABASE_URL on "${TEST_DB_NAME}", got "${name}"`)
  return url
}

/** A Nest + Fastify app with the real DbModule and the given feature modules; the caller closes it. */
export async function createIntApp(modules: Type[]): Promise<NestFastifyApplication> {
  assertTestDatabaseEnv()
  const moduleRef = await Test.createTestingModule({ imports: [DbModule, MissedModule, ...modules] }).compile()
  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter())
  await app.init()
  await app.getHttpAdapter().getInstance().ready()
  return app
}

/** A separate pool for arranging and asserting rows directly. */
export function openTestDb(): { db: Db; close: () => Promise<void> } {
  return createDb(assertTestDatabaseEnv())
}
