import type maplibregl from "maplibre-gl";
import { countryKey } from "../../lib/countryNames";
import { featureKeys, type CountryCollection } from "./countries";
import type { RegionSeason } from "../../lib/seasonalityApi";
import type { City } from "../../types";
import { cityRank, OVERLAY_SOURCES, type overlayLayers } from "./overlays";
import type { MapColors } from "./useMapColors";
import { WATER_LABELS } from "./waterLabels";
import { HI_SOURCES, HI_ZOOM } from "./detailTiles";
import type { CityNames } from "../../shell/mapPrefs";
import { isFilterActive, matchesFilter, modeStep, monthTraits, type ClimateFilter, type ClimateMode, type ClimateMonth } from "../../lib/climate";

type OverlayLayers = ReturnType<typeof overlayLayers>;

// The globe basemap: ocean, land, graticule, equator, borders and city labels, all
// coloured from tokens (the original parchment atlas). Trip overlays from overlays.ts
// are part of the same style so they wrap the sphere.

// City labels use the app's own type: glyph ranges built from Instrument Serif (with
// Noto Serif filling the letters it lacks) by scripts/build-map-glyphs.mjs, served from
// public/fonts. MapLibre needs an absolute URL; the fonts ship with the frontend.
const GLYPHS = `${typeof window === "undefined" ? "" : window.location.origin}/fonts/{fontstack}/{range}.pbf`;
const SERIF = ["meridian-serif"];
const MONO = ["meridian-mono"];
/** Ocean and sea names: Instrument Serif Italic, the atlas convention for water. */
const ITALIC = ["meridian-serif-italic"];
const ORIGIN = typeof window === "undefined" ? "" : window.location.origin;
// Line and point sets built by scripts (coast, land boundaries, country names). A failed
// load leaves that source empty: the layers draw nothing and the rest of the map works.
const GEO = { coast: `${ORIGIN}/geo/coast.json`, coastDetail: `${ORIGIN}/geo/coast-hi.json`, boundaries: `${ORIGIN}/geo/boundaries.json`, countryLabels: `${ORIGIN}/geo/country-labels.json` };
const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
/** From this zoom the coast and water-lining switch to the full-detail outline. */
const DETAIL_ZOOM = 4;

/** Label tiers: rank -> minimum zoom. Rank 3 cities never get a label. */
const LABEL_TIERS: [number, number][] = [
  [0, 3],
  [1, 4.5],
  [2, 6],
];

/** "30°N", "15°W", "0°", "180°": the graticule's degree ticks. */
export function degreeLabel(deg: number, axis: "lat" | "lng"): string {
  const a = Math.abs(deg);
  if (a === 0 || (axis === "lng" && a === 180)) return `${a}°`;
  return `${a}°${axis === "lat" ? (deg > 0 ? "N" : "S") : deg > 0 ? "E" : "W"}`;
}

/** Meridians and parallels every 15 degrees, densified so they curve with the globe; each carries its degree label. */
export function graticule(step = 15): { lines: GeoJSON.FeatureCollection; equator: GeoJSON.FeatureCollection } {
  const features: GeoJSON.Feature[] = [];
  const seg = (coords: [number, number][], label = ""): GeoJSON.Feature => ({
    type: "Feature",
    geometry: { type: "LineString", coordinates: coords },
    properties: label ? { label } : {},
  });
  for (let lng = -180; lng < 180; lng += step) {
    const c: [number, number][] = [];
    for (let lat = -80; lat <= 80; lat += 2) c.push([lng, lat]);
    features.push(seg(c, degreeLabel(lng, "lng")));
  }
  for (let lat = -75; lat <= 75; lat += step) {
    if (lat === 0) continue;
    const c: [number, number][] = [];
    for (let lng = -180; lng <= 180; lng += 2) c.push([lng, lat]);
    features.push(seg(c, degreeLabel(lat, "lat")));
  }
  const eq: [number, number][] = [];
  for (let lng = -180; lng <= 180; lng += 2) eq.push([lng, 0]);
  return { lines: { type: "FeatureCollection", features }, equator: { type: "FeatureCollection", features: [seg(eq)] } };
}

