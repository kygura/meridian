// Builds public/geo/countries.json: the country polygons behind the map's land layer,
// the seasons tint and the continent lookup (src/screens/map/countries.ts).
//
//   npx tsx scripts/build-countries.ts [ne_50m_admin_0_countries.geojson] [ne_10m_admin_0_countries.geojson] [coastline] [boundary_lines_land] [10m coastline] [10m boundary_lines_land]
//
// Source: Natural Earth 1:50m admin-0 countries v3.3.0 (public domain), the same schema the
// app used at 1:110m, which dropped small islands: the Canaries, the Balearics, Madeira, the
// Azores, Malta, Mauritius, Réunion, Bahrain, the Maldives and others had cities and no land.
// Islands with a city that 1:50m still lacks are taken from 1:10m (v5.1.2) and added to
// their country's feature. Only the properties the app reads are kept, and coordinates are
// rounded to 0.001° (about 100 m), well below what the map shows at its zoom range.
//
// It also writes three small companion files next to it (Natural Earth v5.1.2, public domain):
//   public/geo/coast.json          ne_50m_coastline: land/sea edge LineStrings, no properties,
//                                  simplified (Douglas-Peucker, 0.08°) and rounded to 0.001°.
//   public/geo/boundaries.json     ne_50m_admin_0_boundary_lines_land: borders between countries,
//                                  properties { kind: "disputed" | "border" } from featurecla.
//   public/geo/country-labels.json one Point per country in countries.json (area >= 2000 km²) at
//                                  the pole of inaccessibility of its largest polygon,
//                                  properties { name, rank } with rank 1 (huge) .. 4 (small).
//
// And the 1:10m detail the map draws from zoom 6, cut into 10° cells it fetches only for the
// part of the world on screen (src/screens/map/detailTiles.ts):
//   public/geo/hi/index.json       the cell keys that have any land, coast or border, and a
//                                  content hash (bundled by the app).
//   public/geo/hi/{x}_{y}.json     { land, coast, borders } for the cell lng 10x..10x+10,
//                                  lat 10y..10y+10: ne_10m_admin_0_countries clipped to the cell
//                                  (with the matching 1:50m country's properties, so the seasons
//                                  tint finds it), ne_10m_coastline and ne_10m boundary lines
//                                  clipped the same way. Simplified to HI_TOL (about 400 m), rounded to 0.001°.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { createHash } from "crypto";
import { dirname, join } from "path";
import { getCities, loadCities } from "../server/lib/cities.ts";

const URL_50M = "https://d2ad6b4ur7yvpq.cloudfront.net/naturalearth-3.3.0/ne_50m_admin_0_countries.geojson";
const URL_10M = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson";
const NE5 = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson";
const URL_COAST = `${NE5}/ne_50m_coastline.geojson`;
const URL_BOUNDARIES = `${NE5}/ne_50m_admin_0_boundary_lines_land.geojson`;
const URL_COAST_10M = `${NE5}/ne_10m_coastline.geojson`;
const URL_BOUNDARIES_10M = `${NE5}/ne_10m_admin_0_boundary_lines_land.geojson`;
/** Detail cells: size in degrees, simplification tolerance and rounding. */
const CELL = 10;
const HI_TOL = 0.004;
const HI_ROUND = 1000;
const GEO_DIR = join(import.meta.dirname, "..", "public", "geo");
const OUT = join(import.meta.dirname, "..", "public", "geo", "countries.json");
/** Properties the app reads: join names (featureKeys) and continent/subregion (countryInfo). */
const KEEP = ["name", "name_long", "admin", "geounit", "sovereignt", "formal_en", "continent", "subregion", "iso_a3"];

type Ring = [number, number][];
type Poly = Ring[];
interface Feature {
  type: "Feature";
  properties: Record<string, unknown>;
  geometry: { type: "Polygon"; coordinates: Poly } | { type: "MultiPolygon"; coordinates: Poly[] };
}
interface Collection {
  type: "FeatureCollection";
  features: Feature[];
}

async function load(arg: string | undefined, url: string): Promise<Collection> {
  if (arg && existsSync(arg)) return JSON.parse(readFileSync(arg, "utf8"));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return (await res.json()) as Collection;
}

