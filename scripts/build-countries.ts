// Builds public/geo/countries.json: the country polygons behind the map's land layer,
// the seasons tint and the continent lookup (src/screens/map/countries.ts).
//
//   npx tsx scripts/build-countries.ts [ne_50m_admin_0_countries.geojson] [ne_10m_admin_0_countries.geojson] [coastline] [boundary_lines_land]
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

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { getCities, loadCities } from "../server/lib/cities.ts";

const URL_50M = "https://d2ad6b4ur7yvpq.cloudfront.net/naturalearth-3.3.0/ne_50m_admin_0_countries.geojson";
const URL_10M = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson";
const NE5 = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson";
const URL_COAST = `${NE5}/ne_50m_coastline.geojson`;
const URL_BOUNDARIES = `${NE5}/ne_50m_admin_0_boundary_lines_land.geojson`;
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

function roundRing(ring: Ring): Ring {
  const out: Ring = [];
  for (const [x, y] of ring) {
    const p: [number, number] = [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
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
      lineFeatures(boundSrc, 0.02, (p) => ({ kind: /disputed|indefinite|line of control|breakaway/i.test(String(p.featurecla ?? p.FEATURECLA ?? "")) ? "disputed" : "border" })),
    ],
    ["country-labels.json", labelFeatures(features)],
  ];
  for (const [name, fc] of extras) {
    const json = JSON.stringify(fc);
    writeFileSync(join(GEO_DIR, name), json);
    console.log(`${(fc as Collection).features.length} features, ${(json.length / 1024).toFixed(0)} KB -> ${name}`);
  }
  console.log(`islands added from 1:10m: ${added.length ? added.join("; ") : "none"}`);
  console.log(`cities still off land: ${missing.length ? missing.join("; ") : "none"}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
