import './instrument.js' // Sentry — must load before anything it instruments

import multipart from '@fastify/multipart'
import { Logger } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { WsAdapter } from '@nestjs/platform-ws'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { API_MULTIPART_MAX_BYTES } from '@carplates/shared'
import { cleanupOpenApiDoc } from 'nestjs-zod'

import { AppModule } from './app.module.js'
import { RedactingLogger } from './common/redacting-logger.js'
import { registerCspParsers } from './csp/csp-parsers.js'
import { loadEnv, swaggerEnabled } from './env.js'
import { publicOpenApiDoc } from './openapi/public-doc.js'

async function bootstrap(): Promise<void> {
  const env = loadEnv()

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      logger: false,
      bodyLimit: 1_048_576,
      trustProxy: env.TRUST_PROXY,
      // Slow-request (slowloris) guard; the longest legit request is the largest photo upload (API_MULTIPART_MAX_BYTES).
      requestTimeout: 60_000
    }),
    // One JSON object per line in production (docker logs, grep/jq friendly); dev keeps the coloured text.
    { logger: new RedactingLogger({ json: env.NODE_ENV === 'production' }) }
  )
  app.enableShutdownHooks()
  // The racer's WebSocket (`/api/race/ws`): plain `ws` on the same HTTP server as Fastify.
  app.useWebSocketAdapter(new WsAdapter(app))
  // Baseline hardening. The full CSP (embed allowlist: YouTube, Sketchfab, Maps, PostHog) and HSTS belong on the
  // TLS-terminating proxy (Caddy). Here only a minimal fallback, set when absent, for a request that reaches the
  // origin without Caddy (security-wiki step 10). Caddy's `header` replaces values, so nothing is doubled.
  const isProd = env.NODE_ENV === 'production'
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onSend', async (_req, reply) => {
      reply.header('x-content-type-options', 'nosniff')
      if (isProd && !reply.hasHeader('strict-transport-security')) {
        reply.header('strict-transport-security', 'max-age=31536000; includeSubDomains')
      }
      // No script-src/style-src: the SPA and Swagger UI would break. Only the directives that never do.
      if (!reply.hasHeader('content-security-policy')) {
        reply.header('content-security-policy', "base-uri 'self'; object-src 'none'; frame-ancestors 'self'")
      }
      // Not when a route chose its own: shared-photo links send `no-referrer` (the token is in the URL).
      if (!reply.hasHeader('referrer-policy')) reply.header('referrer-policy', 'strict-origin-when-cross-origin')
      reply.header('x-frame-options', 'SAMEORIGIN')
    })
  await app.register(multipart, { limits: { fileSize: API_MULTIPART_MAX_BYTES, files: 1, fields: 4 } })
  registerCspParsers(app.getHttpAdapter().getInstance())
  app.enableCors({
    origin: env.NODE_ENV === 'production' ? env.PUBLIC_SITE_URL : true,
    credentials: true
  })

  const doc = cleanupOpenApiDoc(
    SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Cars UA API')
        .setDescription('Ukrainian plate + VIN lookup')
        .setVersion('0.1')
        .build()
    )
  )
  if (swaggerEnabled(env)) SwaggerModule.setup('api/docs', app, doc, { jsonDocumentUrl: 'api/docs-json' })
  // The curated subset that `/.well-known/ard.json` points agents at; JSON only, no UI. Always on (unlike Swagger).
  SwaggerModule.setup('.well-known/openapi', app, publicOpenApiDoc(doc), {
    ui: false,
    raw: ['json'],
    jsonDocumentUrl: '.well-known/openapi.json'
  })

  await app.listen({ port: env.PORT, host: '0.0.0.0' })
  new Logger('Bootstrap').log(`API listening on http://localhost:${env.PORT}`)
}

void bootstrap()