const polys = (f: Feature): Poly[] => (f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [f.geometry.coordinates]);

function inRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inPoly = (x: number, y: number, p: Poly) => inRing(x, y, p[0]) && !p.slice(1).some((h) => inRing(x, y, h));

/** The polygon a point is on, trying the point and a small neighbourhood (city points sit on coasts). */
function findPoly(fc: Collection, x: number, y: number, slack = 0.05): { feature: Feature; poly: Poly } | null {
  const offsets = slack ? [[0, 0], [slack, 0], [-slack, 0], [0, slack], [0, -slack]] : [[0, 0]];
  for (const [dx, dy] of offsets) {
    for (const feature of fc.features) for (const poly of polys(feature)) if (inPoly(x + dx, y + dy, poly)) return { feature, poly };
  }
  return null;
}

/** Whether any of a polygon's outline points (sampled) lies on 1:50m land. */
function overlaps(poly: Poly, fc: Collection): boolean {
  const ring = poly[0];
  const step = Math.max(1, Math.floor(ring.length / 64));
  for (let i = 0; i < ring.length; i += step) if (findPoly(fc, ring[i][0], ring[i][1], 0)) return true;
  return false;
}

function roundRing(ring: Ring, q = 1000): Ring {
  const out: Ring = [];
  for (const [x, y] of ring) {
    const p: [number, number] = [Math.round(x * q) / q, Math.round(y * q) / q];
    const last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  return out;
}

type Line = [number, number][];

/** Douglas-Peucker, tolerance in degrees. */
function simplify(pts: Line, tol: number): Line {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let max = 0;
    let idx = -1;
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      let t = len2 ? ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(pts[i][0] - (ax + t * dx), pts[i][1] - (ay + t * dy));
      if (d > max) {
        max = d;
        idx = i;
      }
    }
    if (idx >= 0 && max > tol) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

function lineFeatures(fc: Collection, tol: number, props: (p: Record<string, unknown>) => Record<string, unknown>) {
  const features: unknown[] = [];
  for (const f of fc.features) {
    const g = f.geometry as unknown as { type: string; coordinates: Line | Line[] };
    const lines = g.type === "MultiLineString" ? (g.coordinates as Line[]) : g.type === "LineString" ? [g.coordinates as Line] : [];
    const out = lines.map((l) => simplify(roundRing(l), tol)).filter((l) => l.length >= 2);
    if (!out.length) continue;
    features.push({
      type: "Feature",
      properties: props(f.properties),
      geometry: out.length === 1 ? { type: "LineString", coordinates: out[0] } : { type: "MultiLineString", coordinates: out },
    });
  }
  return { type: "FeatureCollection", features };
}

/**
 * "disputed" for disputed lines, lines of control and frontiers, and for lines the ISO viewpoint
 * doesn't recognise (Kosovo–Serbia is an "International boundary" in FEATURECLA but
 * "Unrecognized" in FCLASS_ISO); "border" otherwise.
 */
function boundaryKind(p: Record<string, unknown>): "disputed" | "border" {
  const cla = String(p.featurecla ?? p.FEATURECLA ?? "");
  const iso = String(p.fclass_iso ?? p.FCLASS_ISO ?? "");
  return /disputed|indefinite|indeterminant|line of control|breakaway/i.test(cla) || /unrecognized/i.test(iso) ? "disputed" : "border";
}

/** Sutherland–Hodgman: a closed ring clipped to an axis-aligned box (may come back empty). */
function clipRing(ring: Ring, [x0, y0, x1, y1]: [number, number, number, number]): Ring {
  type Edge = [(p: [number, number]) => boolean, (a: [number, number], b: [number, number]) => [number, number]];
  const atX = (x: number) => (a: [number, number], b: [number, number]): [number, number] => [x, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])];
  const atY = (y: number) => (a: [number, number], b: [number, number]): [number, number] => [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]), y];
  const edges: Edge[] = [
    [(p) => p[0] >= x0, atX(x0)],
    [(p) => p[0] <= x1, atX(x1)],
    [(p) => p[1] >= y0, atY(y0)],
    [(p) => p[1] <= y1, atY(y1)],
  ];
  let pts = ring.slice(0, ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? -1 : undefined);
  for (const [inside, cross] of edges) {
    if (!pts.length) break;
    const out: Ring = [];
    for (let i = 0; i < pts.length; i++) {
      const cur = pts[i];
      const prev = pts[(i + pts.length - 1) % pts.length];
      if (inside(cur)) {
        if (!inside(prev)) out.push(cross(prev, cur));
        out.push(cur);
      } else if (inside(prev)) out.push(cross(prev, cur));
    }
    pts = out;
  }
  return pts.length >= 3 ? [...pts, pts[0]] : [];
}

