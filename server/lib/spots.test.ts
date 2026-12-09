import { describe, expect, it } from "vitest";
import { getSpots, spotComfort } from "./spots.js";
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
