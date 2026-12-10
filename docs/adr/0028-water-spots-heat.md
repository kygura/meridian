# Water spots: humid heat is not held against coast, reef and island spots

**Why.** The Comfort Index scores a month for walking a city. Above a 20°C mean it falls away, so a humid tropical month (27–28°C, warm nights) reads poor. For a reef or a beach that heat is the point: Raja Ampat scored about 28 in every month, and La Digue 30–61, including the months people go. A spot's best months and its score disagreed for exactly the places the score should help with.

**Decision.** A Spot whose Landscape is `coast`, `reefs` or `islands` is scored on `WATER_TEMP_CURVE` (`src/lib/comfort.ts`): the same as `TEMP_CURVE` up to 16°C, then full marks through a 28°C mean, falling to 80 at 30°C, 55 at 32°C, 25 at 34°C and 0 at 36°C. Heat past what the sea can take still counts. Every other term is unchanged. Rain now takes its full share, since the heat score no longer absorbs mugginess (`rainShare` reads the temperature score, which is 100). `comfortBreakdown` and `comfortScore` take an optional `{ water }`; `decodeMonths` passes it through; `spotComfort` sets it from the spot's landscape (`WATER_LANDSCAPES` in `server/lib/spots.ts`).

**Effect.** Raja Ampat: about 28 → about 65 (rain, 300+ mm every month, is what keeps it there). La Digue: 30–61 → 65–93, highest in the dry Jun–Aug trade-wind months rather than its listed Apr–May and Oct–Nov calm-sea windows. Whitehaven Beach: 27–94 → 65–100; its wet summer rises most, and its 21–23°C winter goes up a few points to full marks. Bora Bora: 28–63 → 65–94, best May–Sep as listed. Ha Long Bay: its wet summer rises from about 20 to 59; rain (300–480 mm) still keeps it below its spring and autumn, but typhoon risk is not in the index.

**Scope.** Spots only. Cities, regions, Rotations, Personal Windows and the breakdown shown in a city panel keep `TEMP_CURVE`. `islands` counts too: Bora Bora, El Nido and Ha Long Bay are visited from the water, and Bora Bora otherwise scored 28–63 in its own best months.

Rejected:

- **Show best months beside an unchanged score.** Honest about the formula, but it leaves the map's comfort colour wrong for every tropical spot.
- **A water exception for coastal cities.** A city is scored for city days; Bangkok's August is not better because there is a sea nearby.