/**
 * `detailCoast`: the caller runs loadDetailCoast() and loadDetailTiles(), so the coast and
 * water-lining hand over to the full 1:50m outline at DETAIL_ZOOM, and land, coast and borders to
 * the 1:10m cells at HI_ZOOM. Without it the simplified 1:50m outline is drawn at every zoom.
 */
export function buildStyle(
  colors: MapColors,
  overlays: OverlayLayers,
  names: CityNames = "english",
  { detailCoast = false }: { detailCoast?: boolean } = {}
): maplibregl.StyleSpecification {
  const labelLayers: maplibregl.LayerSpecification[] = LABEL_TIERS.map(([rank, minzoom]) => ({
    id: `city-labels-${rank}`,
    type: "symbol",
    source: "city-labels",
    minzoom,
    filter: ["==", ["get", "rank"], rank],
    layout: {
      "text-field": labelText(names),
      "text-font": SERIF,
      // Instrument Serif runs small for its size: set it larger than the old sans.
      "text-size": rank === 0 ? 15 : rank === 1 ? 13.5 : 12.5,
      "text-letter-spacing": 0.02,
      "text-variable-anchor": ["left", "right", "top", "bottom"],
      "text-radial-offset": 0.7,
      "text-justify": "auto",
      "text-allow-overlap": false,
      "text-ignore-placement": false,
      "text-padding": 4,
      "text-max-width": 8,
      "symbol-sort-key": ["-", 0, ["get", "pop"]],
    },
    paint: {
      "text-color": colors.label,
      "text-halo-color": colors.halo,
      "text-halo-width": 1,
      "text-halo-blur": 0.2,
    },
  }));
  // Names sit under city labels: sort after them (cities use -population, <= 0) and may drop out.
  const waterLabel: maplibregl.LayerSpecification = {
    id: "ocean-labels",
    type: "symbol",
    source: "water-labels",
    maxzoom: 6,
    // Oceans always; open seas from zoom 1.5; small seas from 3, when there is water around them.
    filter: ["<=", ["get", "rank"], ["step", ["zoom"], 1, 1.5, 2, 3, 3]],
    layout: {
      "text-field": ["get", "name"],
      "text-font": ITALIC,
      "text-size": ["case", ["==", ["get", "rank"], 1], 16, 13],
      "text-letter-spacing": 0.2,
      // Wide enough that "Mediterranean Sea" keeps to one line.
      "text-max-width": 20,
      "text-optional": true,
      "text-padding": 6,
      "symbol-sort-key": ["+", 1000, ["get", "rank"]],
    },
    paint: { "text-color": colors.labelWater },
  };
  // Degree ticks along the graticule: small mono, the faintest labels on the map.
  const gratLabel: maplibregl.LayerSpecification = {
    id: "graticule-labels",
    type: "symbol",
    source: "graticule",
    minzoom: 2,
    filter: ["has", "label"],
    layout: {
      "symbol-placement": "line",
      "symbol-spacing": 420,
      "text-field": ["get", "label"],
      "text-font": MONO,
      "text-size": 9,
      "text-letter-spacing": 0.06,
      "text-optional": true,
      "text-padding": 2,
    },
    paint: { "text-color": colors.labelCountry, "text-opacity": 0.7, "text-halo-color": colors.halo, "text-halo-width": 1 },
  };
  const countryLabel: maplibregl.LayerSpecification = {
    id: "country-labels",
    type: "symbol",
    source: "country-points",
    minzoom: 1.5,
    maxzoom: 6,
    // Biggest countries first, smaller ranks as you zoom in.
    filter: ["<=", ["get", "rank"], ["step", ["zoom"], 1, 2.5, 2, 3.5, 3, 4.5, 4]],
    layout: {
      "text-field": ["get", "name"],
      "text-font": MONO,
      "text-transform": "uppercase",
      "text-letter-spacing": 0.15,
      "text-size": ["match", ["get", "rank"], 1, 12, 2, 11, 10],
      "text-max-width": 8,
      "text-optional": true,
      "text-padding": 4,
      "symbol-sort-key": ["+", 1000, ["get", "rank"]],
    },
    paint: {
      "text-color": colors.labelCountry,
      "text-halo-color": colors.halo,
      "text-halo-width": 1,
      "text-halo-blur": 0.2,
    },
  };
  // Each coast layer comes in three: the simplified outline below DETAIL_ZOOM, the full 1:50m one
  // from it, and the 1:10m cells from HI_ZOOM (only when the caller loads them; see
  // loadDetailCoast and loadDetailTiles, which hides the 1:50m tier past HI_ZOOM while the cells cover the view).
  const split = (id: string, max: number | undefined, make: (id: string, source: string) => maplibregl.LayerSpecification) => {
    if (!detailCoast) return [{ ...make(id, "land-outline"), ...(max ? { maxzoom: max } : {}) } as maplibregl.LayerSpecification];
    return [
      { ...make(id, "land-outline"), maxzoom: DETAIL_ZOOM } as maplibregl.LayerSpecification,
      { ...make(`${id}-hi`, "land-outline-hi"), minzoom: DETAIL_ZOOM, ...(max ? { maxzoom: max } : {}) } as maplibregl.LayerSpecification,
      { ...make(`${id}-10m`, HI_SOURCES.coast), minzoom: HI_ZOOM, ...(max ? { maxzoom: max } : {}) } as maplibregl.LayerSpecification,
    ];
  };
  const waterline = (id: string, width: number, blur: number) =>
    split(id, 7, (lid, source) => ({
      id: lid,
      type: "line",
      source,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": colors.waterline, "line-width": width, "line-blur": blur },
    }));
  const coast = split("coast", undefined, (lid, source) => ({
    id: lid,
    type: "line",
    source,
    layout: { "line-join": "round" },
    paint: { "line-color": colors.coast, "line-width": 0.9 },
  }));
  const borders = (id: string, source: string, minzoom?: number): maplibregl.LayerSpecification[] => [
    {
      id,
      type: "line",
      source,
      ...(minzoom ? { minzoom } : {}),
      filter: ["!=", ["get", "kind"], "disputed"],
      layout: { "line-cap": "butt", "line-join": "round" },
      paint: {
        "line-color": colors.border,
        "line-width": ["interpolate", ["linear"], ["zoom"], 1, 0.5, 3, 0.8, 6, 1.2],
        "line-dasharray": [3, 1.5, 0.6, 1.5],
      },
    },
    {
      // Disputed lines and lines of control: dotted and fainter, so they read as contested.
      id: id.replace("borders", "borders-disputed"),
      type: "line",
      source,
      ...(minzoom ? { minzoom } : {}),
      filter: ["==", ["get", "kind"], "disputed"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": colors.border,
        "line-opacity": 0.8,
        "line-width": ["interpolate", ["linear"], ["zoom"], 1, 0.6, 3, 0.9, 6, 1.3],
        "line-dasharray": [0, 2.2],
      },
    },
  ];
  const grat = graticule();
  const sources: maplibregl.StyleSpecification["sources"] = {
    countries: { type: "geojson", data: EMPTY },
    graticule: { type: "geojson", data: grat.lines },
    equator: { type: "geojson", data: grat.equator },
    "city-labels": { type: "geojson", data: EMPTY },
    "land-outline": { type: "geojson", data: GEO.coast },
    ...(detailCoast
      ? Object.fromEntries(
          ["land-outline-hi", HI_SOURCES.land, HI_SOURCES.coast, HI_SOURCES.borders].map((id) => [id, { type: "geojson", data: EMPTY } as maplibregl.SourceSpecification])
        )
      : {}),
    "boundary-lines": { type: "geojson", data: GEO.boundaries },
    "country-points": { type: "geojson", data: GEO.countryLabels },
    "water-labels": { type: "geojson", data: WATER_LABELS },
  };
  for (const id of OVERLAY_SOURCES) sources[id] = { type: "geojson", data: EMPTY };

  return {
    version: 8,
    glyphs: GLYPHS,
    projection: { type: "globe" },
    sources,
    layers: [
      { id: "water", type: "background", paint: { "background-color": colors.water } },
      ...waterline("waterline-outer", 6, 2),
      ...waterline("waterline-inner", 2.5, 0),
      {
        id: "land",
        type: "fill",
        source: "countries",
        paint: {
          "fill-color": ["to-color", ["coalesce", ["get", "tint"], colors.land]],
          "fill-opacity": 1,
        },
      },
      ...(detailCoast
        ? [
            {
              // Cut into cells: no antialiasing, or the cell seams show as hairlines. The coast line covers the edge.
              id: "land-hi",
              type: "fill",
              source: HI_SOURCES.land,
              minzoom: HI_ZOOM,
              paint: { "fill-color": ["to-color", ["coalesce", ["get", "tint"], colors.land]], "fill-antialias": false },
            } as maplibregl.LayerSpecification,
          ]
        : []),
      { id: "graticule", type: "line", source: "graticule", paint: { "line-color": colors.grat, "line-width": 0.6 } },
      {
        id: "equator",
        type: "line",
        source: "equator",
        paint: { "line-color": colors.equator, "line-width": 0.9, "line-dasharray": [4, 3] },
      },
      ...borders("borders", "boundary-lines"),
      ...(detailCoast ? borders("borders-hi", HI_SOURCES.borders, HI_ZOOM) : []),
      ...coast,
      ...overlays.below,
      gratLabel,
      waterLabel,
      countryLabel,
      ...labelLayers,
      ...overlays.above,
    ],
  };
}

