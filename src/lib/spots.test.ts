import { describe, expect, it } from "vitest";
import type { City, Spot } from "../types";
import { cleanNodeItinerary, planOnlyNode } from "./itinerary";
import { bestMonthsLabel, LANDSCAPE_LABEL, nearestCity, spotById, spotInSeason, SPOTS, spotsNear, spotsOf } from "./spots";

const spot = (over: Partial<Spot> = {}): Spot => ({
  id: "x",
  name: "X",
  country: "XX",
  lat: 0,
  lng: 0,
  landscape: "lakes",
  bestMonths: [{ start: 11, end: 3 }],
  why: "Because",
  ...over,
});

describe("spots dataset", () => {
  it("has 40 natural spots with unique ids, real coordinates and a label for every landscape", () => {
    expect(SPOTS).toHaveLength(40);
    expect(new Set(SPOTS.map((s) => s.id)).size).toBe(40);
    for (const s of SPOTS) {
      expect(s.id).toMatch(/^[a-z0-9-]+$/);
      expect(Math.abs(s.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(s.lng)).toBeLessThanOrEqual(180);
      expect(s.country).toMatch(/^[A-Z]{2}$/);
      expect(LANDSCAPE_LABEL[s.landscape]).toBeTruthy();
      expect(s.bestMonths.length).toBeGreaterThan(0);
      for (const m of s.bestMonths) for (const v of [m.start, m.end]) expect(v >= 1 && v <= 12).toBe(true);
      expect(s.why.length).toBeGreaterThan(10);
    }
  });

  it("looks spots up by id and skips ids it no longer has", () => {
    expect(spotById("moraine-lake")?.name).toBe("Moraine Lake");
    expect(spotsOf(["uluru", "gone", "bora-bora"]).map((s) => s.id)).toEqual(["uluru", "bora-bora"]);
  });
});

describe("seasons", () => {
  it("reads a best span that wraps the new year", () => {
    const s = spot();
    expect(spotInSeason(s, 1)).toBe(true);
    expect(spotInSeason(s, 12)).toBe(true);
    expect(spotInSeason(s, 6)).toBe(false);
    expect(bestMonthsLabel(spot({ bestMonths: [{ start: 3, end: 5 }, { start: 9, end: 10 }] }))).toBe("Mar–May, Sep–Oct");
  });
});

describe("distance", () => {
  it("finds spots within reach, nearest first", () => {
    // Calgary: Moraine Lake is about 150 km away; nothing else in the dataset is within 600 km.
    const near = spotsNear(51.05, -114.07);
    expect(near.map((n) => n.spot.id)).toEqual(["moraine-lake"]);
    expect(near[0].km).toBeGreaterThan(100);
    expect(near[0].km).toBeLessThan(200);
  });

  it("prefers the nearest airport city over a closer one without an airport", () => {
    const cities = [
      { id: "village", name: "Village", lat: 0.1, lng: 0, country: "XX", population: 1 },
      { id: "hub", name: "Hub", lat: 1, lng: 0, country: "XX", population: 1, iata: "HUB" },
    ] as City[];
    expect(nearestCity(spot(), cities)?.city.id).toBe("hub");
    expect(nearestCity(spot(), [cities[0]])?.city.id).toBe("village");
    expect(nearestCity(spot(), [])).toBeNull();
  });
});

describe("trip stops keep their spots", () => {
  it("cleans spot ids on import and keeps them when a trip is duplicated", () => {
    expect(cleanNodeItinerary({ spotIds: ["uluru", "uluru", "Bad Id", 3] }).spotIds).toEqual(["uluru"]);
    expect(cleanNodeItinerary({ spotIds: [] }).spotIds).toBeUndefined();
    const node = { cityId: "c", name: "C", lat: 0, lng: 0, arrive: "2027-01-01", spotIds: ["uluru"] };
    expect(planOnlyNode(node)).toEqual({ cityId: "c", name: "C", lat: 0, lng: 0, spotIds: ["uluru"] });
  });
});