/** Liang–Barsky per segment: the runs of a line inside an axis-aligned box. */
function clipLine(line: Line, [x0, y0, x1, y1]: [number, number, number, number]): Line[] {
  const runs: Line[] = [];
  let run: Line = [];
  const push = (p: [number, number]) => {
    const last = run[run.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) run.push(p);
  };
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, ay] = line[i];
    const [bx, by] = line[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    let t0 = 0;
    let t1 = 1;
    let ok = true;
    for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]] as const) {
      if (p === 0) {
        if (q < 0) ok = false;
      } else {
        const r = q / p;
        if (p < 0) t0 = Math.max(t0, r);
        else t1 = Math.min(t1, r);
      }
    }
    if (!ok || t0 > t1) {
      if (run.length >= 2) runs.push(run);
      run = [];
      continue;
    }
    push([ax + t0 * dx, ay + t0 * dy]);
    push([ax + t1 * dx, ay + t1 * dy]);
    if (t1 < 1) {
      if (run.length >= 2) runs.push(run);
      run = [];
    }
  }
  if (run.length >= 2) runs.push(run);
  return runs;
}

const cellKey = (x: number, y: number) => `${x}_${y}`;
function cellsOf(coords: [number, number][]): Set<string> {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of coords) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const out = new Set<string>();
  for (let x = Math.floor(minX / CELL); x <= Math.floor(Math.min(maxX, 179.9999) / CELL); x++)
    for (let y = Math.floor(minY / CELL); y <= Math.floor(Math.min(maxY, 89.9999) / CELL); y++) out.add(cellKey(x, y));
  return out;
}
const cellBox = (key: string): [number, number, number, number] => {
  const [x, y] = key.split("_").map(Number);
  return [x * CELL, y * CELL, (x + 1) * CELL, (y + 1) * CELL];
};
const r4 = (l: Line) => l.map(([x, y]) => [Math.round(x * HI_ROUND) / HI_ROUND, Math.round(y * HI_ROUND) / HI_ROUND] as [number, number]);

interface Cell {
  land: unknown[];
  coast: unknown[];
  borders: unknown[];
}

/** The 1:10m detail cut into CELL° cells (see the header). */
function detailCells(fine: Collection, base: Collection, coast: Collection, bounds: Collection): Map<string, Cell> {
  const cells = new Map<string, Cell>();
  const cell = (k: string) => cells.get(k) ?? (cells.set(k, { land: [], coast: [], borders: [] }), cells.get(k)!);
  // The 1:50m country's properties (the names countries.json carries), else the 1:10m ones lowercased.
  const props50 = new Map(base.features.map((f) => [String(f.properties.adm0_a3), f.properties]));
  for (const f of fine.features) {
    const own = Object.fromEntries(Object.entries(f.properties).map(([k, v]) => [k.toLowerCase(), v]));
    const src = props50.get(String(f.properties.ADM0_A3)) ?? own;
    const properties = Object.fromEntries(KEEP.filter((k) => src[k] != null).map((k) => [k, src[k]]));
    for (const poly of polys(f)) {
      const rings = poly.map((r) => simplify(roundRing(r, HI_ROUND), HI_TOL)).filter((r) => r.length >= 4);
      if (!rings.length) continue;
      for (const k of cellsOf(rings[0])) {
        const box = cellBox(k);
        const clipped = rings.map((r) => r4(clipRing(r, box))).filter((r) => r.length >= 4);
        if (!clipped.length || clipRing(rings[0], box).length < 4) continue;
        cell(k).land.push({ type: "Feature", properties, geometry: { type: "Polygon", coordinates: clipped } });
      }
    }
  }
  const lines = (fc: Collection, into: "coast" | "borders", props: (p: Record<string, unknown>) => Record<string, unknown>) => {
    for (const f of fc.features) {
      const g = f.geometry as unknown as { type: string; coordinates: Line | Line[] };
      const ls = g.type === "MultiLineString" ? (g.coordinates as Line[]) : g.type === "LineString" ? [g.coordinates as Line] : [];
      for (const l of ls) {
        const s = simplify(roundRing(l, HI_ROUND), HI_TOL);
        if (s.length < 2) continue;
        for (const k of cellsOf(s)) {
          const runs = clipLine(s, cellBox(k)).map(r4);
          if (!runs.length) continue;
          cell(k)[into].push({
            type: "Feature",
            properties: props(f.properties),
            geometry: runs.length === 1 ? { type: "LineString", coordinates: runs[0] } : { type: "MultiLineString", coordinates: runs },
          });
        }
      }
    }
  };
  lines(coast, "coast", () => ({}));
  lines(bounds, "borders", (p) => ({ kind: boundaryKind(p) }));
  return cells;
}

