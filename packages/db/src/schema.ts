import { sql } from 'drizzle-orm'
import {
  bigint,
  bigserial,
  boolean,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgSchema,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  uuid,
  uniqueIndex,
  vector
} from 'drizzle-orm/pg-core'

/**
 * All derived, read-only registry data lives in the `registry` schema so the
 * future `app` schema (accounts, favorites — Phase 5) can be added without
 * moving anything.
 */
export const registry = pgSchema('registry')

/** One vehicle-registration action from the data.gov.ua open dataset. */
export const registrations = registry.table(
  'registrations',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    /**
     * Normalized (Cyrillic, no spaces/slashes) — the query key. Nullable since
     * the 2026 ГСЦ МВС order №67/ОД (2026-06-29) stopped publishing plates; such
     * rows carry `vin` instead (`ck_reg_identity` requires one or the other).
     */
    plate: text('plate'),
    person: text('person'),
    regAddrKoatuu: text('reg_addr_koatuu'),
    operCode: integer('oper_code'),
    operName: text('oper_name'),
    dReg: date('d_reg'),
    depCode: text('dep_code'),
    dep: text('dep'),
    brand: text('brand'),
    model: text('model'),
    vin: text('vin'),
    makeYear: integer('make_year'),
    color: text('color'),
    kind: text('kind'),
    body: text('body'),
    purpose: text('purpose'),
    fuel: text('fuel'),
    capacity: integer('capacity'),
    /** Engine power in kW — added in the 2026 layout; the only engine figure a pure EV has. */
    powerKwt: integer('power_kwt'),
    ownWeight: integer('own_weight'),
    totalWeight: integer('total_weight'),
    /** true when `plate` was reconstructed (VIN/event match), not published as-is. */
    plateInferred: boolean('plate_inferred').notNull().default(false),
    /** CKAN resource id this row was ingested from */
    sourceResourceId: text('source_resource_id')
  },
  t => [
    index('ix_reg_plate').on(t.plate, t.dReg.desc()),
    index('ix_reg_vin')
      .on(t.vin)
      .where(sql`${t.vin} is not null`),
    // The real constraints (partial + NULLS NOT DISTINCT, PG15+) are created in
    // migrations/0001_plateless_and_power.sql — drizzle 0.45's builder can't
    // express WHERE-qualified unique indexes or that modifier together.
    uniqueIndex('ux_reg_dedupe').on(t.plate, t.dReg, t.operCode, t.vin),
    uniqueIndex('ux_reg_dedupe_vin').on(t.vin, t.dReg, t.operCode)
  ]
)
export type RegistrationRow = typeof registrations.$inferSelect
export type RegistrationInsert = typeof registrations.$inferInsert

/**
 * Latest known registration per plate — DISTINCT ON (plate) ORDER BY plate, d_reg DESC.
 * Managed by SQL migration (the DISTINCT ON is not expressible in the query
 * builder); declared `.existing()` here purely for typed reads.
 */
export const currentRegistration = registry
  .materializedView('current_registration', {
    plate: text('plate').notNull(),
    person: text('person'),
    regAddrKoatuu: text('reg_addr_koatuu'),
    operCode: integer('oper_code'),
    operName: text('oper_name'),
    dReg: date('d_reg'),
    depCode: text('dep_code'),
    dep: text('dep'),
    brand: text('brand'),
    model: text('model'),
    vin: text('vin'),
    makeYear: integer('make_year'),
    color: text('color'),
    kind: text('kind'),
    body: text('body'),
    purpose: text('purpose'),
    fuel: text('fuel'),
    capacity: integer('capacity'),
    powerKwt: integer('power_kwt'),
    ownWeight: integer('own_weight'),
    totalWeight: integer('total_weight'),
    plateInferred: boolean('plate_inferred').notNull()
  })
  .existing()

const statsMetrics = {
  totalRows: bigint('total_rows', { mode: 'number' }).notNull(),
  distinctPlates: bigint('distinct_plates', { mode: 'number' }).notNull(),
  distinctVins: bigint('distinct_vins', { mode: 'number' }).notNull()
}

/** Single-row totals — see migrations/0002_stats_rollups.sql. */
export const statsSummary = registry
  .materializedView('stats_summary', {
    ...statsMetrics,
    platelessCount: bigint('plateless_count', { mode: 'number' }).notNull()
  })
  .existing()

/** By registration-action year (`d_reg`); `year` is null for undated rows. */
export const statsByYear = registry
  .materializedView('stats_by_year', { year: integer('year'), ...statsMetrics })
  .existing()

/** Registry operations per month, group (`op_group`: new / import / resale) and cars-vs-other (`is_car`) - see migrations/0093_stats_by_month_cars.sql. */
export const statsByMonth = registry
  .materializedView('stats_by_month', {
    month: text('month').notNull(),
    opGroup: text('op_group'),
    isCar: boolean('is_car').notNull(),
    n: bigint('n', { mode: 'number' }).notNull()
  })
  .existing()

/** By oblast (plate-prefix -> `registry.plate_regions`, mirrors `REGIONS` in `@carplates/shared`). */
export const statsByRegion = registry
  .materializedView('stats_by_region', { region: text('region').notNull(), ...statsMetrics })
  .existing()

/** The one 2D rollup (region x year) — see migrations/0002_stats_rollups.sql. */
export const statsByRegionYear = registry
  .materializedView('stats_by_region_year', {
    region: text('region').notNull(),
    year: integer('year'),
    ...statsMetrics
  })
  .existing()

export const statsByBody = registry
  .materializedView('stats_by_body', { body: text('body'), ...statsMetrics })
  .existing()

export const statsByKind = registry
  .materializedView('stats_by_kind', { kind: text('kind'), ...statsMetrics })
  .existing()

export const statsByColor = registry
  .materializedView('stats_by_color', { color: text('color'), ...statsMetrics })
  .existing()

export const statsByFuel = registry
  .materializedView('stats_by_fuel', { fuel: text('fuel'), ...statsMetrics })
  .existing()

export const statsByBrand = registry
  .materializedView('stats_by_brand', { brand: text('brand'), ...statsMetrics })
  .existing()

/**
 * Imported vs. dealer-bought-domestic rollup, derived from oper_name keywords —
 * see migrations/0011_stats_by_origin.sql for the classification and its rationale.
 */
export const statsByOrigin = registry
  .materializedView('stats_by_origin', { origin: text('origin'), ...statsMetrics })
  .existing()

/** Vehicles by their latest operation code (current status) — see migrations/0059_current_oper.sql. */
export const statsByOper = registry
  .materializedView('stats_by_oper', {
    operCode: integer('oper_code').notNull(),
    operName: text('oper_name'),
    distinctPlates: bigint('distinct_plates', { mode: 'number' }).notNull()
  })
  .existing()

/** One row: first / last registration date (ISO dates) — see migrations/0086_stats_data_span.sql. */
export const statsDataSpan = registry
  .materializedView('stats_data_span', {
    firstDate: date('first_date'),
    lastDate: date('last_date')
  })
  .existing()

/** Brand x year 2D rollup — see migrations/0004_stats_by_brand.sql. */
export const statsByBrandYear = registry
  .materializedView('stats_by_brand_year', {
    brand: text('brand'),
    year: integer('year'),
    ...statsMetrics
  })
  .existing()

/**
 * Brand+model rollup backing the stats-page "top 5 models" leaderboard only
 * (~79k distinct pairs, mostly ingest noise) — see migrations/0010_stats_by_model.sql.
 */
export const statsByModel = registry
  .materializedView('stats_by_model', {
    brand: text('brand').notNull(),
    model: text('model').notNull(),
    ...statsMetrics
  })
  .existing()

/**
 * One Euro NCAP tested assessment (make/model/generation/variant) — scraped from
 * euroncap.com (no public API) via `scripts/src/euroncap.ts` and refreshed by
 * re-running it, unlike NHTSA/Pixabay which are fetched live per-request.
 * `makeKey`/`modelKey` (`@carplates/shared`) drive both the scraper's write key
 * and the API's lookup — see migrations/0005_euroncap_ratings.sql.
 */
export const euroncapRatings = registry.table(
  'euroncap_ratings',
  {
    assessmentId: text('assessment_id').primaryKey(),
    url: text('url').notNull(),
    make: text('make').notNull(),
    model: text('model').notNull(),
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    testedVariant: text('tested_variant'),
    bodyType: text('body_type'),
    ratingYear: integer('rating_year'),
    stars: smallint('stars'),
    adultOccupantPct: smallint('adult_occupant_pct'),
    childOccupantPct: smallint('child_occupant_pct'),
    vulnerableRoadUsersPct: smallint('vulnerable_road_users_pct'),
    safetyAssistPct: smallint('safety_assist_pct'),
    safetyPack: boolean('safety_pack').notNull().default(false),
    /** The frontal ("_0_") carousel shot — hotlinked from Euro NCAP's CDN, never rehosted. */
    frontImageUrl: text('front_image_url'),
    /** `{ url, test }[]` — carousel images, hotlinked. */
    images: jsonb('images').$type<{ url: string; test: string | null }[]>().notNull().default([]),
    /** YouTube video ids, played via youtube-nocookie.com — never downloaded/transcoded. */
    youtubeIds: text('youtube_ids').array().notNull().default([]),
    reportPdfUrl: text('report_pdf_url'),
    scrapedAt: timestamp('scraped_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_euroncap_make_model').on(t.makeKey, t.modelKey)]
)
export type EuroncapRatingRow = typeof euroncapRatings.$inferSelect
export type EuroncapRatingInsert = typeof euroncapRatings.$inferInsert

/**
 * One JNCAP (Japan, NASVA) tested assessment — scraped from nasva.go.jp's English mirror
 * (no public API) via `scripts/src/jncap.ts` and refreshed by re-running it, same rationale
 * as `euroncapRatings` above. `makeKey`/`modelKey` (`@carplates/shared`) drive both the
 * scraper's write key and the API's lookup — see migrations/0006_jncap_ratings.sql.
 */
export const jncapRatings = registry.table(
  'jncap_ratings',
  {
    assessmentId: text('assessment_id').primaryKey(),
    url: text('url').notNull(),
    make: text('make').notNull(),
    model: text('model').notNull(),
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    vehicleType: text('vehicle_type'),
    ratingYear: integer('rating_year'),
    stars: smallint('stars'),
    overallPct: smallint('overall_pct'),
    preventiveRank: text('preventive_rank'),
    preventivePct: smallint('preventive_pct'),
    collisionRank: text('collision_rank'),
    collisionPct: smallint('collision_pct'),
    emergencyCallType: text('emergency_call_type'),
    emergencyCallPct: smallint('emergency_call_pct'),
    /** Raw ordered `{ label, value }[]` breakdown — JNCAP's own test taxonomy, kept as-is. */
    testScores: jsonb('test_scores').$type<{ label: string; value: string }[]>().notNull().default([]),
    /** Hotlinked from NASVA's own site, never rehosted. */
    imageUrl: text('image_url'),
    youtubeId: text('youtube_id'),
    reportPdfUrl: text('report_pdf_url'),
    scrapedAt: timestamp('scraped_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_jncap_make_model').on(t.makeKey, t.modelKey)]
)
export type JncapRatingRow = typeof jncapRatings.$inferSelect
export type JncapRatingInsert = typeof jncapRatings.$inferInsert

/**
 * One C-NCAP (China, CATARC) tested car — scraped from c-ncap.org.cn's own JSON API
 * (no stable public contract, same rationale as `euroncapRatings`/`jncapRatings` above)
 * via `scripts/src/cncap.ts` and refreshed by re-running it. `makeKey`/`modelKey`
 * (`@carplates/shared`) drive both the scraper's write key and the API's lookup — see
 * migrations/0007_cncap_ratings.sql. C-NCAP's own data is Chinese-only, so `make`/`model`
 * come from a curated translation table (`scripts/src/cncap-names.ts`), not the source
 * directly — `nameZh`/`manufacturerZh` keep the original text for display and re-curation.
 */
export const cncapRatings = registry.table(
  'cncap_ratings',
  {
    assessmentId: text('assessment_id').primaryKey(),
    carId: integer('car_id').notNull(),
    make: text('make').notNull(),
    model: text('model').notNull(),
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    nameZh: text('name_zh').notNull(),
    manufacturerZh: text('manufacturer_zh'),
    vehicleClass: text('vehicle_class'),
    ratingYear: integer('rating_year'),
    /** Which shape `overallScore`/the sub-scores are in — see migration comment for why. */
    scoreUnit: text('score_unit').$type<'pct' | 'points'>().notNull(),
    overallScore: real('overall_score'),
    occupantScore: real('occupant_score'),
    vruScore: real('vru_score'),
    activeSafetyScore: real('active_safety_score'),
    scrapedAt: timestamp('scraped_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_cncap_make_model').on(t.makeKey, t.modelKey)]
)
export type CncapRatingRow = typeof cncapRatings.$inferSelect
export type CncapRatingInsert = typeof cncapRatings.$inferInsert

/**
 * One KNCAP (Korea, MOLIT/KoROAD) tested car — scraped from kncap.org's own JSON results
 * catalog via `scripts/src/kncap.ts` and refreshed by re-running it, same rationale as
 * `cncapRatings` above. `makeKey`/`modelKey` (`@carplates/shared`) drive both the scraper's
 * write key and the API's lookup — see migrations/0008_kncap_ratings.sql. KNCAP's own
 * `COMPANY_NAME`/`BRAND_NAME` are Korean-only, so `make`/`model` come from a curated
 * translation table (`scripts/src/kncap-names.ts`), not the source directly — `nameKo` keeps
 * the original text for display and re-curation. Scraped from the "current results" catalog
 * only (2021 onward) — see PLAN.md's KNCAP section for the historical-recovery gap.
 */
