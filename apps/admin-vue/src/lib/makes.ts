import { z } from 'zod'

import { fetchGraphql } from '@/lib/graphql'
import { MakesDocument } from '@/graphql/generated'
import type { MakesQuery } from '@/graphql/generated'

/** Must produce `MakesQuery` exactly (checked by the type of `fetchGraphql`). */
export const makesQuerySchema: z.ZodType<MakesQuery> = z.object({
  makes: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      cars: z.number().int().min(0),
      modelCount: z.number().int().min(0)
    })
  )
})

export type Make = MakesQuery['makes'][number]

/** Every make of the catalog, biggest first (the order the API gives). */
export async function fetchMakes(signal?: AbortSignal): Promise<Make[]> {
  const data = await fetchGraphql(MakesDocument, makesQuerySchema, undefined, signal)
  return data.makes
}
