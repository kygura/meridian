import { describe, expect, it } from "vitest";
import { getSpots, spotComfort, spotPlaces } from "./spots.js";
import { planBackfill } from "./climateBackfill.js";
import { spotRefSchema, spotSchema } from "./spotSchemas.js";
import { tripInputSchema } from "./trips.js";

describe("spots on the server", () => {
  it("loads and validates the committed dataset", () => {
    const spots = getSpots();
    expect(spots).toHaveLength(40);
    for (const s of spots) expect(spotSchema.safeParse(s).success).toBe(true);
  });

  it("gives comfort as 12 scores or null, never a guess", () => {
    for (const s of getSpots()) {
      const c = spotComfort(s);
      if (c !== null) {
        expect(c).toHaveLength(12);
        for (const v of c) expect(v >= 0 && v <= 100).toBe(true);
      }
    }
    // The middle of the Pacific has no climate cell on file.
    expect(spotComfort({ lat: -40, lng: -130 })).toBeNull();
  });

  it("scores coast and reef spots without the humid-heat penalty (ADR 0028)", () => {
    const rajaAmpat = getSpots().find((s) => s.id === "raja-ampat")!;
    const asWater = spotComfort(rajaAmpat);
    const asLand = spotComfort({ lat: rajaAmpat.lat, lng: rajaAmpat.lng });
    if (asWater === null || asLand === null) return; // cell not on file in this DATA_DIR
    for (let i = 0; i < 12; i++) expect(asWater[i]!).toBeGreaterThan(asLand[i]!);
    const moraine = getSpots().find((s) => s.id === "moraine-lake")!;
    expect(spotComfort(moraine)).toEqual(spotComfort({ lat: moraine.lat, lng: moraine.lng }));
  });

  it("puts every spot cell in the backfill plan, first when asked", () => {
    const places = spotPlaces();
    expect(places).toHaveLength(40);
    const plan = planBackfill(places, {}, { firstIds: new Set(places.map((p) => p.id)) });
    expect(plan.length).toBeGreaterThan(0);
    for (const item of plan) expect(item.rep.id.startsWith("spot:")).toBe(true);
  });

  it("keeps the Atlas spot shape on the wire", () => {
    expect(spotRefSchema.parse({ name: " Benagil ", lat: 37.08, lng: -8.42 })).toEqual({ name: "Benagil", lat: 37.08, lng: -8.42 });
  });

  it("accepts spotIds on trip stops and rejects malformed ones", () => {
    const trip = (spotIds: unknown) => ({
      name: "T",
      color: "#000",
      status: "draft",
      nodes: [{ cityId: "calgary-canada", name: "Calgary", lat: 51.05, lng: -114.07, spotIds }],
    });
    expect(tripInputSchema.parse(trip(["moraine-lake"])).nodes[0].spotIds).toEqual(["moraine-lake"]);
    expect(tripInputSchema.safeParse(trip(["<script>"])).success).toBe(false);
  });
});