/** Re-colour an existing map after a theme change. */
export function repaintBasemap(map: maplibregl.Map, colors: MapColors): void {
  if (!map.getLayer("water")) return;
  map.setPaintProperty("water", "background-color", colors.water);
  const set = (id: string, prop: string, v: unknown) => {
    if (map.getLayer(id)) map.setPaintProperty(id, prop, v as never);
  };
  for (const id of ["land", "land-hi"]) set(id, "fill-color", ["to-color", ["coalesce", ["get", "tint"], colors.land]]);
  map.setPaintProperty("graticule", "line-color", colors.grat);
  map.setPaintProperty("equator", "line-color", colors.equator);
  for (const id of ["borders", "borders-disputed", "borders-hi", "borders-disputed-hi"]) set(id, "line-color", colors.border);
  set("graticule-labels", "text-color", colors.labelCountry);
  set("graticule-labels", "text-halo-color", colors.halo);
  for (const sfx of ["", "-hi", "-10m"]) {
    set(`waterline-outer${sfx}`, "line-color", colors.waterline);
    set(`waterline-inner${sfx}`, "line-color", colors.waterline);
    set(`coast${sfx}`, "line-color", colors.coast);
  }
  set("ocean-labels", "text-color", colors.labelWater);
  set("country-labels", "text-color", colors.labelCountry);
  set("country-labels", "text-halo-color", colors.halo);
  for (const [rank] of LABEL_TIERS) {
    const id = `city-labels-${rank}`;
    if (!map.getLayer(id)) continue;
    map.setPaintProperty(id, "text-color", colors.label);
    map.setPaintProperty(id, "text-halo-color", colors.halo);
  }
}

