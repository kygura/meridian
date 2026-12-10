// Spots (ADR 0027): natural places marked by their own coordinates, not keyed on a City.
// Shapes mirror src/types.ts Spot. Each spot's comfort comes from its own 0.25 degree climate cell.

import { readFileSync } from "fs";
import { getDataPath } from "./paths.js";
import { cellKeyFor, decodeMonths } from "./climateNormals.js";
import { climateCells } from "./seasonality.js";
import { spotsFileSchema, type Spot } from "./spotSchemas.js";
import type { getCities } from "./cities.js";

export { LANDSCAPES, spotRefSchema, spotSchema, type Spot } from "./spotSchemas.js";

let cached: Spot[] | null = null;

/** Every spot in data/spots.json. A malformed file throws: the dataset is committed and tested; a missing one gives none. */
export function getSpots(): Spot[] {
  if (cached) return cached;
  let text: string;
  try {
    text = readFileSync(getDataPath("spots.json"), "utf-8");
  } catch {
    // A DATA_DIR without the file (tests, overrides) has no spots.
    return (cached = []);
  }
  const parsed = spotsFileSchema.parse(JSON.parse(text));
  cached = parsed.spots;
  return cached;
}

export function resetSpotsCache(): void {
  cached = null;
}

/** Landscapes scored as places you swim at (ADR 0028): humid heat is not held against them. */
export const WATER_LANDSCAPES: ReadonlyArray<Spot["landscape"]> = ["coast", "reefs", "islands"];

/** The 12 monthly Comfort Index scores of a spot's own cell, or null where the cell has none yet (a gap, not a guess). */
export function spotComfort(spot: Pick<Spot, "lat" | "lng"> & { landscape?: Spot["landscape"] }): number[] | null {
  const water = spot.landscape !== undefined && WATER_LANDSCAPES.includes(spot.landscape);
  const months = decodeMonths(climateCells()[cellKeyFor(spot.lat, spot.lng)], { water });
  return months ? months.map((m) => m.score) : null;
}

/**
 * Spots as places for the climate backfill plan (the script and the nightly job): population 0 and
 * id "spot:<id>", so a cell a city shares is fetched once and a remote one still gets filled.
 */
export function spotPlaces(): ReturnType<typeof getCities> {
  return getSpots().map((s) => ({ id: `spot:${s.id}`, name: s.name, country: s.country, lat: s.lat, lng: s.lng, population: 0 })) as unknown as ReturnType<typeof getCities>;
}
