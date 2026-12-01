import { describe, expect, it, vi } from "vitest";
import { buildStyle, degreeLabel, graticule, loadDetailCoast } from "./basemap";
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

  it("labels meridians and parallels in small mono, under every other label", () => {
    const grat = style.layers.find((l) => l.id === "graticule-labels") as { layout: Record<string, unknown>; source: string };
    expect(grat.source).toBe("graticule");
    expect(grat.layout["symbol-placement"]).toBe("line");
    expect(grat.layout["text-font"]).toEqual(["meridian-mono"]);
    expect(ids.indexOf("graticule-labels")).toBeLessThan(ids.indexOf("ocean-labels"));
    const labels = (graticule().lines.features as { properties: { label?: string } }[]).map((f) => f.properties.label);
    expect(labels).toContain("30°N");
    expect(labels).toContain("15°W");
    expect(labels).toContain("180°");
    expect(labels).toContain("0°");
  });

  it("writes degree labels the atlas way", () => {
    expect(degreeLabel(-45, "lat")).toBe("45°S");
    expect(degreeLabel(60, "lng")).toBe("60°E");
    expect(degreeLabel(-180, "lng")).toBe("180°");
    expect(degreeLabel(0, "lat")).toBe("0°");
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

describe("detail coast", () => {
  const zoomOf = (style: ReturnType<typeof buildStyle>, id: string) => {
    const l = style.layers.find((x) => x.id === id) as { minzoom?: number; maxzoom?: number; source?: string } | undefined;
    return l && { min: l.minzoom, max: l.maxzoom, source: l.source };
  };

  it("is off by default: one simplified coast at every zoom", () => {
    const style = buildStyle(colors, overlayLayers(colors, null, 3, null));
    expect(zoomOf(style, "coast")).toEqual({ min: undefined, max: undefined, source: "land-outline" });
    expect(zoomOf(style, "coast-hi")).toBeUndefined();
    expect(style.sources["land-outline-hi"]).toBeUndefined();
  });

  it("hands coast and water-lining to the detail outline at zoom 4", () => {
    const style = buildStyle(colors, overlayLayers(colors, null, 3, null), "english", { detailCoast: true });
    expect(zoomOf(style, "coast")).toEqual({ min: undefined, max: 4, source: "land-outline" });
    expect(zoomOf(style, "coast-hi")).toEqual({ min: 4, max: undefined, source: "land-outline-hi" });
    expect(zoomOf(style, "waterline-outer")).toMatchObject({ max: 4 });
    expect(zoomOf(style, "waterline-outer-hi")).toEqual({ min: 4, max: 7, source: "land-outline-hi" });
    const ids = style.layers.map((l) => l.id);
    expect(ids.indexOf("waterline-inner-hi")).toBeLessThan(ids.indexOf("land"));
    expect(ids.indexOf("borders-disputed")).toBeLessThan(ids.indexOf("coast-hi"));
  });

  it("adds the 1:10m tier from zoom 6: land, coast, water-lining and borders", () => {
    const style = buildStyle(colors, overlayLayers(colors, null, 3, null), "english", { detailCoast: true });
    expect(zoomOf(style, "land-hi")).toEqual({ min: 6, max: undefined, source: "countries-hi" });
    expect(zoomOf(style, "coast-10m")).toEqual({ min: 6, max: undefined, source: "hi-coast" });
    expect(zoomOf(style, "waterline-outer-10m")).toEqual({ min: 6, max: 7, source: "hi-coast" });
    expect(zoomOf(style, "borders-hi")).toEqual({ min: 6, max: undefined, source: "hi-borders" });
    expect(zoomOf(style, "borders-disputed-hi")).toEqual({ min: 6, max: undefined, source: "hi-borders" });
    const ids = style.layers.map((l) => l.id);
    expect(ids.indexOf("land")).toBeLessThan(ids.indexOf("land-hi"));
    expect(ids.indexOf("land-hi")).toBeLessThan(ids.indexOf("borders-hi"));
    expect(ids.indexOf("waterline-inner-10m")).toBeLessThan(ids.indexOf("land"));
    expect(ids.indexOf("borders-disputed-hi")).toBeLessThan(ids.indexOf("coast-10m"));
    for (const s of ["countries-hi", "hi-coast", "hi-borders"]) expect(style.sources[s]).toBeDefined();
  });

  it("leaves the 1:10m tier out without detailCoast", () => {
    const ids = buildStyle(colors, overlayLayers(colors, null, 3, null)).layers.map((l) => l.id);
    expect(ids.filter((id) => /-10m$|-hi$/.test(id))).toEqual([]);
  });

  function fakeMap(zoom: number) {
    const handlers: Record<string, (() => void)[]> = {};
    const setData = vi.fn();
    const map = {
      zoom,
      getZoom: () => map.zoom,
      loaded: () => true,
      on: (e: string, f: () => void) => (handlers[e] ??= []).push(f),
      once: (e: string, f: () => void) => (handlers[e] ??= []).push(f),
      off: (e: string, f: () => void) => (handlers[e] = (handlers[e] ?? []).filter((g) => g !== f)),
      getSource: () => ({ setData }),
      zoomTo: (z: number) => {
        map.zoom = z;
        for (const f of handlers.zoom ?? []) f();
      },
    };
    return { map, setData };
  }

  it("fetches once, only when the map nears zoom 4", async () => {
    const { map, setData } = fakeMap(1.5);
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ type: "FeatureCollection", features: [] })));
    loadDetailCoast(map as never, fetchFn as never);
    map.zoomTo(3);
    expect(fetchFn).not.toHaveBeenCalled();
    map.zoomTo(3.6);
    map.zoomTo(5);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(String((fetchFn.mock.calls[0] as unknown[])[0])).toMatch(/\/geo\/coast-hi\.json$/);
    await vi.waitFor(() => expect(setData).toHaveBeenCalledWith({ type: "FeatureCollection", features: [] }));
  });

  it("falls back to the simplified coast if the detail file can't be fetched", async () => {
    const { map, setData } = fakeMap(6);
    loadDetailCoast(map as never, (async () => new Response("", { status: 404 })) as never);
    await vi.waitFor(() => expect(setData).toHaveBeenCalledWith(expect.stringMatching(/\/geo\/coast\.json$/)));
  });
});
