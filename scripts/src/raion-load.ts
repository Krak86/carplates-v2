/**
 * Reference data of the raion level (docs/gis-plan.md stage 2): the shapes into `geo.raion` (from the map's GeoJSON) and the
 * KOATUU crosswalk CSV into `registry.koatuu_raion`. Both tables are replaced whole, so they always match the committed files.
 */
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { koatuuRaion } from '@carplates/db'
import type { Db } from '@carplates/db'
import { sql } from 'drizzle-orm'
import { z } from 'zod'

import { readCsv } from './csv-io.js'

const GEOJSON = fileURLToPath(new URL('../../apps/web/public/ukraine-alarm-raions.geojson', import.meta.url))
export const KOATUU_RAION_CSV = fileURLToPath(new URL('../seed-data/koatuu-raion.csv.gz', import.meta.url))
const BATCH = 2000

const shapesSchema = z.object({
  features: z.array(
    z.object({
      properties: z.object({ o: z.string().min(1), n: z.string().min(1) }),
      geometry: z.object({ type: z.enum(['Polygon', 'MultiPolygon']), coordinates: z.array(z.unknown()) })
    })
  )
})

const rowSchema = z.object({
  koatuu: z.string().regex(/^\d{10}$/),
  oblast: z.string().min(1),
  raion: z.string().min(1),
  method: z.string().min(1)
})

/** Replaces `geo.raion` and `registry.koatuu_raion` in one transaction. */
export async function loadRaionReference(db: Db, csvPath: string = KOATUU_RAION_CSV): Promise<void> {
  const csv = await readCsv(csvPath)
  if (!csv) throw new Error(`no crosswalk CSV at ${csvPath}`)
  const rows = z.array(rowSchema).min(1).parse(csv.records)
  const shapes = shapesSchema.parse(JSON.parse(await readFile(GEOJSON, 'utf8'))).features

  await db.transaction(async tx => {
    await tx.execute(sql`TRUNCATE geo.raion, registry.koatuu_raion`)
    for (const { properties, geometry } of shapes) {
      // The map's rings are wound for d3; PostGIS ignores winding, MakeValid repairs what simplification left behind.
      await tx.execute(sql`
        INSERT INTO geo.raion (oblast, name, geom)
        VALUES (${properties.o}, ${properties.n},
          ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(geometry)}), 4326)), 3)))
      `)
    }
    for (let i = 0; i < rows.length; i += BATCH) await tx.insert(koatuuRaion).values(rows.slice(i, i + BATCH))
  })
  console.log(`loaded ${shapes.length} raion shape(s) and ${rows.length} KOATUU code(s)`)
}