export const kncapRatings = registry.table(
  'kncap_ratings',
  {
    assessmentId: text('assessment_id').primaryKey(),
    idx: integer('idx').notNull(),
    make: text('make').notNull(),
    model: text('model').notNull(),
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    nameKo: text('name_ko').notNull(),
    ratingYear: integer('rating_year'),
    overallScore: real('overall_score'),
    overallClass: smallint('overall_class'),
    crashPct: real('crash_pct'),
    crashStar: smallint('crash_star'),
    pedestrianPct: real('pedestrian_pct'),
    pedestrianStar: smallint('pedestrian_star'),
    accidentPct: real('accident_pct'),
    accidentStar: smallint('accident_star'),
    imageUrl: text('image_url'),
    scrapedAt: timestamp('scraped_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_kncap_make_model').on(t.makeKey, t.modelKey)]
)
export type KncapRatingRow = typeof kncapRatings.$inferSelect
export type KncapRatingInsert = typeof kncapRatings.$inferInsert

/**
 * One row of infocar.ua's brand -> model -> version catalog (`scripts/src/infocar.ts`), per `tree`
 * (`test_drive` | `reviews`). `versionName` null = a model-level row (url is the model page). `yearTo` null with a
 * `yearFrom` = still in production. `reviewCount`/`avgRating` are model-level, reviews tree only. Links and facts
 * only — see migrations/0020_infocar_versions.sql.
 */
export const infocarVersions = registry.table(
  'infocar_versions',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    tree: text('tree').notNull(),
    brandSlug: text('brand_slug').notNull(),
    modelSlug: text('model_slug').notNull(),
    modelName: text('model_name').notNull(),
    versionName: text('version_name'),
    yearFrom: integer('year_from'),
    yearTo: integer('year_to'),
    url: text('url').notNull().unique(),
    reviewCount: integer('review_count'),
    avgRating: real('avg_rating'),
    isRu: boolean('is_ru').notNull().default(false),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_infocar_brand_model_year').on(t.brandSlug, t.modelSlug, t.yearFrom)]
)
export type InfocarVersionRow = typeof infocarVersions.$inferSelect
export type InfocarVersionInsert = typeof infocarVersions.$inferInsert

/**
 * One video from infocar.ua's `/video/` section (`scripts/src/infocar-videos.ts`), keyed by its YouTube id. `modelSlug`
 * (from the video page's canonical URL) and `year` (from the title) are null for brand-level videos. Links and facts
 * only — see migrations/0023_car_videos.sql.
 */
export const carVideos = registry.table(
  'car_videos',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    youtubeId: text('youtube_id').notNull().unique(),
    infocarVideoId: integer('infocar_video_id').notNull().unique(),
    url: text('url').notNull(),
    title: text('title').notNull(),
    thumbUrl: text('thumb_url'),
    durationS: integer('duration_s'),
    publishedAt: date('published_at', { mode: 'string' }),
    brandSlug: text('brand_slug').notNull(),
    modelSlug: text('model_slug'),
    generationId: integer('generation_id'),
    year: integer('year'),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_car_videos_brand_model').on(t.brandSlug, t.modelSlug)]
)
export type CarVideoRow = typeof carVideos.$inferSelect
export type CarVideoInsert = typeof carVideos.$inferInsert

/**
 * YouTube fallback for models infocar has no video for (`scripts/src/youtube-videos.ts`) — a sibling of `carVideos`.
 * `modelSlug` is the registry model slug with its doubled spelling collapsed. See migrations/0031_youtube_videos.sql.
 */
export const youtubeVideos = registry.table(
  'youtube_videos',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    youtubeId: text('youtube_id').notNull().unique(),
    brandSlug: text('brand_slug').notNull(),
    modelSlug: text('model_slug').notNull(),
    lang: text('lang').notNull(),
    title: text('title').notNull(),
    channel: text('channel').notNull(),
    views: integer('views').notNull().default(0),
    durationS: integer('duration_s').notNull(),
    publishedAt: date('published_at', { mode: 'string' }),
    year: smallint('year'),
    query: text('query').notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_youtube_videos_brand_model').on(t.brandSlug, t.modelSlug)]
)
export type YoutubeVideoRow = typeof youtubeVideos.$inferSelect
export type YoutubeVideoInsert = typeof youtubeVideos.$inferInsert