/** Approximate polygon area in km² (equirectangular, fine for ranking). */
function ringArea(ring: Ring): number {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const lat = ((ring[i][1] + ring[j][1]) / 2) * (Math.PI / 180);
    a += (ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]) * Math.cos(lat);
  }
  return Math.abs(a / 2) * 111.32 * 110.57;
}
const polyArea = (p: Poly) => ringArea(p[0]) - p.slice(1).reduce((s, h) => s + ringArea(h), 0);

/** Signed distance from a point to a polygon's outline (positive inside). */
function pointDist(x: number, y: number, poly: Poly): number {
  let min = Infinity;
  for (const ring of poly) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[j];
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
      min = Math.min(min, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
    }
  }
  return inPoly(x, y, poly) ? min : -min;
}

/** Pole of inaccessibility (polylabel's quadtree search), in degrees. */
function polylabel(poly: Poly, precision = 0.01): [number, number] {
  const xs = poly[0].map((p) => p[0]);
  const ys = poly[0].map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const size = Math.min(Math.max(...xs) - minX, Math.max(...ys) - minY);
  if (size === 0) return [minX, minY];
  interface Cell { x: number; y: number; h: number; d: number; max: number }
  const mk = (x: number, y: number, h: number): Cell => {
    const d = pointDist(x, y, poly);
    return { x, y, h, d, max: d + h * Math.SQRT2 };
  };
  let h = size / 2;
  const queue: Cell[] = [];
  for (let x = minX; x < Math.max(...xs); x += size) for (let y = minY; y < Math.max(...ys); y += size) queue.push(mk(x + h, y + h, h));
  let best = mk((minX + Math.max(...xs)) / 2, (minY + Math.max(...ys)) / 2, 0);
  for (const c of queue) if (c.d > best.d) best = c;
  while (queue.length) {
    queue.sort((a, b) => b.max - a.max);
    const c = queue.shift()!;
    if (c.d > best.d) best = c;
    if (c.max - best.d <= precision) continue;
    h = c.h / 2;
    queue.push(mk(c.x - h, c.y - h, h), mk(c.x + h, c.y - h, h), mk(c.x - h, c.y + h, h), mk(c.x + h, c.y + h, h));
  }
  return [best.x, best.y];
}

function labelFeatures(features: Feature[]) {
  const out: unknown[] = [];
  for (const f of features) {
    const ps = polys(f);
    if (!ps.length) continue;
    const total = ps.reduce((s, p) => s + polyArea(p), 0);
    if (total < 2000) continue;
    const largest = ps.reduce((a, b) => (polyArea(b) > polyArea(a) ? b : a));
    const [x, y] = polylabel(largest);
    const rank = total >= 1_000_000 ? 1 : total >= 250_000 ? 2 : total >= 50_000 ? 3 : 4;
    out.push({
      type: "Feature",
      properties: { name: f.properties.name, rank },
      geometry: { type: "Point", coordinates: [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000] },
    });
  }
  return { type: "FeatureCollection", features: out };
}

