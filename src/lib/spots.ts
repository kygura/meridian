// Spots (ADR 0027): natural places worth a detour, marked on the globe by their own coordinates.
// Standalone: a spot is not a City. A trip stop lists the spots visited from it (TripNode.spotIds);
// "near" a city is worked out here from distance, never stored.

import { hasOwnAirport } from "./airport";
import { haversineKm } from "./geo";
import { spanHas, spanLabel } from "./season";
import { apiUrl } from "./api";
import type { City, Landscape, Spot } from "../types";
import dataset from "../../data/spots.json";

export const SPOTS: Spot[] = (dataset as { spots: Spot[] }).spots;

const BY_ID = new Map(SPOTS.map((s) => [s.id, s]));

export function spotById(id: string): Spot | undefined {
  return BY_ID.get(id);
}

/** The spots behind a stop's spotIds, in order. Unknown ids (a spot since removed) are skipped. */
export function spotsOf(ids: readonly string[] | undefined): Spot[] {
  return (ids ?? []).map((id) => BY_ID.get(id)).filter((s): s is Spot => !!s);
}

export const LANDSCAPE_LABEL: Record<Landscape, string> = {
  mountains: "Mountains",
  lakes: "Lakes",
  falls: "Waterfalls",
  fjords: "Fjords",
  glaciers: "Ice",
  coast: "Coast",
  islands: "Islands",
  reefs: "Reefs",
  desert: "Desert",
  canyons: "Canyons",
  rocks: "Rock formations",
  wildlife: "Wildlife",
};

/** Whether a month (1-12) falls in one of the spot's best spans. */
export function spotInSeason(spot: Spot, month: number): boolean {
  return spot.bestMonths.some((span) => spanHas(span, month));
}

/** "Nov–Mar" or "Mar–May, Aug–Oct". */
export function bestMonthsLabel(spot: Spot): string {
  return spot.bestMonths.map((s) => spanLabel(s)).join(", ");
}

export function spotDistanceKm(spot: Spot, lat: number, lng: number): number {
  return haversineKm([spot.lng, spot.lat], [lng, lat]);
}

/** How far a stop reaches for spots: a long day trip or a short overland hop. */
export const NEAR_KM = 600;

/** Spots within `km` of a point, nearest first. */
export function spotsNear(lat: number, lng: number, km = NEAR_KM, spots: Spot[] = SPOTS): { spot: Spot; km: number }[] {
  return spots
    .map((spot) => ({ spot, km: spotDistanceKm(spot, lat, lng) }))
    .filter((x) => x.km <= km)
    .sort((a, b) => a.km - b.km);
}

/**
 * The airport city nearest a spot, for "near …" hints and for opening a city from the map.
 * Prefers cities with an airport; null when there are no cities loaded.
 */
export function nearestCity(spot: Spot, cities: readonly City[]): { city: City; km: number } | null {
  let best: { city: City; km: number } | null = null;
  let bestAny: { city: City; km: number } | null = null;
  for (const city of cities) {
    const km = spotDistanceKm(spot, city.lat, city.lng);
    if (!bestAny || km < bestAny.km) bestAny = { city, km };
    if (hasOwnAirport(city) && (!best || km < best.km)) best = { city, km };
  }
  return best ?? bestAny;
}

// ── Comfort from the spot's own climate cell (GET /api/spots) ─────────

/** 12 Comfort Index scores (Jan..Dec), or null where the spot's cell has no normals yet. */
export type SpotComfort = Record<string, number[] | null>;

let comfortCache: Promise<SpotComfort> | null = null;

export function loadSpotComfort(): Promise<SpotComfort> {
  comfortCache ??= fetch(apiUrl("/api/spots"))
    .then((r) => (r.ok ? (r.json() as Promise<{ spots: { id: string; comfort: number[] | null }[] }>) : { spots: [] }))
    .then((d) => Object.fromEntries(d.spots.map((s) => [s.id, s.comfort])))
    .catch(() => {
      comfortCache = null;
      return {};
    });
  return comfortCache;
}
