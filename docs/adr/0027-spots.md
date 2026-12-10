# Spots: natural places on the globe, with their own climate

**Why.** Meridian's unit is the City: climate, fares, legs and trips are all keyed on `cityId`. The most beautiful places are rarely cities. Moraine Lake is 150 km from Calgary, the Lemaire Channel has no city at all, and a trip to Patagonia is planned around Torres del Paine, not Puerto Natales. Atlas already had a narrow version of this (ADR 0020): a wishlist entry's `spot`, a `{ name, lat, lng }` beside the airport city. This makes the spot a first-class type.

**The type.** `Spot` (`src/types.ts`, zod twin in `server/lib/spotSchemas.ts`): `id` (slug), `name`, `country` (ISO 2; AQ for Antarctica), `lat`, `lng`, `landscape`, `bestMonths` (one or more MonthSpans, no year) and `why` (one line). `SpotRef` is `Pick<Spot, "name" | "lat" | "lng">`, and the Atlas wishlist's `spot` is now that type. Its JSON is unchanged, so stored wishlists and Atlas's own client need nothing.

**Standalone, not anchored.** A spot has no `cityId`. Its Comfort Index comes from its own 0.25 degree climate cell (`cellKeyFor` + `decodeMonths`), the same cells cities read. A cell that has not been fetched is "no data", never borrowed from the nearest city. `scripts/backfill-climate.ts` and the nightly climate job put spot cells in their plan as population-0 places (`spotPlaces`; the nightly job does them first), so a cell a spot shares with a city is fetched once, and a remote one still gets filled. The nearest airport city is computed when needed (map hint, map click) and never stored.

**In trips.** A stop lists the spots visited from it: `TripNode.spotIds?: string[]`. The route, legs, flight search and bookings are unchanged; a spot is not a node. `planOnlyNode` keeps spot ids when a trip is duplicated (they are part of the plan, not the dated itinerary), `cleanNodeItinerary` dedupes them on import, and the server's trip schema accepts at most 50 slugs per stop. An id the dataset no longer has is kept in storage and skipped by readers. The trip editor shows the stop's spots as chips (dashed when none of the stop's months is a best month) and offers the spots within 600 km (`NEAR_KM`) nearest first.

**On the map.** Layer `ov-spots`, on by default (`spots` in the map prefs; older saves get it from the defaults). A spot is filled in its best months for the month on the slider and a hollow ring outside them. Hovering shows the landscape, best months and the distance to the nearest airport city; clicking opens that city's panel, since a spot has no panel of its own yet.

**Data.** `data/spots.json`: 40 natural places on every continent, hand-picked. Best months are the conventional visiting seasons, a first pass to check against each spot's own Comfort Index as its cell fills in. Served with comfort at `GET /api/spots` (public, read-only, no provider call); the client also bundles the file for the map and the editor so they work offline.

**Comfort for water spots.** Coast and reef spots are scored without the humid-heat penalty: ADR 0028.

**Not done.** No spot panel, no spot search in the finder, no spots in the Agent's tools, no spots on Share Links or in the calendar feed. No man-made places: the first curation is natural only.

Rejected:

- **Anchoring each spot to a city** (climate and fares from the anchor). Simpler, but wrong where it matters most: Jökulsárlón is not Reykjavík's weather, and the Lemaire Channel has no city.
- **A spot as its own trip node.** Day trips would show on the route, but `TripNode` would become a union, and leg modes, flight search and bookings would all need to skip spots.