/** Resume marker + per-day quota ledger of the YouTube search, one row per (brand, model). */
export const youtubeModelRuns = registry.table(
  'youtube_model_runs',
  {
    brandSlug: text('brand_slug').notNull(),
    modelSlug: text('model_slug').notNull(),
    status: text('status').notNull(),
    kept: integer('kept').notNull().default(0),
    queries: integer('queries').notNull().default(0),
    units: integer('units').notNull().default(0),
    cars: integer('cars').notNull().default(0),
    runAt: timestamp('run_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.brandSlug, t.modelSlug] })]
)
export type YoutubeModelRunRow = typeof youtubeModelRuns.$inferSelect
export type YoutubeModelRunInsert = typeof youtubeModelRuns.$inferInsert

/**
 * One e-drive.com.ua owner post (`scripts/src/edrive.ts`), keyed by its e-drive post id and tagged with the make/model/
 * generation it was found under. Links and facts only — see migrations/0025_owner_posts.sql.
 */
export const ownerPosts = registry.table(
  'owner_posts',
  {
    postId: integer('post_id').primaryKey(),
    url: text('url').notNull(),
    title: text('title').notNull(),
    category: text('category'),
    coverUrl: text('cover_url'),
    createdAt: date('created_at', { mode: 'string' }),
    brandSlug: text('brand_slug').notNull(),
    modelSlug: text('model_slug').notNull(),
    modelName: text('model_name').notNull(),
    generationName: text('generation_name'),
    yearFrom: integer('year_from'),
    yearTo: integer('year_to'),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_owner_posts_brand_model').on(t.brandSlug, t.modelSlug)]
)
export type OwnerPostRow = typeof ownerPosts.$inferSelect
export type OwnerPostInsert = typeof ownerPosts.$inferInsert

/**
 * One Sketchfab 3D car model (`scripts/src/sketchfab.ts`), keyed by its Sketchfab uid and tagged with the make/model
 * the search was run for. Facts + links only (embedded from Sketchfab) — see migrations/0026_car_models_3d.sql.
 */
export const carModels3d = registry.table(
  'car_models_3d',
  {
    uid: text('uid').primaryKey(),
    name: text('name').notNull(),
    brandSlug: text('brand_slug').notNull(),
    modelSlug: text('model_slug').notNull(),
    modelName: text('model_name').notNull(),
    year: integer('year'),
    authorName: text('author_name').notNull(),
    authorUrl: text('author_url').notNull(),
    thumbUrl: text('thumb_url'),
    viewCount: integer('view_count').notNull().default(0),
    likeCount: integer('like_count').notNull().default(0),
    license: text('license'),
    publishedAt: date('published_at', { mode: 'string' }),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_car_models_3d_brand_model').on(t.brandSlug, t.modelSlug)]
)
export type CarModel3dRow = typeof carModels3d.$inferSelect
export type CarModel3dInsert = typeof carModels3d.$inferInsert

/**
 * One TopGear UK editorial review page (`scripts/src/topgear.ts`), keyed by its topgear.com URL. `brandSlug` is our
 * (infocar-spelled) brand slug, null when TopGear's make has no catalog match; `yearFrom`/`yearTo` only when the model
 * slug carries a range. Facts + links only (score, date, meta-description blurb) — see migrations/0027_topgear_reviews.sql.
 */
export const topgearReviews = registry.table(
  'topgear_reviews',
  {
    url: text('url').primaryKey(),
    makeSlug: text('make_slug').notNull(),
    modelSlug: text('model_slug').notNull(),
    brandSlug: text('brand_slug'),
    title: text('title').notNull(),
    rating: real('rating'),
    bestRating: real('best_rating'),
    publishedAt: date('published_at', { mode: 'string' }),
    yearFrom: integer('year_from'),
    yearTo: integer('year_to'),
    blurb: text('blurb'),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_topgear_reviews_brand_model').on(t.brandSlug, t.modelSlug)]
)
export type TopgearReviewRow = typeof topgearReviews.$inferSelect
export type TopgearReviewInsert = typeof topgearReviews.$inferInsert

/**
 * Wikimedia hero-photo cache, keyed by normalized (brand, model, year); `year` 0 = the model-level fallback row.
 * Image metadata only — files stay hotlinked. See migrations/0030_wiki_image.sql.
 */
export const wikiImage = registry.table(
  'wiki_image',
  {
    brand: text('brand').notNull(),
    model: text('model').notNull(),
    year: smallint('year').notNull().default(0),
    status: text('status').notNull(),
    imageUrl: text('image_url'),
    imageWidth: integer('image_width'),
    imageHeight: integer('image_height'),
    attrAuthor: text('attr_author'),
    attrLicense: text('attr_license'),
    attrLicenseUrl: text('attr_license_url'),
    origin: text('origin'),
    title: text('title'),
    lastHttpStatus: integer('last_http_status'),
    lastError: text('last_error'),
    attempts: integer('attempts').notNull().default(0),
    nextRetryAt: timestamp('next_retry_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.brand, t.model, t.year] }), index('ix_wiki_image_status').on(t.status, t.nextRetryAt)]
)
export type WikiImageRow = typeof wikiImage.$inferSelect
export type WikiImageInsert = typeof wikiImage.$inferInsert

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' })

/**
 * Paint scan of a `wiki_image` photo for the colour filter, keyed by `imageUrl`. `mask` = RGBA webp (RGB shading, A paint weight)
 * at `maskW` x `maskH`; skip rows keep only `skipReason` / `bodyArea`. Rows with `algo` < PAINT_ALGO are rescanned.
 * See migrations/0101_wiki_image_paint.sql.
 */
export const wikiImagePaint = registry.table('wiki_image_paint', {
  imageUrl: text('image_url').primaryKey(),
  status: text('status').notNull(),
  skipReason: text('skip_reason'),
  bucket: text('bucket'),
  labL: real('lab_l'),
  labA: real('lab_a'),
  labB: real('lab_b'),
  bodyArea: real('body_area'),
  maskW: smallint('mask_w'),
  maskH: smallint('mask_h'),
  mask: bytea('mask'),
  algo: smallint('algo').notNull(),
  scannedAt: timestamp('scanned_at', { withTimezone: true }).notNull().defaultNow()
})
export type WikiImagePaintRow = typeof wikiImagePaint.$inferSelect
export type WikiImagePaintInsert = typeof wikiImagePaint.$inferInsert

/**
 * Extra Commons photos of a model (colour-matched hero + photo strip), keyed like `wikiImage`. Same paint scan as `wikiImagePaint`
 * (bucket + Lab) but no mask. See migrations/0104_wiki_image_candidate.sql.
 */
export const wikiImageCandidate = registry.table(
  'wiki_image_candidate',
  {
    brand: text('brand').notNull(),
    model: text('model').notNull(),
    title: text('title').notNull(),
    imageUrl: text('image_url').notNull(),
    imageWidth: integer('image_width').notNull(),
    imageHeight: integer('image_height').notNull(),
    photoYear: smallint('photo_year'),
    attrAuthor: text('attr_author'),
    attrLicense: text('attr_license'),
    attrLicenseUrl: text('attr_license_url'),
    status: text('status').notNull(),
    skipReason: text('skip_reason'),
    bucket: text('bucket'),
    labL: real('lab_l'),
    labA: real('lab_a'),
    labB: real('lab_b'),
    bodyArea: real('body_area'),
    quality: real('quality').notNull().default(0),
    algo: smallint('algo').notNull(),
    scannedAt: timestamp('scanned_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [
    primaryKey({ columns: [t.brand, t.model, t.title] }),
    index('ix_wiki_image_candidate_pick').on(t.brand, t.model, t.status, t.bucket)
  ]
)
export type WikiImageCandidateRow = typeof wikiImageCandidate.$inferSelect
export type WikiImageCandidateInsert = typeof wikiImageCandidate.$inferInsert

/**
 * An admin's review of a candidate photo (no row = pending), keyed like `wikiImageCandidate` but with no FK: a rescan replaces the
 * candidate rows and the decision must survive it. `rejected` hides the photo. See migrations/0122_wiki_image_candidate_review.sql.
 */
export const wikiImageCandidateReview = registry.table(
  'wiki_image_candidate_review',
  {
    brand: text('brand').notNull(),
    model: text('model').notNull(),
    title: text('title').notNull(),
    decision: text('decision').notNull(),
    reviewedBy: text('reviewed_by').notNull(),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.brand, t.model, t.title] })]
)
export type WikiImageCandidateReviewRow = typeof wikiImageCandidateReview.$inferSelect

/** A model was searched for candidates (also when nothing qualified), so the scan resumes. */
export const wikiImageCandidateScan = registry.table(
  'wiki_image_candidate_scan',
  {
    brand: text('brand').notNull(),
    model: text('model').notNull(),
    found: integer('found').notNull(),
    algo: smallint('algo').notNull(),
    scannedAt: timestamp('scanned_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.brand, t.model] })]
)

/**
 * One tech-press test drive (`scripts/src/press.ts`: itc.ua, mezha.ua), keyed by its primary (Ukrainian) URL. `langs`
 * holds every language edition (`uk`/`ru`/`en`: url, title, blurb). `brandSlug` is our brand slug found in the titles/tags;
 * the model is matched at lookup from `keywords` + titles. Facts + links only — see migrations/0029_press_reviews.sql.
 */
export type PressLangEntry = { url: string; title: string; blurb: string | null }
/** Mirrors `PRESS_LANGS` in @carplates/shared (db doesn't depend on it). */
export type PressLang = 'uk' | 'ru' | 'en'
export const pressReviews = registry.table(
  'press_reviews',
  {
    url: text('url').primaryKey(),
    source: text('source').notNull(),
    brandSlug: text('brand_slug'),
    keywords: text('keywords').notNull().default(''),
    yearHint: integer('year_hint'),
    publishedAt: date('published_at', { mode: 'string' }),
    langs: jsonb('langs').$type<Partial<Record<PressLang, PressLangEntry>>>().notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_press_reviews_brand').on(t.brandSlug)]
)
export type PressReviewRow = typeof pressReviews.$inferSelect
export type PressReviewInsert = typeof pressReviews.$inferInsert

/**
 * Auto-news headlines polled from the RSS feeds listed in `scripts/news-sources.json` (`pnpm ingest:news`), accumulated
 * by `url` because feeds only hold their latest N items. Facts + links only — title, ≤300-char summary, image URL
 * (hotlinked), date. `brand_slug`/`model_slug` are the infocar catalog's slugs, found in the title once at ingest
 * (NULL = general news).
 */
export const newsItems = registry.table(
  'news_items',
  {
    url: text('url').primaryKey(),
    source: text('source').notNull(),
    title: text('title').notNull(),
    summary: text('summary'),
    imageUrl: text('image_url'),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull(),
    lang: text('lang').notNull(),
    brandSlug: text('brand_slug'),
    modelSlug: text('model_slug'),
    year: integer('year'),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_news_items_brand').on(t.brandSlug, t.publishedAt), index('ix_news_items_published').on(t.publishedAt)]
)
export type NewsItemRow = typeof newsItems.$inferSelect
export type NewsItemInsert = typeof newsItems.$inferInsert

/**
 * Brand / group YouTube channel uploads polled from each channel's public RSS feed (`pnpm ingest:social`; channels in
 * `@carplates/shared` `SOCIAL_CHANNELS`), accumulated by `url`. Facts + links only — see migrations/0033_social_posts.sql.
 */
export const socialPosts = registry.table(
  'social_posts',
  {
    url: text('url').primaryKey(),
    platform: text('platform').notNull().default('youtube'),
    channel: text('channel').notNull(),
    title: text('title').notNull(),
    summary: text('summary'),
    imageUrl: text('image_url'),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_social_posts_channel').on(t.channel, t.publishedAt)]
)
export type SocialPostRow = typeof socialPosts.$inferSelect
export type SocialPostInsert = typeof socialPosts.$inferInsert

/**
 * One IIHS (US, insurance-industry-funded) vehicle model-year assessment — scraped from
 * iihs.org's own server-rendered detail pages via `scripts/src/iihs.ts` and refreshed by
 * re-running it, same rationale as `cncapRatings`/`kncapRatings` above. `makeKey`/`modelKey`
 * (`@carplates/shared`) drive both the scraper's write key and the API's lookup — see
 * migrations/0009_iihs_ratings.sql. IIHS's own tested-criteria set changes by era, so `tests`
 * is a jsonb array rather than fixed columns (see the migration's header comment).
 */
export const iihsRatings = registry.table(
  'iihs_ratings',
  {
    assessmentId: text('assessment_id').primaryKey(),
    make: text('make').notNull(),
    model: text('model').notNull(),
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    variantType: text('variant_type').notNull(),
    vehicleClass: text('vehicle_class'),
    modelYear: integer('model_year').notNull(),
    award: text('award'),
    /** `{ key, label, rating, qualifier }[]` — see migration header comment for why this isn't fixed columns. */
    tests: jsonb('tests')
      .$type<{ key: string; label: string; rating: string | null; qualifier: string | null }[]>()
      .notNull()
      .default([]),
    imageUrl: text('image_url'),
    scrapedAt: timestamp('scraped_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_iihs_make_model').on(t.makeKey, t.modelKey)]
)
export type IihsRatingRow = typeof iihsRatings.$inferSelect
export type IihsRatingInsert = typeof iihsRatings.$inferInsert

/**
 * Fuel consumption + tailpipe CO2 reference rows (fueleconomy.gov first), loaded by
 * `scripts/src/fuel-economy.ts` — see migrations/0016_fuel_economy.sql. Values are normalized on load
 * (g/mi → g/km, MPG → L/100km); `cycle` says which test procedure produced them.
 */
export const fuelEconomy = registry.table(
  'fuel_economy',
  {
    id: text('id').primaryKey(),
    source: text('source').notNull(),
    cycle: text('cycle').notNull(),
    make: text('make').notNull(),
    model: text('model').notNull(),
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    modelYear: integer('model_year').notNull(),
    fuelType: text('fuel_type').notNull(),
    fuelCategory: text('fuel_category').notNull(),
    /** 'ice' | 'hybrid' | 'phev' | 'ev' | 'fcev' — see migrations/0017. */
    powertrain: text('powertrain').notNull().default('ice'),
    engineCc: integer('engine_cc'),
    cylinders: integer('cylinders'),
    l100km: real('l_100km'),
    co2GKm: real('co2_g_km'),
    evKwh100km: real('ev_kwh_100km'),
    /** City / highway split, EPA rows only — see migrations/0126. */
    cityL100km: real('city_l_100km'),
    highwayL100km: real('highway_l_100km'),
    scrapedAt: timestamp('scraped_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_fuel_economy_make_model').on(t.makeKey, t.modelKey, t.modelYear)]
)
export type FuelEconomyRow = typeof fuelEconomy.$inferSelect
export type FuelEconomyInsert = typeof fuelEconomy.$inferInsert

/**
 * VehiclesDB (https://vehiclesdb.com, CC-BY 4.0) make/model catalog: markets a model is sold in + cross-market
 * popularity decile. Facts only; loaded from dist/vehicles.csv by `scripts/src/vehiclesdb.ts`, see
 * migrations/0039_vdb_models.sql. Removable block — attribution lives on the About sources page.
 */
export const vdbModels = registry.table(
  'vdb_models',
  {
    id: text('id').primaryKey(),
    kind: text('kind').notNull(),
    makeSlug: text('make_slug').notNull(),
    makeName: text('make_name').notNull(),
    modelSlug: text('model_slug').notNull(),
    modelName: text('model_name').notNull(),
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    bodyTypes: text('body_types').array().notNull().default([]),
    countries: text('countries').array().notNull().default([]),
    regions: text('regions').array().notNull().default([]),
    /** 1 (most popular) .. 10, mean of per-country deciles; null when VehiclesDB has no ranking. */
    globalDecile: smallint('global_decile'),
    aliases: text('aliases').array().notNull().default([]),
    formerIds: text('former_ids').array().notNull().default([]),
    scrapedAt: timestamp('scraped_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_vdb_models_make_model').on(t.makeKey, t.modelKey)]
)
export type VdbModelRow = typeof vdbModels.$inferSelect
export type VdbModelInsert = typeof vdbModels.$inferInsert

/**
 * RDW (Dutch vehicle authority, CC0) specs aggregated per make/model/year — min / median / max of power, displacement,
 * unladen mass and combined CO2. Loaded by `scripts/src/rdw.ts`, see migrations/0047_rdw_specs.sql. Removable block.
 */
/** A categorical RDW measure as [value, vehicle count] pairs, largest first. */
export type RdwTally = [string, number][]
/** Median Dutch new price per fuel class as [class, euros, priced vehicles] triples. */
export type RdwFuelPrices = [string, number, number][]

export const rdwSpecs = registry.table(
  'rdw_specs',
  {
    kind: text('kind').notNull(),
    make: text('make').notNull(),
    model: text('model').notNull(),
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    modelYear: smallint('model_year').notNull(),
    n: integer('n').notNull(),
    powerKwMin: real('power_kw_min'),
    powerKwMedian: real('power_kw_median'),
    powerKwMax: real('power_kw_max'),
    displacementCcMin: real('displacement_cc_min'),
    displacementCcMedian: real('displacement_cc_median'),
    displacementCcMax: real('displacement_cc_max'),
    massKgMin: real('mass_kg_min'),
    massKgMedian: real('mass_kg_median'),
    massKgMax: real('mass_kg_max'),
    co2GKmMin: real('co2_g_km_min'),
    co2GKmMedian: real('co2_g_km_median'),
    co2GKmMax: real('co2_g_km_max'),
    // Stage C2 (migration 0048). Lengths in cm; `*N` = vehicles that have the (partially filled) value.
    grossMassKgMin: real('gross_mass_kg_min'),
    grossMassKgMedian: real('gross_mass_kg_median'),
    grossMassKgMax: real('gross_mass_kg_max'),
    wheelbaseCmMin: real('wheelbase_cm_min'),
    wheelbaseCmMedian: real('wheelbase_cm_median'),
    wheelbaseCmMax: real('wheelbase_cm_max'),
    seatsMin: real('seats_min'),
    seatsMedian: real('seats_median'),
    seatsMax: real('seats_max'),
    doorsMin: real('doors_min'),
    doorsMedian: real('doors_median'),
    doorsMax: real('doors_max'),
    towBrakedKgMin: real('tow_braked_kg_min'),
    towBrakedKgMedian: real('tow_braked_kg_median'),
    towBrakedKgMax: real('tow_braked_kg_max'),
    towUnbrakedKgMin: real('tow_unbraked_kg_min'),
    towUnbrakedKgMedian: real('tow_unbraked_kg_median'),
    towUnbrakedKgMax: real('tow_unbraked_kg_max'),
    lengthCmMin: real('length_cm_min'),
    lengthCmMedian: real('length_cm_median'),
    lengthCmMax: real('length_cm_max'),
    lengthCmN: integer('length_cm_n'),
    widthCmMin: real('width_cm_min'),
    widthCmMedian: real('width_cm_median'),
    widthCmMax: real('width_cm_max'),
    widthCmN: integer('width_cm_n'),
    heightCmMin: real('height_cm_min'),
    heightCmMedian: real('height_cm_median'),
    heightCmMax: real('height_cm_max'),
    heightCmN: integer('height_cm_n'),
    topSpeedKmhMin: real('top_speed_kmh_min'),
    topSpeedKmhMedian: real('top_speed_kmh_median'),
    topSpeedKmhMax: real('top_speed_kmh_max'),
    topSpeedKmhN: integer('top_speed_kmh_n'),
    // Stage C3 (migration 0049). Prices in euros; `*N` = vehicles that have the value; tallies = [value, count] pairs.
    priceEurMin: real('price_eur_min'),
    priceEurMedian: real('price_eur_median'),
    priceEurMax: real('price_eur_max'),
    priceExTaxEurMin: real('price_ex_tax_eur_min'),
    priceExTaxEurMedian: real('price_ex_tax_eur_median'),
    priceExTaxEurMax: real('price_ex_tax_eur_max'),
    bpmEurMin: real('bpm_eur_min'),
    bpmEurMedian: real('bpm_eur_median'),
    bpmEurMax: real('bpm_eur_max'),
    kerbMassKgMin: real('kerb_mass_kg_min'),
    kerbMassKgMedian: real('kerb_mass_kg_median'),
    kerbMassKgMax: real('kerb_mass_kg_max'),
    cylindersMin: real('cylinders_min'),
    cylindersMedian: real('cylinders_median'),
    cylindersMax: real('cylinders_max'),
    consumptionL100Min: real('consumption_l100_min'),
    consumptionL100Median: real('consumption_l100_median'),
    consumptionL100Max: real('consumption_l100_max'),
    evKwh100Min: real('ev_kwh100_min'),
    evKwh100Median: real('ev_kwh100_median'),
    evKwh100Max: real('ev_kwh100_max'),
    evRangeKmMin: real('ev_range_km_min'),
    evRangeKmMedian: real('ev_range_km_median'),
    evRangeKmMax: real('ev_range_km_max'),
    noiseDbMin: real('noise_db_min'),
    noiseDbMedian: real('noise_db_median'),
    noiseDbMax: real('noise_db_max'),
    priceEurN: integer('price_eur_n'),
    bpmEurN: integer('bpm_eur_n'),
    cylindersN: integer('cylinders_n'),
    consumptionL100N: integer('consumption_l100_n'),
    evKwh100N: integer('ev_kwh100_n'),
    evRangeKmN: integer('ev_range_km_n'),
    noiseDbN: integer('noise_db_n'),
    fuelMix: jsonb('fuel_mix').$type<RdwTally>(),
    fuelMixN: integer('fuel_mix_n'),
    priceByFuel: jsonb('price_by_fuel').$type<RdwFuelPrices>(),
    colours: jsonb('colours').$type<RdwTally>(),
    coloursN: integer('colours_n'),
    bodyTypes: jsonb('body_types').$type<RdwTally>(),
    bodyTypesN: integer('body_types_n'),
    energyLabels: jsonb('energy_labels').$type<RdwTally>(),
    energyLabelsN: integer('energy_labels_n'),
    recallOpenN: integer('recall_open_n'),
    recallN: integer('recall_n'),
    scrapedAt: timestamp('scraped_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [
    primaryKey({ columns: [t.kind, t.makeKey, t.modelKey, t.modelYear] }),
    index('ix_rdw_specs_make_model').on(t.makeKey, t.modelKey)
  ]
)
export type RdwSpecsRow = typeof rdwSpecs.$inferSelect
export type RdwSpecsInsert = typeof rdwSpecs.$inferInsert

/** A categorical Traficom measure as [code, car count] pairs, largest first. */
export type FiTally = [string, number][]

/**
 * Traficom (Finnish vehicle register, CC BY 4.0) aggregated per make/model/first-use year/fuel: counts, odometer percentiles
 * (km at the last inspection) and median specs. Loaded by `scripts/src/traficom.ts`, see migrations/0117_fi_vehicle_stats.sql.
 * Removable block.
 */
export const fiVehicleStats = registry.table(
  'fi_vehicle_stats',
  {
    kind: text('kind').notNull(),
    make: text('make').notNull(),
    model: text('model').notNull(),
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    firstUseYear: smallint('first_use_year').notNull(),
    fuel: text('fuel').notNull(),
    n: integer('n').notNull(),
    kmN: integer('km_n').notNull(),
    kmP25: integer('km_p25'),
    kmP50: integer('km_p50'),
    kmP75: integer('km_p75'),
    powerKwMedian: real('power_kw_median'),
    powerKwN: integer('power_kw_n'),
    displacementCcMedian: real('displacement_cc_median'),
    displacementCcN: integer('displacement_cc_n'),
    massKgMedian: real('mass_kg_median'),
    seatsMedian: real('seats_median'),
    lengthCmMedian: real('length_cm_median'),
    lengthCmN: integer('length_cm_n'),
    widthCmMedian: real('width_cm_median'),
    widthCmN: integer('width_cm_n'),
    heightCmMedian: real('height_cm_median'),
    heightCmN: integer('height_cm_n'),
    co2GKmMedian: real('co2_g_km_median'),
    co2N: integer('co2_n'),
    colours: jsonb('colours').$type<FiTally>(),
    coloursN: integer('colours_n'),
    bodyTypes: jsonb('body_types').$type<FiTally>(),
    bodyTypesN: integer('body_types_n'),
    gearboxes: jsonb('gearboxes').$type<FiTally>(),
    gearboxesN: integer('gearboxes_n'),
    sourceDate: date('source_date').notNull(),
    scrapedAt: timestamp('scraped_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [
    primaryKey({ columns: [t.kind, t.makeKey, t.modelKey, t.firstUseYear, t.fuel] }),
    index('ix_fi_vehicle_stats_make_model').on(t.makeKey, t.modelKey)
  ]
)
export type FiVehicleStatsRow = typeof fiVehicleStats.$inferSelect
export type FiVehicleStatsInsert = typeof fiVehicleStats.$inferInsert

/**
 * Real-world fuel consumption (EU OBFCM, JRC, CC BY 4.0) of cars first registered 2021-2023, aggregated per make/model/registration
 * year/fuel/powertrain. Loaded by `scripts/src/obfcm.ts`, see migrations/0118_fuel_real_world.sql. Removable block.
 */
export const fuelRealWorld = registry.table(
  'fuel_real_world',
  {
    make: text('make').notNull(),
    model: text('model').notNull(),
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    modelYear: smallint('model_year').notNull(),
    fuelCategory: text('fuel_category').notNull(),
    powertrain: text('powertrain').notNull(),
    n: integer('n').notNull(),
    rwL100P25: real('rw_l100_p25'),
    rwL100P50: real('rw_l100_p50'),
    rwL100P75: real('rw_l100_p75'),
    rwKwh100P50: real('rw_kwh100_p50'),
    rwCo2P50: real('rw_co2_p50'),
    officialL100P50: real('official_l100_p50'),
    officialCo2P50: real('official_co2_p50'),
    gapPctP25: real('gap_pct_p25'),
    gapPctP50: real('gap_pct_p50'),
    gapPctP75: real('gap_pct_p75'),
    edsPctP50: real('eds_pct_p50'),
    ccMedian: real('cc_median'),
    kwMedian: real('kw_median'),
    scrapedAt: timestamp('scraped_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [
    primaryKey({ columns: [t.makeKey, t.modelKey, t.modelYear, t.fuelCategory, t.powertrain] }),
    index('ix_fuel_real_world_make_model').on(t.makeKey, t.modelKey)
  ]
)
export type FuelRealWorldRow = typeof fuelRealWorld.$inferSelect
export type FuelRealWorldInsert = typeof fuelRealWorld.$inferInsert

/** One RDW recall campaign (open data, CC0); the covered models are in `rdwRecallModels`. */
export const rdwRecalls = registry.table('rdw_recalls', {
  referenceCode: text('reference_code').primaryKey(),
  publishedAt: date('published_at'),
  announcedAt: date('announced_at'),
  producer: text('producer'),
  defect: text('defect'),
  category: text('category'),
  consequences: text('consequences'),
  remedy: text('remedy'),
  moreInfoUrl: text('more_info_url'),
  riskCode: text('risk_code'),
  hazards: jsonb('hazards').$type<string[]>(),
  vehiclesTotal: integer('vehicles_total'),
  vehiclesNational: integer('vehicles_national'),
  scrapedAt: timestamp('scraped_at', { withTimezone: true }).notNull().defaultNow()
})
export type RdwRecallRow = typeof rdwRecalls.$inferSelect
export type RdwRecallInsert = typeof rdwRecalls.$inferInsert

/** The make/type pairs (RDW spelling + our keys) a recall campaign covers. */
export const rdwRecallModels = registry.table(
  'rdw_recall_models',
  {
    referenceCode: text('reference_code').notNull(),
    make: text('make').notNull(),
    model: text('model').notNull(),
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull()
  },
  t => [
    primaryKey({ columns: [t.referenceCode, t.makeKey, t.modelKey] }),
    index('ix_rdw_recall_models_make').on(t.makeKey, t.modelKey)
  ]
)
export type RdwRecallModelInsert = typeof rdwRecallModels.$inferInsert

/** One Transport Canada safety recall with no US (NHTSA) twin (OGL - Canada); the covered models are in `caRecallModels`. */
export const caRecalls = registry.table('ca_recalls', {
  recallNumber: text('recall_number').primaryKey(),
  recalledAt: date('recalled_at'),
  notification: text('notification'),
  category: text('category'),
  system: text('system'),
  mfrRecallNo: text('mfr_recall_no'),
  comment: text('comment'),
  units: integer('units'),
  scrapedAt: timestamp('scraped_at', { withTimezone: true }).notNull().defaultNow()
})
export type CaRecallRow = typeof caRecalls.$inferSelect
export type CaRecallInsert = typeof caRecalls.$inferInsert

/** The make / model / model-year rows (TC spelling + our keys) a Canadian recall covers; `modelYear` 0 = not recorded. */
export const caRecallModels = registry.table(
  'ca_recall_models',
  {
    recallNumber: text('recall_number').notNull(),
    make: text('make').notNull(),
    model: text('model').notNull(),
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    modelYear: smallint('model_year').notNull().default(0)
  },
  t => [
    primaryKey({ columns: [t.recallNumber, t.makeKey, t.modelKey, t.modelYear] }),
    index('ix_ca_recall_models_make').on(t.makeKey, t.modelKey)
  ]
)
export type CaRecallModelInsert = typeof caRecallModels.$inferInsert

/** NHTSA recall campaigns from the ODI bulk file (US, public domain); the covered vehicles are in `nhtsaRecallModels`. */
export const nhtsaRecalls = registry.table('nhtsa_recalls', {
  campaignNo: text('campaign_no').primaryKey(),
  reportedAt: date('reported_at'),
  summary: text('summary'),
  consequence: text('consequence'),
  remedy: text('remedy'),
  parkIt: boolean('park_it').notNull().default(false),
  parkOutside: boolean('park_outside').notNull().default(false),
  ota: boolean('ota').notNull().default(false)
})
export type NhtsaRecallInsert = typeof nhtsaRecalls.$inferInsert

export const nhtsaRecallModels = registry.table(
  'nhtsa_recall_models',
  {
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    modelYear: smallint('model_year').notNull(),
    campaignNo: text('campaign_no').notNull(),
    component: text('component'),
    producer: text('producer')
  },
  t => [
    primaryKey({ columns: [t.makeKey, t.modelKey, t.modelYear, t.campaignNo] }),
    index('ix_nhtsa_recall_models_campaign_no').on(t.campaignNo)
  ]
)
export type NhtsaRecallModelInsert = typeof nhtsaRecallModels.$inferInsert

/** NHTSA owner complaints aggregated per vehicle at ingest (counts only). */
export const nhtsaComplaintStats = registry.table(
  'nhtsa_complaint_stats',
  {
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    modelYear: smallint('model_year').notNull(),
    total: integer('total').notNull(),
    crashes: integer('crashes').notNull(),
    fires: integer('fires').notNull(),
    injuries: integer('injuries').notNull(),
    deaths: integer('deaths').notNull(),
    latestFiled: date('latest_filed'),
    components: jsonb('components').$type<{ name: string; count: number }[]>().notNull()
  },
  t => [primaryKey({ columns: [t.makeKey, t.modelKey, t.modelYear] })]
)
export type NhtsaComplaintStatInsert = typeof nhtsaComplaintStats.$inferInsert

/** Successful SafetyRatings API answers; validated with the shared schema on read. */
export const nhtsaRatingsCache = registry.table('nhtsa_ratings_cache', {
  cacheKey: text('cache_key').primaryKey(),
  response: jsonb('response').notNull(),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
})

/**
 * A vehicle wanted for unlawful taking (National Police open data, CC BY). The feed lists only current records, so a row that
 * leaves it keeps its history: `resolvedAt` set = no longer wanted (found or cancelled). `plate` is normalized, `vin` is
 * the 17-char body/chassis number when the record has one.
 */
export const wantedVehicles = registry.table(
  'wanted_vehicles',
  {
    sourceId: text('source_id').primaryKey(),
    plate: text('plate'),
    vin: text('vin'),
    vinAlt: text('vin_alt'),
    brand: text('brand'),
    model: text('model'),
    vehicleType: text('vehicle_type'),
    color: text('color'),
    seizedAt: date('seized_at'),
    registeredAt: date('registered_at'),
    organUnit: text('organ_unit'),
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    /** `feed` (police CarsWanted.json) or `stolen.in.ua` (scraped history of found cars). */
    source: text('source').notNull().default('feed'),
    /** False for a month-card placeholder whose real removal date is unknown (`resolvedAt` = scrape time). */
    resolvedExact: boolean('resolved_exact').notNull().default(true),
    /** Region derived from `organUnit`. */
    region: text('region')
  },
  t => [
    index('ix_wanted_vehicles_seized_at').on(t.seizedAt),
    index('ix_wanted_vehicles_resolved_at')
      .on(t.resolvedAt)
      .where(sql`${t.resolvedAt} is not null`),
    index('ix_wanted_vehicles_region')
      .on(t.region)
      .where(sql`${t.region} is not null`),
    index('ix_wanted_vehicles_plate')
      .on(t.plate)
      .where(sql`${t.plate} is not null`),
    index('ix_wanted_vehicles_vin')
      .on(t.vin)
      .where(sql`${t.vin} is not null`),
    index('ix_wanted_vehicles_vin_alt')
      .on(t.vinAlt)
      .where(sql`${t.vinAlt} is not null`),
    index('ix_wanted_vehicles_last_seen').on(t.lastSeenAt)
  ]
)
export type WantedVehicleRow = typeof wantedVehicles.$inferSelect
export type WantedVehicleInsert = typeof wantedVehicles.$inferInsert

/**
 * A wanted licence PLATE (Garpun list, National Police open data, CC BY): only the plate is wanted, the record has no VIN or
 * brand. Same history model as `wantedVehicles`: `resolvedAt` set = the plate left the feed.
 */
export const wantedPlates = registry.table(
  'wanted_plates',
  {
    sourceId: text('source_id').primaryKey(),
    plate: text('plate').notNull(),
    seizedAt: date('seized_at'),
    insertedAt: date('inserted_at'),
    organUnit: text('organ_unit'),
    /** Region derived from `organUnit`. */
    region: text('region'),
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true })
  },
  t => [
    index('ix_wanted_plates_plate').on(t.plate),
    index('ix_wanted_plates_seized_at').on(t.seizedAt),
    index('ix_wanted_plates_region')
      .on(t.region)
      .where(sql`${t.region} is not null`),
    index('ix_wanted_plates_last_seen').on(t.lastSeenAt)
  ]
)
export type WantedPlateRow = typeof wantedPlates.$inferSelect
export type WantedPlateInsert = typeof wantedPlates.$inferInsert

/**
 * A SETAM auction lot for a car or truck (data.gov.ua, CC BY). `plate` / `vin` / `make` / `model` / `year` are parsed from the
 * free-text `titleRaw` and null when the title lacks them. The winner column of the feed is deliberately not stored.
 */
export const auctionLots = registry.table(
  'auction_lots',
  {
    lotNo: integer('lot_no').primaryKey(),
    proceedingNo: text('proceeding_no'),
    status: text('status').notNull(),
    category: text('category').notNull(),
    region: text('region'),
    startPrice: numeric('start_price', { precision: 14, scale: 2, mode: 'number' }),
    salePrice: numeric('sale_price', { precision: 14, scale: 2, mode: 'number' }),
    titleRaw: text('title_raw').notNull(),
    plate: text('plate'),
    vin: text('vin'),
    make: text('make'),
    model: text('model'),
    year: smallint('year'),
    sourceFile: text('source_file').notNull(),
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [
    index('ix_auction_lots_plate')
      .on(t.plate)
      .where(sql`${t.plate} is not null`),
    index('ix_auction_lots_vin')
      .on(t.vin)
      .where(sql`${t.vin} is not null`),
    index('ix_auction_lots_make_model').on(t.make, t.model),
    index('ix_auction_lots_status').on(t.status)
  ]
)
export type AuctionLotRow = typeof auctionLots.$inferSelect
export type AuctionLotInsert = typeof auctionLots.$inferInsert

/**
 * Debt category, issuing body and bailiff office of a SETAM lot's enforcement proceeding, from the Unified Register of Debtors
 * (`scripts/src/auction-proceedings.ts`). No debtor identity is stored. Rows are never deleted: the register drops closed proceedings.
 */
export const auctionProceedings = registry.table('auction_proceedings', {
  proceedingNo: text('proceeding_no').primaryKey(),
  category: text('category'),
  issuer: text('issuer'),
  bailiffOffice: text('bailiff_office'),
  firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
})
export type AuctionProceedingInsert = typeof auctionProceedings.$inferInsert

/**
 * A Prozorro.Sale vehicle auction that carries a plate or VIN (procedure.prozorro.sale feed). One row per auction, keyed on the
 * full `auctionId`. Seller and tag fields are stored raw next to the derived `sellerKind`; photos are URLs only.
 */
export const prozorroAuctions = registry.table(
  'prozorro_auctions',
  {
    auctionId: text('auction_id').primaryKey(),
    sellingMethod: text('selling_method'),
    status: text('status').notNull(),
    value: numeric('value', { precision: 14, scale: 2, mode: 'number' }),
    minimalStep: numeric('minimal_step', { precision: 14, scale: 2, mode: 'number' }),
    guarantee: numeric('guarantee', { precision: 14, scale: 2, mode: 'number' }),
    finalPrice: numeric('final_price', { precision: 14, scale: 2, mode: 'number' }),
    auctionStart: timestamp('auction_start', { withTimezone: true }),
    tenderStart: timestamp('tender_start', { withTimezone: true }),
    tenderEnd: timestamp('tender_end', { withTimezone: true }),
    plate: text('plate'),
    vin: text('vin'),
    make: text('make'),
    model: text('model'),
    year: smallint('year'),
    color: text('color'),
    kilometrage: integer('kilometrage'),
    fuel: text('fuel'),
    engineCc: integer('engine_cc'),
    transmission: text('transmission'),
    condition: text('condition'),
    damaged: boolean('damaged'),
    damageText: text('damage_text'),
    region: text('region'),
    locality: text('locality'),
    lat: doublePrecision('lat'),
    lon: doublePrecision('lon'),
    titleRaw: text('title_raw').notNull(),
    descriptionRaw: text('description_raw'),
    sellerName: text('seller_name'),
    sellerEdrpou: text('seller_edrpou'),
    sellerKind: text('seller_kind'),
    categories: jsonb('categories')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    directions: jsonb('directions')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    auctionType: text('auction_type'),
    photoUrls: jsonb('photo_urls')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    /** The auction is about vehicles only (no other assets, no property-sale title); the list and stats default to these. */
    isCar: boolean('is_car').notNull().default(true),
    sourceModifiedAt: timestamp('source_modified_at', { withTimezone: true }).notNull(),
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [
    index('ix_prozorro_auctions_plate')
      .on(t.plate)
      .where(sql`${t.plate} is not null`),
    index('ix_prozorro_auctions_vin')
      .on(t.vin)
      .where(sql`${t.vin} is not null`),
    index('ix_prozorro_auctions_status').on(t.status),
    index('ix_prozorro_auctions_auction_start').on(t.auctionStart),
    index('ix_prozorro_auctions_seller_kind').on(t.sellerKind),
    index('ix_prozorro_auctions_modified').on(t.sourceModifiedAt)
  ]
)
export type ProzorroAuctionRow = typeof prozorroAuctions.$inferSelect
export type ProzorroAuctionInsert = typeof prozorroAuctions.$inferInsert

/**
 * Road-safety (DTP) statistics from Patrol Police files (pre-aggregated, not per-crash) and the hazardous-section CSVs
 * (data.gov.ua, CC BY). `period` is the last reported month (12 = full year, 1..9 = year-to-date); `region` is the canonical
 * `plate_regions` name. See docs/road-safety-plan.md.
 */
export const dtpRegionYear = registry.table(
  'dtp_region_year',
  {
    region: text('region').notNull(),
    year: smallint('year').notNull(),
    period: smallint('period').notNull(),
    crashes: integer('crashes').notNull(),
    deaths: integer('deaths').notNull(),
    injured: integer('injured').notNull(),
    pedestrianCrashes: integer('pedestrian_crashes'),
    childCrashes: integer('child_crashes')
  },
  t => [primaryKey({ columns: [t.region, t.year, t.period] })]
)

export const dtpCauseYear = registry.table(
  'dtp_cause_year',
  {
    year: smallint('year').notNull(),
    period: smallint('period').notNull(),
    cause: text('cause').notNull(),
    crashes: integer('crashes').notNull(),
    deaths: integer('deaths').notNull(),
    injured: integer('injured').notNull()
  },
  t => [primaryKey({ columns: [t.year, t.period, t.cause] })]
)

export const dtpTypeYear = registry.table(
  'dtp_type_year',
  {
    year: smallint('year').notNull(),
    period: smallint('period').notNull(),
    type: text('type').notNull(),
    crashes: integer('crashes').notNull(),
    deaths: integer('deaths').notNull(),
    injured: integer('injured').notNull()
  },
  t => [primaryKey({ columns: [t.year, t.period, t.type] })]
)

/** Crashes over `weekday` (1 = Monday) or `hour` (0..23); `month` is reserved. Deaths / injured are not reported per bucket. */
export const dtpTimeYear = registry.table(
  'dtp_time_year',
  {
    year: smallint('year').notNull(),
    period: smallint('period').notNull(),
    dim: text('dim', { enum: ['month', 'weekday', 'hour'] }).notNull(),
    bucket: smallint('bucket').notNull(),
    crashes: integer('crashes').notNull(),
    deaths: integer('deaths'),
    injured: integer('injured')
  },
  t => [primaryKey({ columns: [t.year, t.period, t.dim, t.bucket] })]
)

export const dtpRoadYear = registry.table(
  'dtp_road_year',
  {
    roadCode: text('road_code').notNull(),
    year: smallint('year').notNull(),
    period: smallint('period').notNull(),
    roadName: text('road_name').notNull(),
    crashes: integer('crashes').notNull(),
    deaths: integer('deaths').notNull(),
    injured: integer('injured').notNull()
  },
  t => [primaryKey({ columns: [t.roadCode, t.year, t.period] })]
)

/** Hazardous sections and crash concentration places; coordinates are null when missing or outside Ukraine. */
export const dtpHazardSection = registry.table(
  'dtp_hazard_section',
  {
    year: smallint('year').notNull(),
    kind: text('kind', { enum: ['hazard', 'concentration'] }).notNull(),
    seq: integer('seq').notNull(),
    region: text('region').notNull(),
    roadCode: text('road_code').notNull(),
    roadName: text('road_name').notNull(),
    kmStart: integer('km_start'),
    kmEnd: integer('km_end'),
    latStart: doublePrecision('lat_start'),
    lonStart: doublePrecision('lon_start'),
    latEnd: doublePrecision('lat_end'),
    lonEnd: doublePrecision('lon_end'),
    crashes3y: integer('crashes_3y'),
    rate: numeric('rate', { precision: 6, scale: 2, mode: 'number' }),
    hazardLevel: text('hazard_level')
  },
  t => [
    primaryKey({ columns: [t.year, t.kind, t.seq] }),
    index('ix_dtp_hazard_section_region').on(t.year, t.region),
    index('ix_dtp_hazard_section_road').on(t.roadCode)
  ]
)

export type DtpHazardSectionInsert = typeof dtpHazardSection.$inferInsert
export type DtpRegionYearInsert = typeof dtpRegionYear.$inferInsert
export type DtpCauseYearInsert = typeof dtpCauseYear.$inferInsert
export type DtpTypeYearInsert = typeof dtpTypeYear.$inferInsert
export type DtpTimeYearInsert = typeof dtpTimeYear.$inferInsert
export type DtpRoadYearInsert = typeof dtpRoadYear.$inferInsert

/** stolen.in.ua scrape resume state: one row per fetched month page (`aug-20`). */
export const wantedScrapePages = registry.table('wanted_scrape_pages', {
  month: text('month').primaryKey(),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
  cards: integer('cards').notNull()
})

/** ... and one row per fetched detail page (`/v/<ident>`). */
export const wantedScrapeIds = registry.table('wanted_scrape_ids', {
  ident: text('ident').primaryKey(),
  status: text('status').notNull(),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
})

/** One generation of a model (Wikidata CC0 + Wikipedia CC BY-SA facts); `yearTo` null = still in production. */
export const modelGenerations = registry.table(
  'model_generations',
  {
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    make: text('make').notNull(),
    model: text('model').notNull(),
    yearFrom: smallint('year_from').notNull(),
    yearTo: smallint('year_to'),
    code: text('code').notNull().default(''),
    label: text('label').notNull(),
    bodyStyles: text('body_styles').notNull().default(''),
    platform: text('platform').notNull().default(''),
    wikiTitle: text('wiki_title').notNull().default(''),
    wikidataId: text('wikidata_id').notNull().default(''),
    source: text('source').notNull()
  },
  t => [primaryKey({ columns: [t.makeKey, t.modelKey, t.yearFrom] })]
)
export type ModelGenerationRow = typeof modelGenerations.$inferSelect
export type ModelGenerationInsert = typeof modelGenerations.$inferInsert

/** Wikipedia spec catalogue of one generation (same key as `modelGenerations`); dimensions are NULL where RDW has the model. */
export type WikiEngineJson = {
  displacementCc: number | null
  cylinders: number | null
  powerKw: number | null
  fuel: 'petrol' | 'diesel' | 'electric' | 'hybrid' | 'lpg' | null
  raw: string
  powerKwMax?: number | null
  chassisCodes?: string[]
  engineCodes?: string[]
  note?: string
  years?: string
}
export const modelSpecWiki = registry.table(
  'model_spec_wiki',
  {
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    yearFrom: smallint('year_from').notNull(),
    wheelbaseMm: integer('wheelbase_mm'),
    lengthMm: integer('length_mm'),
    widthMm: integer('width_mm'),
    heightMm: integer('height_mm'),
    kerbKg: integer('kerb_kg'),
    fuelTankL: real('fuel_tank_l'),
    layout: text('layout').notNull().default(''),
    transmission: text('transmission').notNull().default(''),
    engines: jsonb('engines').$type<WikiEngineJson[]>().notNull().default([]),
    srcLang: text('src_lang').notNull().default(''),
    srcTitle: text('src_title').notNull().default(''),
    revid: bigint('revid', { mode: 'number' }),
    enginesLang: text('engines_lang').notNull().default(''),
    enginesTitle: text('engines_title').notNull().default(''),
    driveLang: text('drive_lang').notNull().default(''),
    driveTitle: text('drive_title').notNull().default(''),
    wikidataId: text('wikidata_id').notNull().default(''),
    /** Curated rows only (`*_lang = 'curated'`, migration 0065): the one cited manufacturer page. '' = a Wikipedia row. */
    sourceLabel: text('source_label').notNull().default(''),
    sourceUrl: text('source_url').notNull().default(''),
    sourceAccessed: text('source_accessed').notNull().default('')
  },
  t => [primaryKey({ columns: [t.makeKey, t.modelKey, t.yearFrom] })]
)
export type ModelSpecWikiRow = typeof modelSpecWiki.$inferSelect
export type ModelSpecWikiInsert = typeof modelSpecWiki.$inferInsert

/**
 * Per-(brand, model, year, fuel, capacity bucket) passenger-car counts joined with the CO2 estimate the reference
 * data gives them — backs the /fuel statistics page. Rebuilt by `scripts/src/fuel-stats.ts`; see
 * migrations/0018_stats_fuel.sql.
 */
export const statsFuel = registry.table(
  'stats_fuel',
  {
    brand: text('brand').notNull(),
    model: text('model').notNull(),
    makeYear: integer('make_year').notNull(),
    fuel: text('fuel'),
    fuelClass: text('fuel_class').notNull(),
    capacityBucket: integer('capacity_bucket'),
    n: integer('n').notNull(),
    co2GKm: real('co2_g_km'),
    l100km: real('l_100km'),
    source: text('source'),
    cycle: text('cycle')
  },
  t => [index('ix_stats_fuel_year').on(t.makeYear), index('ix_stats_fuel_brand').on(t.brand)]
)
export type StatsFuelInsert = typeof statsFuel.$inferInsert

/**
 * Per vehicle group and model: Ukrainian vehicle count with the model's lightest / heaviest unladen mass (kg) — RDW year-medians
 * for matched passenger cars, registry 1st / 99th percentiles otherwise (`source`). Backs the /stats heaviest / lightest
 * boards. Rebuilt by `scripts/src/weight-stats.ts`; see migrations 0051-0053.
 */
export const statsWeight = registry.table(
  'stats_weight',
  {
    kindGroup: text('kind_group').notNull(),
    source: text('source').notNull(),
    brand: text('brand').notNull(),
    model: text('model').notNull(),
    n: integer('n').notNull(),
    minKg: real('min_kg').notNull(),
    maxKg: real('max_kg').notNull()
  },
  t => [primaryKey({ columns: [t.kindGroup, t.brand, t.model] })]
)
export type StatsWeightInsert = typeof statsWeight.$inferInsert

/**
 * Per passenger-car model and spec metric (power, displacement, height, length, fuel tank): Ukrainian vehicle count with the
 * model's lowest / highest value. Backs the /stats spec boards. Rebuilt by scripts/src/spec-stats.ts; see migration 0063.
 */
export const statsSpec = registry.table(
  'stats_spec',
  {
    metric: text('metric').notNull(),
    source: text('source').notNull(),
    brand: text('brand').notNull(),
    model: text('model').notNull(),
    n: integer('n').notNull(),
    minVal: real('min_val').notNull(),
    maxVal: real('max_val').notNull()
  },
  t => [primaryKey({ columns: [t.metric, t.brand, t.model] })]
)
export type StatsSpecInsert = typeof statsSpec.$inferInsert

/**
 * One row per Ukrainian passenger model: dominant registry body + catalogue dimensions (mm). Backs the /read/body-types and
 * /read/sizes articles and the size explorer. Rebuilt by scripts/src/spec-stats.ts; see migration 0071.
 */
export const statsSizeModels = registry.table(
  'stats_size_models',
  {
    brand: text('brand').notNull(),
    model: text('model').notNull(),
    n: integer('n').notNull(),
    body: text('body'),
    rdwBody: text('rdw_body'),
    lengthMm: integer('length_mm'),
    widthMm: integer('width_mm'),
    heightMm: integer('height_mm'),
    wheelbaseMm: integer('wheelbase_mm'),
    source: text('source')
  },
  t => [primaryKey({ columns: [t.brand, t.model] })]
)
export type StatsSizeModelInsert = typeof statsSizeModels.$inferInsert

/**
 * Fleet histograms per metric (power_kw, hp_per_tonne, displacement_cc) of passenger cars: `bucket` = lower edge in the
 * metric's unit, `n` = cars. Backs the card's percentile bars. Rebuilt by scripts/src/spec-stats.ts; see migration 0070.
 */
export const statsDistribution = registry.table(
  'stats_distribution',
  {
    metric: text('metric').notNull(),
    bucket: integer('bucket').notNull(),
    n: integer('n').notNull()
  },
  t => [primaryKey({ columns: [t.metric, t.bucket] })]
)
export type StatsDistributionInsert = typeof statsDistribution.$inferInsert

/**
 * Registry vehicles per vehicle class and matched VehiclesDB model (vdb_id null = that class's unmatched bucket) — backs
 * the /stats markets panel. Rebuilt by `scripts/src/vdb-stats.ts`; see migrations 0040 and 0046.
 */
export const statsVdb = registry.table(
  'stats_vdb',
  {
    vdbId: text('vdb_id'),
    /** Vehicle class: car | motorcycle | truck | bus (`VdbVehicleClass` in @carplates/shared). */
    vehicleKind: text('vehicle_kind').notNull().default('car'),
    makeName: text('make_name'),
    modelName: text('model_name'),
    globalDecile: smallint('global_decile'),
    countries: text('countries').array().notNull().default([]),
    uaOnly: boolean('ua_only').notNull().default(false),
    n: integer('n').notNull()
  },
  t => [index('ix_stats_vdb_decile').on(t.globalDecile), index('ix_stats_vdb_kind').on(t.vehicleKind)]
)
export type StatsVdbInsert = typeof statsVdb.$inferInsert

/** Incremental-ingest bookkeeping: which CKAN resources have been loaded. */
export const ingestedResources = registry.table('ingested_resources', {
  ckanResourceId: text('ckan_resource_id').primaryKey(),
  name: text('name'),
  url: text('url'),
  lastModified: timestamp('last_modified', { withTimezone: true }),
  ingestedAt: timestamp('ingested_at', { withTimezone: true }).notNull().defaultNow(),
  rowCount: integer('row_count')
})
export type IngestedResourceRow = typeof ingestedResources.$inferSelect

/** Run log of the scheduled ingest jobs (`scripts/src/run-job.ts`); see migrations/0077_job_runs.sql. */
export const jobRuns = registry.table(
  'job_runs',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    job: text('job').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    status: text('status').notNull().default('running'),
    exitCode: integer('exit_code'),
    error: text('error')
  },
  t => [index('ix_job_runs_job_started').on(t.job, t.startedAt.desc())]
)

/** Manual job requests from the admin UI; claimed by the VPS worker `infra/vps/run-queued-job.sh` (migrations/0120_job_requests.sql). */
export const jobRequests = registry.table(
  'job_requests',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    job: text('job').notNull(),
    requestedBy: text('requested_by').notNull(),
    requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    status: text('status').notNull().default('queued')
  },
  t => [
    uniqueIndex('ux_job_requests_active')
      .on(t.job)
      .where(sql`${t.status} IN ('queued', 'running')`),
    index('ix_job_requests_requested').on(t.requestedAt.desc())
  ]
)

/**
 * Per-(brand, model, make year) passenger-car counts joined with the combined crash score of the NCAP-style ratings
 * that apply to them — backs the /safety statistics page. Rebuilt by `scripts/src/safety-stats.ts`; see
 * migrations/0019_stats_safety.sql.
 */
export const statsSafety = registry.table(
  'stats_safety',
  {
    brand: text('brand').notNull(),
    model: text('model').notNull(),
    makeYear: integer('make_year').notNull(),
    n: integer('n').notNull(),
    score: real('score'),
    sources: smallint('sources').notNull().default(0),
    euroncapScore: real('euroncap_score'),
    jncapScore: real('jncap_score'),
    cncapScore: real('cncap_score'),
    kncapScore: real('kncap_score'),
    iihsScore: real('iihs_score')
  },
  t => [index('ix_stats_safety_year').on(t.makeYear), index('ix_stats_safety_brand').on(t.brand)]
)
export type StatsSafetyInsert = typeof statsSafety.$inferInsert

/**
 * Format-valid plate/VIN searches that matched nothing in the registry (e.g. a plate not yet issued or ingested) —
 * see migrations/0021_missed_lookups.sql. Written by the API only.
 */
export const missedLookups = registry.table(
  'missed_lookups',
  {
    kind: text('kind').notNull(),
    value: text('value').notNull(),
    hits: integer('hits').notNull().default(1),
    firstSeen: timestamp('first_seen', { withTimezone: true }).notNull().defaultNow(),
    lastSeen: timestamp('last_seen', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.kind, t.value] }), index('ix_missed_lookups_last_seen').on(t.lastSeen)]
)

/**
 * One CarShow360 360° gallery (`scripts/src/carshow360.ts`), keyed by its carshow360 numeric id and tagged with the
 * make/model URL slugs. Facts + links only (embedded from carshow360.net) — see migrations/0028_car_models_360.sql.
 */
export const carModels360 = registry.table(
  'car_models_360',
  {
    id: integer('id').primaryKey(),
    brandSlug: text('brand_slug').notNull(),
    modelSlug: text('model_slug').notNull(),
    slug: text('slug').notNull(),
    label: text('label').notNull(),
    title: text('title'),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_car_models_360_brand_model').on(t.brandSlug, t.modelSlug)]
)
export type CarModel360Row = typeof carModels360.$inferSelect
export type CarModel360Insert = typeof carModels360.$inferInsert

/**
 * One Winner Imports interior 360° panorama (`scripts/src/winner360.ts`), keyed by Winner's `photo_recid`. Links + facts
 * only (viewed on stock.winner.ua) — see migrations/0043_winner_360.sql.
 */
export const winner360 = registry.table(
  'winner_360',
  {
    photoRecid: bigint('photo_recid', { mode: 'number' }).primaryKey(),
    brandSlug: text('brand_slug').notNull(),
    modelSlug: text('model_slug').notNull(),
    brand: text('brand').notNull(),
    model: text('model').notNull(),
    year: integer('year'),
    version: text('version'),
    fuel: text('fuel'),
    photoUrl: text('photo_url').notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_winner_360_brand_model').on(t.brandSlug, t.modelSlug)]
)
export type Winner360Row = typeof winner360.$inferSelect
export type Winner360Insert = typeof winner360.$inferInsert

/**
 * A YouTube video embedded in a brand's own-site article (`scripts/src/honda-videos.ts`), per (video, model). Links + facts
 * only — see migrations/0044_site_videos.sql.
 */
export const siteVideos = registry.table(
  'site_videos',
  {
    youtubeId: text('youtube_id').notNull(),
    modelSlug: text('model_slug').notNull(),
    brandSlug: text('brand_slug').notNull(),
    year: integer('year'),
    title: text('title').notNull(),
    articleUrl: text('article_url').notNull(),
    publishedAt: date('published_at', { mode: 'string' }),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [
    primaryKey({ columns: [t.youtubeId, t.modelSlug] }),
    index('ix_site_videos_brand_model').on(t.brandSlug, t.modelSlug)
  ]
)
export type SiteVideoRow = typeof siteVideos.$inferSelect
export type SiteVideoInsert = typeof siteVideos.$inferInsert

/**
 * User-writable account data (Phase 5) — its own `app` schema, kept apart from the derived `registry`.
 * See migrations/0034_app_accounts.sql. Written by the API only.
 */
export const app = pgSchema('app')

export const users = app.table('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Null for Telegram-only accounts (the widget gives no email). */
  email: text('email'),
  name: text('name'),
  avatarUrl: text('avatar_url'),
  role: text('role').notNull().default('user'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  /** Language for emails, refreshed on every sign-in. */
  lang: text('lang'),
  /** Set by "delete account": sessions are revoked at once, the row is purged after the grace period unless restored. */
  deletionScheduledAt: timestamp('deletion_scheduled_at', { withTimezone: true }),
  /** Explicit opt-in to the monthly "what's new" mail (default off); toggled on /profile or by the unsubscribe link. */
  marketingOptIn: boolean('marketing_opt_in').notNull().default(false),
  marketingOptInAt: timestamp('marketing_opt_in_at', { withTimezone: true })
})
export type UserRow = typeof users.$inferSelect

export const authIdentities = app.table(
  'auth_identities',
  {
    provider: text('provider').notNull(),
    subject: text('subject').notNull(),
    userId: uuid('user_id').notNull(),
    email: text('email'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.provider, t.subject] })]
)

export const sessions = app.table('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: uuid('user_id').notNull(),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  /** Public handle for "revoke this device" — the token hash never leaves the server. */
  id: uuid('id').notNull().defaultRandom(),
  /** Last (re-)authentication; sensitive actions need it < 10 min old (sudo mode). */
  authAt: timestamp('auth_at', { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  method: text('method'),
  deviceHash: text('device_hash')
})

/** Short-lived email sign-in / verification challenges (code + magic link). Hashes only; see migration 0067. */
export const emailChallenges = app.table(
  'email_challenges',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    purpose: text('purpose').notNull(),
    userId: uuid('user_id'),
    codeHash: text('code_hash').notNull(),
    linkHash: text('link_hash').notNull().unique(),
    attempts: integer('attempts').notNull().default(0),
    lang: text('lang').notNull().default('ua'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true })
  },
  t => [index('ix_email_challenges_email_created').on(t.email, t.createdAt)]
)

export type EmailChallengeRow = typeof emailChallenges.$inferSelect

export const knownDevices = app.table(
  'known_devices',
  {
    userId: uuid('user_id').notNull(),
    deviceHash: text('device_hash').notNull(),
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.userId, t.deviceHash] })]
)

/** Claim rows of the monthly digest: one per (covered month, user). See migration 0078. */
export const digestSends = app.table(
  'digest_sends',
  {
    period: text('period').notNull(),
    userId: uuid('user_id').notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.period, t.userId] })]
)

export const userFeatures = app.table(
  'user_features',
  {
    userId: uuid('user_id').notNull(),
    feature: text('feature').notNull(),
    enabled: boolean('enabled').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.userId, t.feature] })]
)

