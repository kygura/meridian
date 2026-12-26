import { describe, expect, it, vi } from "vitest";
import { cellsFor, chaikin, HI_SOURCES, HI_ZOOM, LO_LAYERS, loadDetailTiles, sharedVertices, smoothFeature } from "./detailTiles";

const fc = (n: number) => ({
  type: "FeatureCollection",
  features: Array.from({ length: n }, () => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [[1, 41], [2, 42], [3, 41]] } })),
});

function fakeMap(zoom: number, bounds: [number, number, number, number]) {
  const handlers: Record<string, ((e?: unknown) => void)[]> = {};
  const sources: Record<string, { setData: ReturnType<typeof vi.fn> }> = {};
  const paint: Record<string, unknown> = {};
  const map = {
    zoom,
    bounds,
    getZoom: () => map.zoom,
    getBounds: () => ({ getWest: () => map.bounds[0], getSouth: () => map.bounds[1], getEast: () => map.bounds[2], getNorth: () => map.bounds[3] }),
    loaded: () => true,
    on: (e: string, f: () => void) => (handlers[e] ??= []).push(f),
    once: (e: string, f: () => void) => (handlers[e] ??= []).push(f),
    off: (e: string, f: () => void) => (handlers[e] = (handlers[e] ?? []).filter((g) => g !== f)),
    getSource: (id: string) => (sources[id] ??= { setData: vi.fn() }),
    getLayer: (id: string) => ({ id, minzoom: 0 }),
    setPaintProperty: (id: string, prop: string, v: unknown) => (paint[`${id}.${prop}`] = v),
    fire: (e: string, data?: unknown) => (handlers[e] ?? []).forEach((f) => f(data)),
    moveTo: (z: number, b: [number, number, number, number]) => {
      map.zoom = z;
      map.bounds = b;
      map.fire("move");
      map.fire("moveend");
    },
  };
  return { map, sources, paint };
}

describe("cellsFor", () => {
  it("covers the box with a one-cell margin", () => {
    expect(cellsFor([1, 41, 9, 49])).toEqual(["-1_3", "-1_4", "-1_5", "0_3", "0_4", "0_5", "1_3", "1_4", "1_5"]);
  });
  it("wraps across the antimeridian", () => {
    const cells = cellsFor([175, 0, 185, 5]);
    expect(cells).toContain("17_0");
    expect(cells).toContain("-18_0");
    expect(cells).not.toContain("18_0");
  });
  it("clamps at the poles and caps at the whole world", () => {
    const cells = cellsFor([-400, 85, 400, 90]);
    expect(cells.every((k) => Number(k.split("_")[1]) <= 8)).toBe(true);
    expect(new Set(cells.map((k) => k.split("_")[0])).size).toBe(36);
  });
});

describe("smoothing", () => {
  it("cuts corners of an open line, keeping its ends", () => {
    const out = chaikin([[0, 0], [4, 4], [8, 0]], false, () => false, 1);
    expect(out).toEqual([[0, 0], [1, 1], [3, 3], [5, 3], [7, 1], [8, 0]]);
  });
  it("keeps a closed ring closed and leaves fixed vertices sharp", () => {
    const sq: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
    const out = chaikin(sq, true, (p) => p[0] === 10, 1);
    expect(out[0]).toEqual(out[out.length - 1]);
    expect(out).toContainEqual([10, 0]);
    expect(out).toContainEqual([10, 10]);
    expect(out).not.toContainEqual([0, 10]);
  });
  it("keeps a ring's cell-edge seam straight, so neighbouring cells still meet", () => {
    const f = { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[[5, 2], [10, 1], [10, 9], [6, 8], [5, 2]]] } } as GeoJSON.Feature;
    const ring = (smoothFeature(f, 10).geometry as GeoJSON.Polygon).coordinates[0];
    const seam = ring.filter((p) => p[0] === 10);
    expect(seam).toContainEqual([10, 1]);
    expect(seam).toContainEqual([10, 9]);
    expect(ring.filter((p) => p[0] > 10)).toEqual([]);
  });
});

describe("shared borders", () => {
  const poly = (ring: number[][]) => ({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } }) as GeoJSON.Feature;
  // Two countries side by side, sharing the edge x = 2 from (2,0) to (2,4).
  const a = poly([[0, 0], [2, 0], [2, 4], [0, 4], [0, 0]]);
  const b = poly([[2, 0], [5, 1], [2, 4], [2, 0]]);
  it("finds the vertices two countries share", () => {
    expect([...sharedVertices([a, b])].sort()).toEqual(["2,0", "2,4"]);
  });
  it("keeps them sharp, so both fills still meet along the border", () => {
    const keep = sharedVertices([a, b]);
    for (const f of [a, b]) {
      const ring = (smoothFeature(f, 10, keep).geometry as GeoJSON.Polygon).coordinates[0];
      expect(ring).toContainEqual([2, 0]);
      expect(ring).toContainEqual([2, 4]);
    }
  });
});

