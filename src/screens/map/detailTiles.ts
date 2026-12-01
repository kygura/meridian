import type maplibregl from "maplibre-gl";
import INDEX from "../../../public/geo/hi/index.json";

// The 1:10m detail the map draws from HI_ZOOM: country fills, coast and borders cut into 10°
// cells by scripts/build-countries.ts (public/geo/hi). Only the cells on screen are fetched,
// so the globe view and most sessions never pay for them, and they stay out of the
// service-worker precache. The small index is bundled; its hash versions the cell URLs.

/** From this zoom the land, coast and borders come from the 1:10m cells. */
export const HI_ZOOM = 6;
const ORIGIN = typeof window === "undefined" ? "" : window.location.origin;
const BASE = `${ORIGIN}/geo/hi`;

/** Sources the style declares for the cells (buildStyle with detailCoast). */
export const HI_SOURCES = { land: "countries-hi", coast: "hi-coast", borders: "hi-borders" } as const;
/** 1:50m layers that hand over to the cells at HI_ZOOM once the first cell has arrived. */
export const LO_LAYERS = ["land", "borders", "borders-disputed", "coast-hi", "waterline-outer-hi", "waterline-inner-hi"];

type FC = GeoJSON.FeatureCollection;
interface Cell {
  land: FC;
  coast: FC;
  borders: FC;
}

type Pt = [number, number];

/**
 * Chaikin corner-cutting, `rounds` times: the 1:10m outline has a vertex every kilometre or so,
 * which reads as facets from zoom 9. Line ends stay put, and so does any vertex on a cell edge
 * (`fixed`), so a ring clipped to its cell keeps its straight seam and meets its neighbour.
 */
export function chaikin(pts: Pt[], closed: boolean, fixed: (p: Pt) => boolean, rounds = 2): Pt[] {
  let cur = closed && pts.length > 1 ? pts.slice(0, -1) : pts;
  if (cur.length < 3) return pts;
  for (let r = 0; r < rounds; r++) {
    const n = cur.length;
    const out: Pt[] = [];
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const a = cur[i];
      const b = cur[(i + 1) % n];
      const keepA = (!closed && i === 0) || fixed(a);
      if (keepA) out.push(a);
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    if (!closed) out.push(cur[n - 1]);
    cur = out;
  }
  return closed ? [...cur, cur[0]] : cur;
}

/** "x,y" of every vertex that more than one ring uses: the land borders between countries. */
export function sharedVertices(features: GeoJSON.Feature[]): Set<string> {
  const seen = new Map<string, number>();
  features.forEach((f, i) => {
    const g = f.geometry;
    const rings = g?.type === "Polygon" ? g.coordinates : g?.type === "MultiPolygon" ? g.coordinates.flat() : [];
    for (const ring of rings)
      for (const p of ring) {
        const k = `${p[0]},${p[1]}`;
        const was = seen.get(k);
        seen.set(k, was === undefined || was === i ? i : -1);
      }
  });
  return new Set([...seen].filter(([, v]) => v === -1).map(([k]) => k));
}

/**
 * The feature with every line and ring smoothed (see chaikin). Points on multiples of `cell` stay
 * fixed, and so do those in `keep`: vertices two countries share, so neighbouring fills and the
 * border between them keep one outline and only the coast is rounded.
 */
export function smoothFeature(f: GeoJSON.Feature, cell: number, keep: Set<string> = new Set()): GeoJSON.Feature {
  const onEdge = (p: Pt) => p[0] % cell === 0 || p[1] % cell === 0 || keep.has(`${p[0]},${p[1]}`);
  const g = f.geometry;
  const line = (l: GeoJSON.Position[]) => chaikin(l as Pt[], false, onEdge);
  const ring = (l: GeoJSON.Position[]) => chaikin(l as Pt[], true, onEdge);
  switch (g?.type) {
    case "LineString":
      return { ...f, geometry: { ...g, coordinates: line(g.coordinates) } };
    case "MultiLineString":
      return { ...f, geometry: { ...g, coordinates: g.coordinates.map(line) } };
    case "Polygon":
      return { ...f, geometry: { ...g, coordinates: g.coordinates.map(ring) } };
    case "MultiPolygon":
      return { ...f, geometry: { ...g, coordinates: g.coordinates.map((p) => p.map(ring)) } };
    default:
      return f;
  }
}