export const userSavedEntries = app.table(
  'user_saved_entries',
  {
    userId: uuid('user_id').notNull(),
    list: text('list').notNull(),
    kind: text('kind').notNull(),
    value: text('value').notNull(),
    label: text('label'),
    found: boolean('found'),
    tags: text('tags').array(),
    date: bigint('date', { mode: 'number' }).notNull(),
    deleted: boolean('deleted').notNull().default(false)
  },
  t => [primaryKey({ columns: [t.userId, t.list, t.kind, t.value] })]
)

export const userSavedComparisons = app.table(
  'user_saved_comparisons',
  {
    userId: uuid('user_id').notNull(),
    id: text('id').notNull(),
    a: text('a').notNull(),
    b: text('b').notNull(),
    labelA: text('label_a').notNull(),
    labelB: text('label_b').notNull(),
    date: bigint('date', { mode: 'number' }).notNull(),
    deleted: boolean('deleted').notNull().default(false)
  },
  t => [primaryKey({ columns: [t.userId, t.id] })]
)

/** Partner API keys: only the SHA-256 of a key is stored. See migration 0124. */
export const partnerApiKeys = app.table(
  'partner_api_keys',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull(),
    name: text('name').notNull(),
    keyPrefix: text('key_prefix').notNull(),
    keyHash: text('key_hash').notNull(),
    dailyQuota: integer('daily_quota').notNull().default(10000),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true })
  },
  t => [
    uniqueIndex('ux_partner_api_keys_hash').on(t.keyHash),
    index('ix_partner_api_keys_user').on(t.userId, t.createdAt.desc())
  ]
)