/** City label points (ranks 0-2 only). */
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * One point per labelled city. `native` is the city's own name when it has one; `nativeExtra`
 * is that name only when it says more than accents on the English one ("Москва" for Moscow,
 * not "Bogotá" for Bogota), so "both" doesn't repeat a name.
 */
export function labelFeatures(cities: City[]): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (const c of cities) {
    const rank = cityRank(c);
    if (rank > 2 || !Number.isFinite(c.lat) || !Number.isFinite(c.lng)) continue;
    const props: Record<string, unknown> = { name: c.name, rank, pop: c.population };
    if (c.nativeName) {
      props.native = c.nativeName;
      if (fold(c.nativeName) !== fold(c.name)) props.nativeExtra = c.nativeName;
    }
    features.push({ type: "Feature", geometry: { type: "Point", coordinates: [c.lng, c.lat] }, properties: props });
  }
  return { type: "FeatureCollection", features };
}

/** The label text for each naming choice. "both" sets the native name smaller on a second line. */
export function labelText(names: CityNames): maplibregl.ExpressionSpecification {
  if (names === "native") return ["coalesce", ["get", "native"], ["get", "name"]];
  if (names === "both")
    return [
      "case",
      ["has", "nativeExtra"],
      ["format", ["get", "nativeExtra"], { "font-scale": 1 }, "\n", {}, ["get", "name"], { "font-scale": 0.8 }],
      ["coalesce", ["get", "native"], ["get", "name"]],
    ];
  return ["get", "name"];
}