/**
 * Cell keys ("x_y", x and y in cell units) covering a lng/lat box, one cell of margin around it so
 * a short pan finds its neighbours loaded. West may exceed east across the antimeridian.
 */
export function cellsFor([w, s, e, n]: [number, number, number, number], cell = 10): string[] {
  const cols = 360 / cell;
  let x0 = Math.floor(w / cell) - 1;
  let x1 = Math.floor(e / cell) + 1;
  if (x1 < x0) x1 += cols;
  if (x1 - x0 >= cols) [x0, x1] = [-cols / 2, cols / 2 - 1];
  const y0 = Math.max(-90 / cell, Math.floor(s / cell) - 1);
  const y1 = Math.min(90 / cell - 1, Math.floor(n / cell) + 1);
  const out: string[] = [];
  for (let x = x0; x <= x1; x++) {
    const wx = ((((x + cols / 2) % cols) + cols) % cols) - cols / 2;
    for (let y = y0; y <= y1; y++) out.push(`${wx}_${y}`);
  }
  return [...new Set(out)];
}

/**
 * Keep the 1:10m sources filled for the view while the map is at HI_ZOOM - 0.5 or closer.
 * Land goes to `onLand` (the caller tints it like the 1:50m countries and sets HI_SOURCES.land);
 * coast and borders are set here. The 1:50m layers stop at HI_ZOOM after the first cell lands;
 * until then (or if no cell can be fetched) they keep drawing at every zoom. Returns a function
 * that stops.
 */
export function loadDetailTiles(
  map: maplibregl.Map,
  onLand: (fc: FC) => void,
  fetchFn: typeof fetch = fetch,
  index: { cell: number; v: string; cells: string[] } = INDEX
): () => void {
  let stopped = false;
  const cells = new Set(index.cells);
  const requested = new Set<string>();
  const land: GeoJSON.Feature[] = [];
  const coast: GeoJSON.Feature[] = [];
  const borders: GeoJSON.Feature[] = [];
  let handedOver = false;

  const getJson = <T>(url: string): Promise<T> => fetchFn(url).then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(`${url}: ${r.status}`))));

  const add = (c: Cell) => {
    if (stopped) return;
    const keep = sharedVertices(c.land.features);
    const sm = (f: GeoJSON.Feature) => smoothFeature(f, index.cell, keep);
    land.push(...c.land.features.map(sm));
    coast.push(...c.coast.features.map(sm));
    borders.push(...c.borders.features.map(sm));
    (map.getSource(HI_SOURCES.coast) as maplibregl.GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: coast });
    (map.getSource(HI_SOURCES.borders) as maplibregl.GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: borders });
    onLand({ type: "FeatureCollection", features: land });
    if (!handedOver) {
      handedOver = true;
      for (const id of LO_LAYERS) if (map.getLayer(id)) map.setLayerZoomRange(id, map.getLayer(id)!.minzoom ?? 0, HI_ZOOM);
    }
  };

  const check = () => {
    if (stopped || map.getZoom() < HI_ZOOM - 0.5) return;
    const b = map.getBounds();
    for (const key of cellsFor([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], index.cell)) {
      if (!cells.has(key) || requested.has(key)) continue;
      requested.add(key);
      // A failed cell is left to retry on the next move.
      getJson<Cell>(`${BASE}/${key}.json?v=${index.v}`).then(add, () => requested.delete(key));
    }
  };

  map.on("moveend", check);
  if (map.loaded()) check();
  else map.once("load", check);
  return () => {
    stopped = true;
    map.off("moveend", check);
  };
}
