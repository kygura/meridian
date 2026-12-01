import { describe, expect, it } from "vitest";
import { buildStyle } from "./basemap";
import { overlayLayers, overlayPaint, tripColorExpr } from "./overlays";
import { TRIP_COLORS } from "../../lib/tripColors";
import type { MapColors } from "./useMapColors";

const trip = TRIP_COLORS.map((_, i) => `#0000${(i + 10).toString(16)}`);
const colors = new Proxy({ trip, theme: "light" } as unknown as MapColors, {
  get: (t, k) => (k in t ? (t as never)[k] : k === "diverging" ? ["#000"] : "#123456"),
});

describe("basemap style", () => {
  const style = buildStyle(colors, overlayLayers(colors, null, 3, null));
  const ids = style.layers.map((l) => l.id);

  it("orders waterline, borders, coast, labels under city labels and routes", () => {
    const at = (id: string) => ids.indexOf(id);
    expect(at("waterline-outer")).toBeLessThan(at("waterline-inner"));
    expect(at("waterline-inner")).toBeLessThan(at("land"));
    expect(at("borders")).toBeLessThan(at("coast"));
    expect(at("ocean-labels")).toBeLessThan(at("country-labels"));
    expect(at("country-labels")).toBeLessThan(at("city-labels-0"));
    expect(at("city-labels-2")).toBeLessThan(at("ov-routes-solid"));
  });

  it("draws disputed boundaries in their own dotted layer, and only there", () => {
    const layer = (id: string) => style.layers.find((l) => l.id === id) as { filter: unknown; paint: Record<string, unknown> };
    expect(layer("borders").filter).toEqual(["!=", ["get", "kind"], "disputed"]);
    expect(layer("borders-disputed").filter).toEqual(["==", ["get", "kind"], "disputed"]);
    expect(layer("borders-disputed").paint["line-dasharray"]).not.toEqual(layer("borders").paint["line-dasharray"]);
    expect(ids.indexOf("borders-disputed")).toBeLessThan(ids.indexOf("coast"));
  });

  it("sets water names in the italic stack", () => {
    const water = style.layers.find((l) => l.id === "ocean-labels") as { layout: Record<string, unknown> };
    expect(water.layout["text-font"]).toEqual(["meridian-serif-italic"]);
  });

  it("declares the geo sources", () => {
    for (const s of ["land-outline", "boundary-lines", "country-points", "water-labels"]) expect(style.sources[s]).toBeDefined();
  });
});

describe("trip colours", () => {
  it("maps stored hexes to theme colours, passing others through", () => {
    const e = tripColorExpr(colors) as unknown[];
    expect(e[0]).toBe("match");
    expect(e[e.length - 1]).toEqual(["get", "color"]);
    expect(overlayPaint(colors, null)["ov-routes-solid"]["line-color"]).toEqual(e);
  });
});