async function main() {
  const [base, fine] = await Promise.all([load(process.argv[2], URL_50M), load(process.argv[3], URL_10M)]);
  await loadCities();
  const cities = getCities();

  const added: string[] = [];
  const missing: string[] = [];
  for (const c of cities) {
    if (findPoly(base, c.lng, c.lat)) continue;
    const hit = findPoly(fine, c.lng, c.lat);
    const a3 = hit?.feature.properties.ADM0_A3;
    const owner = hit && base.features.find((f) => f.properties.adm0_a3 === a3);
    // Only an island 1:50m lacks: a coastal city just off a 1:50m shore would otherwise
    // pull in its whole 1:10m mainland on top of the 1:50m one.
    if (!hit || !owner || overlaps(hit.poly, base)) {
      missing.push(`${c.name}, ${c.country}`);
      continue;
    }
    owner.geometry = { type: "MultiPolygon", coordinates: [...polys(owner), hit.poly] };
    added.push(`${c.name}, ${c.country}`);
  }

  const features: Feature[] = base.features.map((f) => ({
    type: "Feature",
    properties: Object.fromEntries(KEEP.filter((k) => f.properties[k] != null).map((k) => [k, f.properties[k]])),
    geometry: {
      type: "MultiPolygon",
      coordinates: polys(f)
        .map((p) => p.map(roundRing).filter((r) => r.length >= 4))
        .filter((p) => p.length > 0),
    },
  }));

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify({ type: "FeatureCollection", features }));
  console.log(`${features.length} countries -> ${OUT}`);

  const [coastSrc, boundSrc] = await Promise.all([load(process.argv[4], URL_COAST), load(process.argv[5], URL_BOUNDARIES)]);
  const extras: [string, unknown][] = [
    ["coast.json", lineFeatures(coastSrc, 0.08, () => ({}))],
    // Full 1:50m detail, the same as the land fill, fetched by the map only past zoom 4.
    ["coast-hi.json", lineFeatures(coastSrc, 0, () => ({}))],
    [
      "boundaries.json",
      lineFeatures(boundSrc, 0.02, (p) => ({ kind: boundaryKind(p) })),
    ],
    ["country-labels.json", labelFeatures(features)],
  ];
  for (const [name, fc] of extras) {
    const json = JSON.stringify(fc);
    writeFileSync(join(GEO_DIR, name), json);
    console.log(`${(fc as Collection).features.length} features, ${(json.length / 1024).toFixed(0)} KB -> ${name}`);
  }
  const [coast10, bound10] = await Promise.all([load(process.argv[6], URL_COAST_10M), load(process.argv[7], URL_BOUNDARIES_10M)]);
  const cells = detailCells(fine, base, coast10, bound10);
  const HI_DIR = join(GEO_DIR, "hi");
  rmSync(HI_DIR, { recursive: true, force: true });
  mkdirSync(HI_DIR, { recursive: true });
  const hiHash = createHash("sha256");
  let hiBytes = 0;
  let hiMax = 0;
  for (const [k, c] of [...cells].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const json = JSON.stringify({
      land: { type: "FeatureCollection", features: c.land },
      coast: { type: "FeatureCollection", features: c.coast },
      borders: { type: "FeatureCollection", features: c.borders },
    });
    writeFileSync(join(HI_DIR, `${k}.json`), json);
    hiHash.update(k).update(json);
    hiBytes += json.length;
    hiMax = Math.max(hiMax, json.length);
  }
  // The app bundles this index; `v` goes on the cell URLs so a rebuild isn't hidden by the
  // service worker's cache-first copy of an older cell.
  writeFileSync(join(HI_DIR, "index.json"), JSON.stringify({ cell: CELL, v: hiHash.digest("hex").slice(0, 10), cells: [...cells.keys()].sort() }));
  console.log(`${cells.size} detail cells, ${(hiBytes / 1024 / 1024).toFixed(1)} MB (largest ${(hiMax / 1024).toFixed(0)} KB) -> hi/`);
  console.log(`islands added from 1:10m: ${added.length ? added.join("; ") : "none"}`);
  console.log(`cities still off land: ${missing.length ? missing.join("; ") : "none"}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
