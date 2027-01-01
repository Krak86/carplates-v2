# What's next: ordered plan

Written 2027-01-01 from the `/features` "What's next" list: quick tasks first, then longer ones, then research that may give nothing.
One task per session; tick it here and keep `UPCOMING_FEATURES` (`apps/web/src/lib/paid-features.ts`) in step. Detailed plans are linked, not copied.

## Order

Already done: AI chat assistant, more model photos with a thumbnail strip.

### A. Quick tasks (the data and most of the code exist)

- [x] (2027-01-01) **1. Refresh the `/features` list.** In `apps/web/src/lib/paid-features.ts` remove `ai_chat` and `wiki_photos`. In `i18n/{ua,ru,en}.json` drop their `paid.soon.*` keys and reword five items to what is left: compare (export with pictures, ready-made popular pairs), mileage (check the seller's number), timeline (recalls), game (second track, ghost lap), depreciation ("best time to sell" hint). Done when: 12 rows in all three languages.
- [x] (2027-01-01) **2. Seller's mileage check.** A "seller says N km" field in `FiMileage.tsx`, compared with the p25 / p50 / p75 already loaded: below, within or above the typical range. Kept in the browser only. Wording: compares with inspections in Finland, never "the odometer was rolled back". Done when: the verdict is a tested pure helper and is hidden without data.
- [x] (2027-01-01) **3. Home page counters.** One lazy line: registry records, sources, date of the latest data, from `GET /api/data-status` (`counts`, `registry.lastDate`), linking to `/data-status`. Done when: no layout shift, and nothing is shown if the request fails. Start from: `dataStatusQuery` (`lib/queries`), `routes/data-status/datasets.ts` (the source list), `docs/features-reference.md` "Data freshness"; then close `PLAN.md` carVertical idea 6 and remove `trust_counters`.
- [x] (2027-01-01) **4. Recalls in the car's timeline.** Add dated campaigns (RDW, NHTSA, Canada) to `RegistrationTimeline.tsx`, the way auction lots are merged now. Recalls match the model, not the car, so label them "recall for this model" and group them when there are many. Done when: the merge helper is tested and undated recalls are left out.

### B. Longer tasks (clear value, more work)

- [x] (2027-01-01) **5. Atom feed.** `/feed.xml` per language: releases and guides first, monthly stats later. Steps: `PLAN.md` "Atom feed". Blocker: none.
- [ ] **6. Compare: pictures in Word / PDF.** Curves first (the export already has a `chart` section), then radar and size pictures. See `docs/compare-plan.md` phase 3. Blocker: none.
- [ ] **7. Game: ghost of the best lap.** The road is random on every drive, so a ghost needs a fixed seed: add a "same track" mode (`setMatch` already builds a seeded road), then record and replay the best lap per seed.
- [ ] **8. Game: second track.** A few named seeds with their own scenery. Do it after 7, which adds the track choice.
- [ ] **9. Year pages `/cars/:make/:model/:year`.** See `docs/catalog-plan.md` block 4. **Blocked:** the owner checks in Search Console that the first 300 model pages are indexed.
- [ ] **10. Compare: popular pairs as indexable pages.** See `docs/compare-plan.md` phase 4. Do it after 9, for the same indexing reason.
- [ ] **11. Telegram bot.** Plate or VIN in, short answer and link out. Plan: `PLAN.md` "Telegram bot". **Blocked:** the audience check in `docs/discovery-plan.md`, and the owner creates the bot.
- [ ] **12. Widget for other sites.** Iframe with lookup; the largest task here. Plan: `docs/assistant-plan.md`. **Blocked:** owner approval of scope and of the data shown elsewhere. It also unblocks the WordPress plugin v2.

### C. Research first (may give nothing)

Each starts with a short check and stops if the answer is no.

- [ ] **13. CO2 class A-G.** Question: is there an official A-G scale we can cite for passenger cars, and does it fit our mix of WLTP, NEDC and EPA figures? Stop if: the scale is national only or needs WLTP values most cars lack. Fallback: keep the four-colour badge.
- [ ] **14. AI chat: registration law answers.** Question: can the law texts be reused and kept current, and does the chat answer a test set correctly from them? Stop if: answers are wrong or outdated, since bad legal advice is worse than none. Fallback: link to the official page. See `docs/ai-chat-plan.md` section 4.
- [ ] **15. Per-capita statistics.** Question: is a pre-war denominator (Ukrstat, latest year 2022) acceptable? Stop if: no, because migration since 2022 makes regional figures misleading. Fallback: shares of the fleet, as now.
- [ ] **16. "Best time to sell" hint.** Question: is there real price-by-age data? Our curve is an assumed Dutch tax table, so a hint from it would only repeat the table. CarAPIS listings may not be aggregated; SETAM / Prozorro prices are forced sales. Stop if: there are too few sales per model and age. Fallback: keep the value-by-age chart.
