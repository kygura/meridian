import type { City } from "../types";
import { hasOwnAirport } from "../lib/airport";

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Local city search, airport first (ported from the old trips page). Matches name (accents
 * ignored), exact IATA code, airport name, or country prefix. A place called exactly what was
 * typed comes first, then cities with an airport of their own, then well-known places, then by
 * population. Needs two characters.
 */
export function searchCities(cities: City[], q: string, limit = 8, excludeIds?: ReadonlySet<string>): City[] {
  const s = fold(q.trim());
  if (s.length < 2) return [];
  const hits: { c: City; rank: number }[] = [];
  for (const c of cities) {
    if (excludeIds?.has(c.id)) continue;
    const name = fold(c.name);
    const own = hasOwnAirport(c);
    const code = own && c.iata?.toLowerCase() === s;
    if (!name.includes(s) && !code && !c.airportName?.toLowerCase().includes(s) && !fold(c.country).startsWith(s)) continue;
    hits.push({ c, rank: (name === s || code ? 4 : 0) + (own ? 2 : 0) + (c.prominent ? 1 : 0) });
  }
  return hits
    .sort((a, b) => b.rank - a.rank || b.c.population - a.c.population)
    .slice(0, limit)
    .map((h) => h.c);
}