export const apiKeyUsage = app.table(
  'api_key_usage',
  {
    keyId: uuid('key_id').notNull(),
    day: date('day').notNull(),
    count: bigint('count', { mode: 'number' }).notNull().default(0)
  },
  t => [primaryKey({ columns: [t.keyId, t.day] })]
)

export const usageEvents = app.table('usage_events', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  kind: text('kind').notNull(),
  lang: text('lang'),
  found: boolean('found'),
  signedIn: boolean('signed_in').notNull().default(false)
})

export const userSettings = app.table('user_settings', {
  userId: uuid('user_id').primaryKey(),
  data: jsonb('data').notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull()
})

/** Machine translation of one Dutch recall text (keyed by its sha256) into one language by one engine. */
export const rdwRecallTexts = registry.table(
  'rdw_recall_texts',
  {
    textHash: text('text_hash').notNull(),
    lang: text('lang').notNull(),
    engine: text('engine').notNull(),
    text: text('text').notNull(),
    quality: text('quality'),
    translatedAt: timestamp('translated_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.textHash, t.lang, t.engine] })]
)
export type RdwRecallTextInsert = typeof rdwRecallTexts.$inferInsert

/** Open EV Data variants (MIT): battery, consumption and charging of electric / plug-in hybrid models. */
export const openEv = registry.table(
  'open_ev',
  {
    id: text('id').primaryKey(),
    make: text('make').notNull(),
    model: text('model').notNull(),
    variant: text('variant').notNull().default(''),
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    /** `bev` | `phev`. */
    powertrain: text('powertrain').notNull(),
    releaseYear: smallint('release_year'),
    batteryKwh: real('battery_kwh'),
    consumptionKwh100: real('consumption_kwh100'),
    acMaxKw: real('ac_max_kw'),
    acPhases: smallint('ac_phases'),
    acPorts: jsonb('ac_ports').$type<string[]>(),
    dcMaxKw: real('dc_max_kw'),
    dcPorts: jsonb('dc_ports').$type<string[]>(),
    scrapedAt: timestamp('scraped_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_open_ev_model').on(t.makeKey, t.modelKey)]
)
export type OpenEvRow = typeof openEv.$inferSelect
export type OpenEvInsert = typeof openEv.$inferInsert

/**
 * `stats_by_model` with ZAZ / Daewoo / Chevrolet spellings folded into one family row — backs the /stats top-models
 * leaderboard. Rebuilt by `scripts/src/model-family-stats.ts`; see migrations/0057_stats_model_grouped.sql.
 */
export const statsModelGrouped = registry.table(
  'stats_model_grouped',
  {
    brand: text('brand').notNull(),
    model: text('model').notNull(),
    ...statsMetrics
  },
  t => [primaryKey({ columns: [t.brand, t.model] })]
)
export type StatsModelGroupedInsert = typeof statsModelGrouped.$inferInsert

/** UK MOT (stage G) — see migration 0058. Kinds: car | van | motorcycle. */
export const motKeys = registry.table(
  'mot_keys',
  {
    kind: text('kind').notNull(),
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    make: text('make').notNull(),
    model: text('model').notNull(),
    tests: integer('tests').notNull()
  },
  t => [primaryKey({ columns: [t.kind, t.makeKey, t.modelKey] }), index('ix_mot_keys_make').on(t.makeKey)]
)
export type MotKeyInsert = typeof motKeys.$inferInsert

export const motStats = registry.table(
  'mot_stats',
  {
    kind: text('kind').notNull(),
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    modelYear: smallint('model_year').notNull(),
    band: smallint('band').notNull(),
    tests: integer('tests').notNull(),
    fails: integer('fails').notNull(),
    advisories: integer('advisories').notNull()
  },
  t => [primaryKey({ columns: [t.kind, t.makeKey, t.modelKey, t.modelYear, t.band] })]
)
export type MotStatsInsert = typeof motStats.$inferInsert

/** `[tests with a failing item, tests with an advisory]` per group code / reason code. */
export type MotCounts = Record<string, [number, number]>

export const motIssues = registry.table(
  'mot_issues',
  {
    kind: text('kind').notNull(),
    makeKey: text('make_key').notNull(),
    modelKey: text('model_key').notNull(),
    band: smallint('band').notNull(),
    tests: integer('tests').notNull(),
    dangerous: integer('dangerous').notNull(),
    groups: jsonb('groups').$type<MotCounts>().notNull(),
    reasons: jsonb('reasons').$type<MotCounts>().notNull()
  },
  t => [primaryKey({ columns: [t.kind, t.makeKey, t.modelKey, t.band] })]
)
export type MotIssuesInsert = typeof motIssues.$inferInsert

export const motBaseline = registry.table(
  'mot_baseline',
  {
    kind: text('kind').notNull(),
    band: smallint('band').notNull(),
    tests: integer('tests').notNull(),
    fails: integer('fails').notNull(),
    advisories: integer('advisories').notNull(),
    dangerous: integer('dangerous').notNull(),
    groups: jsonb('groups').$type<MotCounts>().notNull()
  },
  t => [primaryKey({ columns: [t.kind, t.band] })]
)
export type MotBaselineInsert = typeof motBaseline.$inferInsert

export const motReasons = registry.table('mot_reasons', {
  code: text('code').primaryKey(),
  groupCode: text('group_code').notNull(),
  item: text('item').notNull(),
  failText: text('fail_text').notNull(),
  watchText: text('watch_text').notNull()
})
export type MotReasonInsert = typeof motReasons.$inferInsert

export const motMeta = registry.table('mot_meta', {
  id: smallint('id').primaryKey().default(1),
  yearFrom: smallint('year_from').notNull(),
  yearTo: smallint('year_to').notNull(),
  /** Every pooled test year; null only on a row from before migration 0064 that never got backfilled. */
  years: smallint('years').array(),
  loadedAt: timestamp('loaded_at', { withTimezone: true }).notNull().defaultNow()
})

/**
 * Electrified passenger cars per powertrain ('bev' | 'hybrid'), model year, plate region ('' = none) and model. Backs the
 * /read/electric article. Rebuilt by scripts/src/ev-stats.ts; see migration 0072.
 */
export const statsEv = registry.table(
  'stats_ev',
  {
    powertrain: text('powertrain').notNull(),
    makeYear: integer('make_year').notNull(),
    region: text('region').notNull().default(''),
    brand: text('brand').notNull(),
    model: text('model').notNull(),
    n: integer('n').notNull()
  },
  t => [primaryKey({ columns: [t.powertrain, t.makeYear, t.region, t.brand, t.model] })]
)
export type StatsEvInsert = typeof statsEv.$inferInsert

/**
 * Biggest passenger-car brands per plate region (top 5, '' brand = the region's whole fleet). Backs the brand-logo layer of
 * the /stats map. Rebuilt by scripts/src/region-brand-stats.ts; see migration 0079.
 */
export const statsRegionBrand = registry.table(
  'stats_region_brand',
  {
    region: text('region').notNull(),
    brand: text('brand').notNull(),
    n: integer('n').notNull()
  },
  t => [primaryKey({ columns: [t.region, t.brand] })]
)
export type StatsRegionBrandInsert = typeof statsRegionBrand.$inferInsert

/**
 * Owner holding time per catalog model x age band at purchase ('' slugs = all models, 'all' band = every age). Rebuilt by
 * scripts/src/ownership-stats.ts; see migration 0114.
 */
export const statsOwnership = registry.table(
  'stats_ownership',
  {
    makeSlug: text('make_slug').notNull(),
    modelSlug: text('model_slug').notNull(),
    ageBand: text('age_band').notNull(),
    tenures: integer('tenures').notNull(),
    medianDays: integer('median_days').notNull(),
    p25Days: integer('p25_days').notNull(),
    p75Days: integer('p75_days').notNull(),
    flip1y: integer('flip_1y').notNull(),
    avgOwners: real('avg_owners').notNull(),
    asOf: date('as_of').notNull()
  },
  t => [primaryKey({ columns: [t.makeSlug, t.modelSlug, t.ageBand] })]
)
export type StatsOwnershipInsert = typeof statsOwnership.$inferInsert

/**
 * Wanted-for-theft cases vs registered fleet per catalog model x plate region ('' slugs = all models, '' region = all regions).
 * Rebuilt by scripts/src/theft-stats.ts; see migration 0115.
 */
export const statsTheft = registry.table(
  'stats_theft',
  {
    makeSlug: text('make_slug').notNull(),
    modelSlug: text('model_slug').notNull(),
    region: text('region').notNull(),
    cases: integer('cases').notNull(),
    wanted: integer('wanted').notNull(),
    fleet: integer('fleet').notNull(),
    asOf: date('as_of').notNull()
  },
  t => [primaryKey({ columns: [t.makeSlug, t.modelSlug, t.region] })]
)
export type StatsTheftInsert = typeof statsTheft.$inferInsert

/** VIN consistency flags, one row per VIN that has at least one ('multi_plate' | 'wmi_brand' | 'year_char'). Rebuilt by scripts/src/vin-flags.ts; see migration 0116. */
export const vinFlags = registry.table('vin_flags', {
  vin: text('vin').primaryKey(),
  flags: text('flags').array().notNull(),
  asOf: date('as_of').notNull()
})
export type VinFlagsInsert = typeof vinFlags.$inferInsert

/** A decoder learned from the registry: the most common registered car per VIN prefix (first 8 characters). Rebuilt by scripts/src/vin-patterns.ts; see migration 0119. */
export const vinPatterns = registry.table('vin_patterns', {
  pattern: text('pattern').primaryKey(),
  n: integer('n').notNull(),
  brand: text('brand').notNull(),
  model: text('model').notNull(),
  modelShare: real('model_share').notNull(),
  fuel: text('fuel'),
  capacity: integer('capacity'),
  powerKw: integer('power_kw'),
  body: text('body'),
  kind: text('kind'),
  yearMin: smallint('year_min'),
  yearMax: smallint('year_max'),
  specShare: real('spec_share').notNull(),
  asOf: date('as_of').notNull()
})
export type VinPatternsInsert = typeof vinPatterns.$inferInsert

/** Per flag: VINs flagged out of the cars the rule could be applied to (/stats totals). Rebuilt with vin_flags. */
export const statsVinFlags = registry.table('stats_vin_flags', {
  flag: text('flag').primaryKey(),
  flagged: integer('flagged').notNull(),
  checked: integer('checked').notNull(),
  asOf: date('as_of').notNull()
})
export type StatsVinFlagsInsert = typeof statsVinFlags.$inferInsert

/**
 * Per plate region: top passenger-car models, fuel classes and brand home countries ('model' | 'fuel' | 'origin'), plus the
 * region's whole fleet ('fleet', '' value). Backs the map modes of /stats. Rebuilt by scripts/src/region-facet-stats.ts; see migration 0080.
 */
export const statsRegionFacet = registry.table(
  'stats_region_facet',
  {
    facet: text('facet').notNull(),
    region: text('region').notNull(),
    value: text('value').notNull(),
    n: integer('n').notNull()
  },
  t => [primaryKey({ columns: [t.facet, t.region, t.value] })]
)
export type StatsRegionFacetInsert = typeof statsRegionFacet.$inferInsert

/** KOATUU settlement code -> 2020 raion (`geo.raion` keys); unresolved codes have no row. See migration 0128. */
export const koatuuRaion = registry.table('koatuu_raion', {
  koatuu: text('koatuu').primaryKey(),
  oblast: text('oblast').notNull(),
  raion: text('raion').notNull(),
  method: text('method').notNull()
})

/** The raion level of the /stats map. Rebuilt by scripts/src/raion-stats.ts; facets in migration 0128. */
export const statsRaion = registry.table(
  'stats_raion',
  {
    facet: text('facet').notNull(),
    oblast: text('oblast').notNull(),
    raion: text('raion').notNull(),
    value: text('value').notNull(),
    n: integer('n').notNull()
  },
  t => [primaryKey({ columns: [t.facet, t.oblast, t.raion, t.value] })]
)
export type StatsRaionInsert = typeof statsRaion.$inferInsert

/**
 * Passenger cars per origin ('import' | 'dealer'), year of that operation, VIN build country ('' = unknown) and model. Backs
 * the /read/imports article. Rebuilt by scripts/src/imports-stats.ts; see migration 0073.
 */
export const statsImports = registry.table(
  'stats_imports',
  {
    origin: text('origin').notNull(),
    regYear: integer('reg_year').notNull(),
    country: text('country').notNull().default(''),
    brand: text('brand').notNull(),
    model: text('model').notNull(),
    n: integer('n').notNull()
  },
  t => [primaryKey({ columns: [t.origin, t.regYear, t.country, t.brand, t.model] })]
)
export type StatsImportsInsert = typeof statsImports.$inferInsert

/** Passenger cars by model year, brand home country and VIN assembly country (a rollup rebuilt by `db:refresh-origin-stats`). See migrations/0076_stats_origin.sql. */
export const statsOrigin = registry.table(
  'stats_origin',
  {
    makeYear: integer('make_year').notNull(),
    brandCountry: text('brand_country').notNull().default(''),
    plantCountry: text('plant_country').notNull().default(''),
    n: integer('n').notNull()
  },
  t => [primaryKey({ columns: [t.makeYear, t.brandCountry, t.plantCountry] })]
)
export type StatsOriginInsert = typeof statsOrigin.$inferInsert

/** Brand home country by period (Wikidata); modern ISO code, mapped to the legacy state by year in the app. See migrations/0075_origin.sql. */
export const brandOriginPeriod = registry.table(
  'brand_origin_period',
  {
    brandSlug: text('brand_slug').notNull(),
    fromYear: smallint('from_year').notNull().default(0),
    toYear: smallint('to_year'),
    countryCode: text('country_code').notNull(),
    foundedYear: smallint('founded_year'),
    hqCity: text('hq_city'),
    source: text('source').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.brandSlug, t.fromYear] })]
)
export type BrandOriginPeriodRow = typeof brandOriginPeriod.$inferSelect
export type BrandOriginPeriodInsert = typeof brandOriginPeriod.$inferInsert

