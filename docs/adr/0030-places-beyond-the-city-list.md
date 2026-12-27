# Places beyond the city list, and the airport they use

**Why.** The Algarve, Ubud and Byron Bay could not be found in Meridian. Two causes:

1. `GET /api/cities` capped `limit` at 5,000 while the app asked for 10,000. The list held 5,976, so the last 976, the airport cities added at load (Faro among them), never reached the app.
2. `data/worldcities.csv` is a list of 4,661 larger cities. Small towns, islands and regions people travel to are not in it.

**The places.** `data/places.json`, 13,389 of them: every destination English Wikivoyage covers that is a town with two or more Wikivoyage editions (or one, and 10,000 people), or a region or island with four or more, up to 60,000 km². Parks, roads, airports, city districts, countries and larger regions are left out. Facts are from Wikidata (CC0). A place already listed under any of its names is skipped (Gothenburg is listed as Göteborg). `scripts/build-places.ts` holds the thresholds, and keeps an id once written, because trips store ids. A rebuild with no news leaves the file alone.

**They are Cities, in a second list.** A place is a `City` with a `kind` (`town` or `region`), so trips, legs, climate and the panel work unchanged. `getCities()` still returns only the original list; `allPlaces()` returns both. Search, name matching and `/api/cities` use both. Whatever turns a position, an airport code or a country into one city keeps to `getCities()`: a night in Lisbon must not become a night in Amadora. A region's population is stored as 0, or it would outrank every town in it.

**The airport.** A place, or a listed city with no airport within 100 km, takes the nearest scheduled airport up to 500 km away, in its own country first. It gets the airport's `iata` and `airportKm`, but no `hub`. `hasOwnAirport()` (`src/lib/airport.ts`) tells the two apart; ask it, not `iata`, when a city stands for its airport. `airportKm` is also set on a listed city whose airport is in another one (Kandy and CMB, 87 km).

**Flights.** A flight leg adds the way to an airport 25 km or more away, at the rate for a drive, and says so. This raises the estimate for listed cities like Kandy too. Two places on the same airport are never offered a flight.

**Climate.** The nightly backfill keeps to the city list and spots. A place's climate is fetched when someone opens it, or read from a cell already stored.

**Payload.** The whole list is over 4 MB, near what a Vercel function may return, so the app reads it in pages of 10,000 (`src/lib/cityList.ts`).

**Not done.** "Nearest" is a straight line: Zermatt gets Lugano, though people fly to Geneva or Zurich. Places have no city-level data (rent, internet, beauty), so map colours and "Places like this" leave them out. Airports OurAirports lists as small are still missing from `data/airports.json`.

Rejected:

- **Adding rows to `worldcities.csv`.** Its order and names decide ids and which city an airport belongs to.
- **GeoNames towns by population.** It adds thousands of suburbs and still misses the Algarve, which is not a town.