describe("loadDetailTiles", () => {
  const index = { cell: 10, v: "abc", cells: ["0_4", "1_4"] };

  it("fetches nothing on the globe, then only the indexed cells in view, once each", async () => {
    const { map, sources } = fakeMap(2, [-180, -80, 180, 80]);
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ land: fc(2), coast: fc(1), borders: fc(1) })));
    const onLand = vi.fn();
    loadDetailTiles(map as never, onLand, fetchFn as never, index);
    expect(fetchFn).not.toHaveBeenCalled();
    map.moveTo(HI_ZOOM, [2, 42, 8, 48]);
    map.moveTo(HI_ZOOM + 1, [3, 43, 7, 47]);
    expect(fetchFn.mock.calls.map((c) => String((c as unknown[])[0]))).toEqual([
      expect.stringMatching(/\/geo\/hi\/0_4\.json\?v=abc$/),
      expect.stringMatching(/\/geo\/hi\/1_4\.json\?v=abc$/),
    ]);
    await vi.waitFor(() => expect(onLand).toHaveBeenLastCalledWith(expect.objectContaining({ features: expect.arrayContaining([]) })));
    await vi.waitFor(() => expect(onLand.mock.lastCall?.[0].features).toHaveLength(4));
    expect(sources[HI_SOURCES.coast].setData).toHaveBeenLastCalledWith(expect.objectContaining({ features: expect.any(Array) }));
  });

  it("hides the 1:50m layers only once the whole view is drawn, and brings them back off it", async () => {
    const { map, paint } = fakeMap(HI_ZOOM, [2, 42, 18, 48]);
    const waiting: Record<string, () => void> = {};
    const fetchFn = vi.fn((url: string) => new Promise<Response>((res) => (waiting[url.match(/hi\/(.+)\.json/)![1]] = () => res(new Response(JSON.stringify({ land: fc(1), coast: fc(1), borders: fc(1) }))))));
    const onLand = vi.fn();
    const landDrawn = () => map.fire("sourcedata", { sourceId: HI_SOURCES.land, sourceDataType: "content" });
    const shown = (on: boolean) => {
      for (const [id, prop, usual] of LO_LAYERS) expect(paint[`${id}.${prop}`] ?? usual).toEqual(on ? usual : ["step", ["zoom"], usual, HI_ZOOM, 0]);
    };
    loadDetailTiles(map as never, onLand, fetchFn as never, { ...index, cells: ["0_4", "1_4", "4_4"] });

    waiting["0_4"]();
    await vi.waitFor(() => expect(onLand).toHaveBeenCalledTimes(1));
    landDrawn();
    map.fire("idle");
    shown(true); // 1_4 is still missing

    waiting["1_4"]();
    await vi.waitFor(() => expect(onLand).toHaveBeenCalledTimes(2));
    map.fire("idle");
    shown(true); // arrived, but the land source has not taken it yet
    landDrawn();
    map.fire("idle");
    shown(false);

    map.moveTo(HI_ZOOM, [42, 42, 48, 48]);
    shown(true); // panned onto a cell that has not arrived
    map.moveTo(HI_ZOOM, [2, 42, 18, 48]);
    map.fire("idle");
    shown(false);
    map.moveTo(HI_ZOOM - 1, [2, 42, 18, 48]);
    shown(true); // zoomed out: shown until the cells are drawn again
  });

  it("keeps the 1:50m layers at every zoom while no cell arrives, and retries a failed cell", async () => {
    const { map, paint } = fakeMap(HI_ZOOM, [2, 42, 8, 48]);
    const fetchFn = vi.fn(async () => new Response("", { status: 503 }));
    loadDetailTiles(map as never, vi.fn(), fetchFn as never, { ...index, cells: ["0_4"] });
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 0));
    map.fire("idle");
    expect(paint).toEqual({});
    map.moveTo(HI_ZOOM, [2, 42, 8, 48]);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("stops listening when asked", () => {
    const { map } = fakeMap(2, [0, 0, 1, 1]);
    const fetchFn = vi.fn();
    const stop = loadDetailTiles(map as never, vi.fn(), fetchFn as never, index);
    stop();
    map.moveTo(HI_ZOOM, [2, 42, 8, 48]);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