/** Brand ownership history (Wikidata). Gaps mean "unknown". */
export const brandOwnership = registry.table(
  'brand_ownership',
  {
    brandSlug: text('brand_slug').notNull(),
    ownerName: text('owner_name').notNull(),
    ownerCountry: text('owner_country'),
    fromYear: smallint('from_year').notNull().default(0),
    toYear: smallint('to_year'),
    source: text('source').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.brandSlug, t.ownerName, t.fromYear] })]
)
export type BrandOwnershipRow = typeof brandOwnership.$inferSelect
export type BrandOwnershipInsert = typeof brandOwnership.$inferInsert

/** Hand-curated plants per model (release 2). `city` '' = unknown. */
export const modelPlant = registry.table(
  'model_plant',
  {
    brandSlug: text('brand_slug').notNull(),
    modelSlug: text('model_slug').notNull(),
    countryCode: text('country_code').notNull(),
    city: text('city').notNull().default(''),
    fromYear: smallint('from_year').notNull().default(0),
    toYear: smallint('to_year'),
    sourceUrl: text('source_url').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.brandSlug, t.modelSlug, t.countryCode, t.city, t.fromYear] })]
)
export type ModelPlantRow = typeof modelPlant.$inferSelect
export type ModelPlantInsert = typeof modelPlant.$inferInsert

