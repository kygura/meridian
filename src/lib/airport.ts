import type { City } from "../types";

/**
 * True for a city with an airport of its own, as opposed to one that borrows the nearest airport's
 * code from farther away (ADR 0030). Code that turns an airport or a country into a city, or draws
 * airport cities apart, asks this rather than `iata`, which nearly every place now has.
 */
export function hasOwnAirport(c: Pick<City, "iata" | "hub" | "airportKm">): boolean {
  return !!c.iata && (!!c.hub || c.airportKm === undefined);
}

/** "nearest airport FAO, 29 km away", or undefined when the airport is the city's own or it has none. */
export function borrowedAirport(c: Pick<City, "iata" | "hub" | "airportKm">): string | undefined {
  return c.iata && !hasOwnAirport(c) ? `nearest airport ${c.iata}, ${c.airportKm} km away` : undefined;
}