export const CITY_LABEL_LAYERS = ["city-labels-0", "city-labels-1", "city-labels-2"] as const;

export interface TintOptions {
  mode: ClimateMode;
  /** 1-12 */
  month: number;
  /** Countries that miss it keep the plain land colour. */
  filter: ClimateFilter;
  /** 7-step ramp per mode (MapColors.ramps). */
  ramps: Record<ClimateMode, string[]>;
  /** countryKey()s left untinted regardless (e.g. conflict advisories when avoiding them). */
  excluded?: Set<string>;
}

/** A region's 12 months as climate months, or null when it lacks temperature and rain. */
function regionMonths(r: RegionSeason): ClimateMonth[] | null {
  if (!r.months.every((m) => typeof m.tempC === "number" && typeof m.precipMm === "number")) return null;
  return r.months.map((m) => ({ score: m.score, tempC: m.tempC!, precipMm: m.precipMm!, ...(typeof m.pm25 === "number" ? { pm25: m.pm25 } : {}) }));
}

/**
 * Countries with a `tint` colour for the month (seasons layer), or the plain polygons
 * when `regions` is null. The tint follows the mode (comfort, temperature, rain,
 * greenery); with a filter active only countries whose average month meets it are
 * tinted. Countries without data keep the land colour.
 */
export function tintCountries(fc: CountryCollection, regions: RegionSeason[] | null, opts: TintOptions): GeoJSON.FeatureCollection {
  if (!regions) return fc;
  const { mode, month, filter, ramps, excluded } = opts;
  const ramp = ramps[mode];
  const filtering = isFilterActive(filter);
  const tint = new Map<string, string>();
  for (const r of regions) {
    const key = countryKey(r.region);
    if (excluded?.has(key)) continue;
    const months = regionMonths(r);
    if (!months) {
      // Older server: scores only, so comfort is all we can show.
      const s = r.months[month - 1]?.score;
      if (mode === "comfort" && !filtering && typeof s === "number") tint.set(key, ramp[tintStep(s)]);
      continue;
    }
    const t = monthTraits(months, month);
    if (!t || (filtering && !matchesFilter(t, filter))) continue;
    // No PM2.5 for the country this month: leave it untinted rather than painting it as clean air.
    if (mode === "air" && t.pm25 === undefined) continue;
    tint.set(key, ramp[modeStep(mode, t)]);
  }
  return {
    type: "FeatureCollection",
    features: fc.features.map((f) => {
      const keys = featureKeys(f.properties ?? {});
      const c = keys.map((k) => tint.get(k)).find((v) => v !== undefined);
      if (c === undefined) return f;
      return { ...f, properties: { ...f.properties, tint: c } };
    }),
  };
}

/** Comfort score 0-100 -> ramp step 1-6 (step 0 is too close to plain land). */
export function tintStep(score: number): number {
  return 1 + Math.max(0, Math.min(5, Math.round((score / 100) * 5)));
}

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
export const MONTH_SHORT = MONTH_NAMES.map((m) => m.slice(0, 3));

/**
 * Fetch the full-detail coast the first time the map nears DETAIL_ZOOM, so the globe view never
 * pays for it. If it can't be fetched, the simplified outline fills in. For a style built with
 * `detailCoast: true`; returns a function that stops listening.
 */
export function loadDetailCoast(map: maplibregl.Map, fetchFn: typeof fetch = fetch): () => void {
  let started = false;
  const apply = (data: GeoJSON.FeatureCollection | string) => {
    const src = map.getSource("land-outline-hi") as maplibregl.GeoJSONSource | undefined;
    src?.setData(data);
  };
  const check = () => {
    if (started || map.getZoom() < DETAIL_ZOOM - 0.5) return;
    started = true;
    map.off("zoom", check);
    fetchFn(GEO.coastDetail)
      .then((r) => (r.ok ? (r.json() as Promise<GeoJSON.FeatureCollection>) : Promise.reject(new Error(String(r.status)))))
      .then(apply, () => apply(GEO.coast));
  };
  map.on("zoom", check);
  if (map.loaded()) check();
  else map.once("load", check);
  return () => map.off("zoom", check);
}