/** VIN world-manufacturer-identifier list (NHTSA). */
export const wmiPrefix = registry.table(
  'wmi_prefix',
  {
    wmi: text('wmi').notNull(),
    fromYear: smallint('from_year').notNull().default(0),
    toYear: smallint('to_year'),
    maker: text('maker'),
    countryCode: text('country_code'),
    region: text('region'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.wmi, t.fromYear] })]
)
export type WmiPrefixRow = typeof wmiPrefix.$inferSelect
export type WmiPrefixInsert = typeof wmiPrefix.$inferInsert

/** 3DTuning car pages (link-out index, see migration 0096): `path` has no locale. */
export const tuningLinks = registry.table(
  'tuning_links',
  {
    makeSlug: text('make_slug').notNull(),
    modelSlug: text('model_slug').notNull(),
    body: text('body').notNull().default(''),
    generation: text('generation').notNull().default(''),
    startYear: smallint('start_year').notNull(),
    path: text('path').primaryKey(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_tuning_links_make_model').on(t.makeSlug, t.modelSlug)]
)
export type TuningLinkRow = typeof tuningLinks.$inferSelect
export type TuningLinkInsert = typeof tuningLinks.$inferInsert

/** Official manufacturer links (configurator / model page; link-out only, see migration 0097). */
export const oemLinks = registry.table(
  'oem_links',
  {
    makeSlug: text('make_slug').notNull(),
    modelSlug: text('model_slug').notNull(),
    variant: text('variant').notNull().default(''),
    url: text('url').notNull(),
    kind: text('kind').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.makeSlug, t.modelSlug, t.variant, t.url] })]
)
export type OemLinkRow = typeof oemLinks.$inferSelect
export type OemLinkInsert = typeof oemLinks.$inferInsert

