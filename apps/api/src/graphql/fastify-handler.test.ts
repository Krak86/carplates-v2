import { ApolloServer } from '@apollo/server'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { afterEach, describe, expect, it } from 'vitest'

import { handleGraphql } from './fastify-handler.js'
import { buildSchema } from './schema.js'
import type { GraphqlContext } from './schema.js'

const catalog = {
  makes: () =>
    Promise.resolve([
      { make: 'bmw', makeName: 'BMW', n: 100, modelCount: 2, topBrand: 'BMW', indexable: true },
      { make: 'audi', makeName: 'Audi', n: 50, modelCount: 1, topBrand: 'AUDI', indexable: true }
    ]),
  make: (slug: string) =>
    Promise.resolve(
      slug === 'bmw'
        ? {
            make: 'bmw',
            makeName: 'BMW',
            n: 100,
            modelCount: 2,
            topBrand: 'BMW',
            indexable: true,
            models: [
              { model: '3series', modelName: '3 Series', n: 60, yearMin: 2000, yearMax: 2020 },
              { model: 'x5', modelName: 'X5', n: 40, yearMin: 2005, yearMax: 2021 }
            ]
          }
        : null
    )
}

let app: FastifyInstance | null = null
let server: ApolloServer<GraphqlContext> | null = null

async function start(): Promise<FastifyInstance> {
  server = new ApolloServer<GraphqlContext>({ schema: buildSchema({ catalog }) })
  await server.start()
  const fastify = Fastify()
  const route = (req: Parameters<typeof handleGraphql>[1], reply: Parameters<typeof handleGraphql>[2]) =>
    handleGraphql(server!, req, reply, () => Promise.resolve({ sessionUser: null }))
  fastify.get('/api/graphql', route)
  fastify.post('/api/graphql', route)
  await fastify.ready()
  app = fastify
  return fastify
}

afterEach(async () => {
  await app?.close()
  await server?.stop()
  app = null
  server = null
})

describe('handleGraphql', () => {
  it('answers a POST query with the catalog makes and their models', async () => {
    const fastify = await start()
    const res = await fastify.inject({
      method: 'POST',
      url: '/api/graphql',
      payload: { query: '{ makes { id name models { id name } } }' }
    })
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toContain('application/json')
    const body = res.json<{ data: { makes: { id: string; models: { id: string }[] }[] } }>()
    expect(body.data.makes.map(m => m.id)).toEqual(['bmw', 'audi'])
    expect(body.data.makes[0]?.models.map(m => m.id)).toEqual(['3series', 'x5'])
    expect(body.data.makes[1]?.models).toEqual([])
  })

  it('answers a GET query from the query string', async () => {
    const fastify = await start()
    const res = await fastify.inject({
      method: 'GET',
      url: '/api/graphql?query=' + encodeURIComponent('{ makes { name } }'),
      // Apollo's CSRF prevention requires a preflighted-only header on GET.
      headers: { 'apollo-require-preflight': 'true' }
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ data: { makes: [{ name: 'BMW' }, { name: 'Audi' }] } })
  })

  it('reports a validation error as a 400', async () => {
    const fastify = await start()
    const res = await fastify.inject({ method: 'POST', url: '/api/graphql', payload: { query: '{ nope }' } })
    expect(res.statusCode).toBe(400)
  })
})