/** Air-raid alert history per oblast, source and UTC start day (MIT siren dataset rollup, see migration 0098). */
export const alarmHistoryDaily = registry.table(
  'alarm_history_daily',
  {
    region: text('region').notNull(),
    source: text('source').notNull(),
    day: date('day', { mode: 'string' }).notNull(),
    alerts: integer('alerts').notNull(),
    seconds: integer('seconds').notNull(),
    longestSeconds: integer('longest_seconds').notNull(),
    estimatedAlerts: integer('estimated_alerts').notNull().default(0)
  },
  t => [primaryKey({ columns: [t.region, t.source, t.day] }), index('ix_alarm_history_daily_day').on(t.day)]
)
export type AlarmHistoryDailyRow = typeof alarmHistoryDaily.$inferSelect
export type AlarmHistoryDailyInsert = typeof alarmHistoryDaily.$inferInsert

/** Live air-raid alerts recorded by the API poller, one row per area alert (open while `ended_at` is null); migration 0099. */
export const alarmEvents = registry.table(
  'alarm_events',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    areaId: text('area_id').notNull(),
    areaName: text('area_name').notNull(),
    region: text('region').notNull(),
    kind: text('kind').notNull(),
    level: text('level'),
    types: text('types').array().notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true })
  },
  t => [
    index('ix_alarm_events_started').on(t.startedAt),
    uniqueIndex('ux_alarm_events_open')
      .on(t.areaId)
      .where(sql`${t.endedAt} IS NULL`)
  ]
)
export type AlarmEventRow = typeof alarmEvents.$inferSelect
export type AlarmEventInsert = typeof alarmEvents.$inferInsert

/** Daily war-loss totals (General Staff figures via russianwarship.rip), migration 0100. `stats` = totals, `increase` = the day's change. */
export const warLossesDaily = registry.table('war_losses_daily', {
  day: date('day', { mode: 'string' }).primaryKey(),
  dayNumber: integer('day_number'),
  resource: text('resource'),
  stats: jsonb('stats').$type<Record<string, number | null | undefined>>().notNull(),
  increase: jsonb('increase').$type<Record<string, number | null | undefined>>().notNull().default({}),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
})
export type WarLossesDailyRow = typeof warLossesDaily.$inferSelect
export type WarLossesDailyInsert = typeof warLossesDaily.$inferInsert

/** Recovery projects from DREAM (dream.gov.ua public API), migration 0102. `oblastCode` = KATOTTG prefix (`UA51`); `committedUah` = committed finance lines. */
export const dreamProjects = registry.table(
  'dream_projects',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull(),
    status: text('status').notNull(),
    projectType: text('project_type'),
    purpose: text('purpose'),
    title: text('title'),
    oblastCode: text('oblast_code'),
    committedUah: numeric('committed_uah', { precision: 18, scale: 2, mode: 'number' }).notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_dream_projects_oblast').on(t.oblastCode), index('ix_dream_projects_updated').on(t.updatedAt)]
)
export type DreamProjectRow = typeof dreamProjects.$inferSelect
export type DreamProjectInsert = typeof dreamProjects.$inferInsert

/** How a make is said, one row per (brand, site language ua/ru/en), migration 0103. `ipaLang` = language the IPA is for. */
export const brandPronunciation = registry.table(
  'brand_pronunciation',
  {
    brandSlug: text('brand_slug').notNull(),
    lang: text('lang').notNull(),
    ipa: text('ipa'),
    ipaLang: text('ipa_lang'),
    respell: text('respell'),
    source: text('source').notNull(),
    rev: bigint('rev', { mode: 'number' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.brandSlug, t.lang] })]
)
export type BrandPronunciationRow = typeof brandPronunciation.$inferSelect
export type BrandPronunciationInsert = typeof brandPronunciation.$inferInsert

/** Origin-language audio clip of a make (Commons file or generated), migration 0103. */
export const brandPronunciationAudio = registry.table('brand_pronunciation_audio', {
  brandSlug: text('brand_slug').primaryKey(),
  lang: text('lang').notNull(),
  url: text('url').notNull(),
  author: text('author'),
  license: text('license'),
  kind: text('kind').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
})
export type BrandPronunciationAudioRow = typeof brandPronunciationAudio.$inferSelect
export type BrandPronunciationAudioInsert = typeof brandPronunciationAudio.$inferInsert

/**
 * Model catalog (`/cars/:make/:model`): raw registry (brand, model) -> slugs, one row per model with its rollup, one per make.
 * Rebuilt by scripts/src/catalog-build.ts; see migration 0081.
 */
export const catalogAlias = registry.table(
  'catalog_alias',
  {
    brand: text('brand').notNull(),
    model: text('model').notNull(),
    makeSlug: text('make_slug').notNull(),
    modelSlug: text('model_slug').notNull(),
    how: text('how').notNull()
  },
  t => [primaryKey({ columns: [t.brand, t.model] }), index('ix_catalog_alias_slugs').on(t.makeSlug, t.modelSlug)]
)
export type CatalogAliasInsert = typeof catalogAlias.$inferInsert

export const catalogModel = registry.table(
  'catalog_model',
  {
    makeSlug: text('make_slug').notNull(),
    modelSlug: text('model_slug').notNull(),
    makeName: text('make_name').notNull(),
    modelName: text('model_name').notNull(),
    n: integer('n').notNull(),
    yearMin: smallint('year_min'),
    yearMax: smallint('year_max'),
    topRawBrand: text('top_raw_brand').notNull(),
    topRawModel: text('top_raw_model').notNull(),
    kindGroup: text('kind_group').notNull(),
    rank: integer('rank').notNull(),
    indexable: boolean('indexable').notNull(),
    stats: jsonb('stats').notNull()
  },
  t => [primaryKey({ columns: [t.makeSlug, t.modelSlug] })]
)
export type CatalogModelInsert = typeof catalogModel.$inferInsert

export const catalogYearStats = registry.table(
  'catalog_year_stats',
  {
    makeSlug: text('make_slug').notNull(),
    modelSlug: text('model_slug').notNull(),
    byYear: jsonb('by_year').notNull()
  },
  t => [primaryKey({ columns: [t.makeSlug, t.modelSlug] })]
)
export type CatalogYearStatsInsert = typeof catalogYearStats.$inferInsert

export const catalogMake = registry.table('catalog_make', {
  makeSlug: text('make_slug').primaryKey(),
  makeName: text('make_name').notNull(),
  n: integer('n').notNull(),
  models: integer('models').notNull()
})
export type CatalogMakeInsert = typeof catalogMake.$inferInsert

/** Shareable photo-search links: the photo itself lives in a private R2 bucket (`object_key`), the link is a capability token. */
export const sharedPhotos = app.table(
  'shared_photos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull(),
    /** SHA-256 hex of the 128-bit link token; the token itself is never stored. */
    tokenHash: text('token_hash').notNull(),
    objectKey: text('object_key').notNull(),
    plate: text('plate').notNull(),
    /** The server's own ALPR reads as `PlateCandidate[]` (boxes are 0-1 fractions). */
    candidates: jsonb('candidates').notNull(),
    bytes: integer('bytes').notNull(),
    /** Pixel size of the stored copy (null for rows from before migration 0089): sent as og:image:width/height. */
    width: integer('width'),
    height: integer('height'),
    /** `{ facesBlurred, originalSize, storedSize }` (null before migration 0090): what the copy lost versus the upload. */
    removed: jsonb('removed'),
    /** Private unblurred upload kept only until the share is confirmed (manual blur editor), null otherwise (migration 0091). */
    originalKey: text('original_key'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    /** Admin takedown: `UPDATE app.shared_photos SET revoked_at = now() WHERE …`. */
    revokedAt: timestamp('revoked_at', { withTimezone: true })
  },
  t => [
    uniqueIndex('ux_shared_photos_token').on(t.tokenHash),
    index('ix_shared_photos_user').on(t.userId),
    index('ix_shared_photos_expires').on(t.expiresAt),
    index('ix_shared_photos_original')
      .on(t.createdAt)
      .where(sql`${t.originalKey} is not null`)
  ]
)

/** "Cars for sale" cache (CarAPIS, docs/market-plan.md): mapped answers by key (`list:` / `detail:` / `slug:`), kept for stale-while-revalidate. */
export const marketCache = app.table(
  'market_cache',
  {
    key: text('key').primaryKey(),
    payload: jsonb('payload').notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_market_cache_fetched').on(t.fetchedAt)]
)

/** Listing ids seen in a cached list answer: the allow-list of `GET /api/market/go/:id`. */
export const marketListing = app.table(
  'market_listing',
  {
    id: text('id').primaryKey(),
    cacheKey: text('cache_key').notNull(),
    seenAt: timestamp('seen_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('ix_market_listing_seen').on(t.seenAt)]
)

/** CarAPIS requests per UTC day (no rate-limit header upstream, so we count): list calls stop at 85, details may use the rest of 100. */
export const marketBudget = app.table('market_budget', {
  day: date('day').primaryKey(),
  listUsed: integer('list_used').notNull().default(0),
  detailUsed: integer('detail_used').notNull().default(0),
  cacheHits: integer('cache_hits').notNull().default(0),
  ua: integer('ua').notNull().default(0),
  eu: integer('eu').notNull().default(0)
})

/** Embedding dimensions of the local embedder (`multilingual-e5-small`); the column type in migration 0107 must match. `vector` is Drizzle's built-in pgvector column. */
export const AI_EMBEDDING_DIMENSIONS = 384

/** Source of an `ai_chunks` row: app help, registration law, catalog names / aliases, recall texts, UK MOT common faults (the CHECK in migrations 0107 / 0110). */
export const AI_CHUNK_SOURCES = ['help', 'law', 'catalog', 'recall', 'mot'] as const
export type AiChunkSource = (typeof AI_CHUNK_SOURCES)[number]

/** Embedded text chunks for semantic search / RAG (docs/ai-chat-plan.md). Written by `pnpm ai:index`, read by the API. */
export const aiChunks = app.table(
  'ai_chunks',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    source: text('source').$type<AiChunkSource>().notNull(),
    docId: text('doc_id').notNull(),
    lang: text('lang').$type<'ua' | 'ru' | 'en'>().notNull(),
    title: text('title').notNull(),
    url: text('url'),
    /** `<make>/<model>` slugs the document covers (recall chunks, migration 0109; the one model of a mot chunk); null for help / catalog. */
    models: text('models').array(),
    content: text('content').notNull(),
    /** sha256 of (source, doc_id, lang, content): unchanged text is not re-embedded. */
    contentHash: text('content_hash').notNull(),
    /** Embedder id; a row from another model is stale. */
    model: text('model').notNull(),
    embedding: vector('embedding', { dimensions: AI_EMBEDDING_DIMENSIONS }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [
    uniqueIndex('ux_ai_chunks_content_hash').on(t.contentHash),
    index('ix_ai_chunks_source_doc').on(t.source, t.docId),
    index('ix_ai_chunks_models').using('gin', t.models),
    index('ix_ai_chunks_embedding').using('hnsw', t.embedding.op('vector_cosine_ops'))
  ]
)
export type AiChunkRow = typeof aiChunks.$inferSelect
export type AiChunkInsert = typeof aiChunks.$inferInsert

/**
 * Semantic-search queries whose best chunk was too far (migration 0108). `bestScore` is the cosine DISTANCE of the nearest chunk.
 * Written by the API only; no IP / user id, plate- and VIN-looking text masked.
 */
export const searchMisses = app.table(
  'search_misses',
  {
    queryNorm: text('query_norm').notNull(),
    lang: text('lang').$type<'ua' | 'ru' | 'en'>().notNull(),
    hits: integer('hits').notNull().default(1),
    bestScore: real('best_score'),
    nearestChunkId: bigint('nearest_chunk_id', { mode: 'number' }),
    lastSeen: timestamp('last_seen', { withTimezone: true }).notNull().defaultNow(),
    /** Admin triage label (B3a, migration 0112); NULL = not triaged. */
    triageLabel: text('triage_label').$type<'off_topic' | 'needs_chunk' | 'needs_alias' | 'real_fault' | 'ignore'>(),
    triagedAt: timestamp('triaged_at', { withTimezone: true }),
    /** Set = "promote to golden set": `pnpm ai:golden:export` prints it, `promoteExpect` is the expected docId prefix or 'miss'. */
    promotedAt: timestamp('promoted_at', { withTimezone: true }),
    promoteExpect: text('promote_expect')
  },
  t => [primaryKey({ columns: [t.queryNorm, t.lang] }), index('ix_search_misses_last_seen').on(t.lastSeen.desc())]
)
export type SearchMissRow = typeof searchMisses.$inferSelect

/** Global daily budget counter of the Gemini chat (Phase B). */
export const aiUsage = app.table('ai_usage', {
  day: date('day').primaryKey(),
  requests: integer('requests').notNull().default(0),
  tokens: integer('tokens').notNull().default(0),
  messages: integer('messages').notNull().default(0),
  toolCalls: integer('tool_calls').notNull().default(0),
  inputTokens: integer('input_tokens').notNull().default(0),
  outputTokens: integer('output_tokens').notNull().default(0),
  /** Error count per code (`rate`, `unavailable`, `budget`), counters only. */
  errors: jsonb('errors').$type<Record<string, number>>().notNull().default({})
})

/** One row per finished chat answer: ids and counters only, never message text (migration 0113). */
export const chatTraces = app.table(
  'chat_traces',
  {
    id: uuid('id').primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    day: date('day').notNull().defaultNow(),
    lang: text('lang').notNull(),
    chunkIds: text('chunk_ids')
      .array()
      .notNull()
      .default(sql`'{}'`),
    distances: real('distances')
      .array()
      .notNull()
      .default(sql`'{}'`),
    tools: jsonb('tools').$type<{ name: string; ms: number; ok: boolean }[]>().notNull().default([]),
    geminiCalls: integer('gemini_calls').notNull().default(0),
    tokensIn: integer('tokens_in').notNull().default(0),
    tokensOut: integer('tokens_out').notNull().default(0),
    errorCode: text('error_code'),
    msFirstToken: integer('ms_first_token'),
    msDone: integer('ms_done'),
    rating: text('rating'),
    reason: text('reason'),
    citedClick: boolean('cited_click').notNull().default(false),
    provider: text('provider').$type<'local' | 'cloud'>(),
    model: text('model'),
    fallbackReason: text('fallback_reason')
  },
  t => [index('ix_chat_traces_day').on(t.day)]
)
