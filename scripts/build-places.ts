// Builds data/places.json (ADR 0030): towns, islands and regions people travel to that the world
// cities list leaves out, such as the Algarve, Ubud or Byron Bay.
//
//   npx tsx scripts/build-places.ts
//
// Source: Wikidata (CC0), for every destination English Wikivoyage covers; see
// build-places-fetch.ts, whose answers are cached in data/cache/places. Delete that folder to
// fetch again. An id, once written, stays with its Wikidata item: trips are stored by id.

import { existsSync, readFileSync, statSync, writeFileSync } from "fs";
import { join } from "path";
import type { City } from "../src/types.ts";
import { countryKey } from "../src/lib/countryNames.ts";
import { haversineKm } from "../src/lib/geo.ts";
import { getCities, loadCities, slugify, type PlaceRow } from "../server/lib/cities.ts";
import { fetchClasses, fetchNames, fetchPlaces, type Kind, type RawPlace } from "./build-places-fetch.ts";

const OUT = join(process.cwd(), "data/places.json");

/** A town needs this many Wikivoyage editions, or one edition and TOWN_POPULATION people. */
const TOWN_EDITIONS = 2;
const TOWN_POPULATION = 10_000;
const REGION_EDITIONS = 4;
/** Larger than this, a region is several trips (Tuscany is 23,000 km²). */
const REGION_MAX_KM2 = 60_000;
/** An administrative area larger than this is a region, not a town. */
const TOWN_MAX_KM2 = 1_000;
/** Shown on the map earlier than its size alone would give. */
const PROMINENT_EDITIONS = 6;
/** The same name this close to a listed city is that city. */
const SAME_NAME_KM = 50;
/** Names of an area around a city, whatever Wikidata files it under. */
const AREA_NAME = /^(Greater|Grande|Metro|Metropolitan) |\b(Area|Metro|Metroplex|County|District|Province|Region|Valley|Municipality|Division|Governorate|Prefecture)$/i;
/** A town at a listed city's own point, with a like population, is that city spelled another way (Pilsen, "Pizen"). */
const SAME_SPOT_KM = 2;
/** An administrative area of unknown size with more people than this is not a town (the Midwest). */
const TOWN_MAX_PEOPLE = 1_000_000;

// Country names that differ from every spelling in the city list by more than countryKey() folds.
const COUNTRY_NAMES: Record<string, string> = {
  CD: "Congo (Kinshasa)", CG: "Congo (Brazzaville)", CI: "Côte D’Ivoire", HK: "Hong Kong", MO: "Macau", MM: "Burma",
  TR: "Turkey", MK: "Macedonia", FM: "Micronesia", PS: "Palestine", EH: "Western Sahara (disputed territory)",
};
const intlNames = new Intl.DisplayNames(["en"], { type: "region" });

const fold = (s: string) => s.normalize("NFKD").replace(/[\p{M}\p{Cf}]/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** What a Wikivoyage destination is here, or null when it is not a place to stay (a park, a road, a country). */
export function kindOf(p: Pick<RawPlace, "title" | "areaKm2" | "population">, kinds: ReadonlySet<Kind>): "town" | "region" | null {
  // "Lisbon/Baixa" is a district of a city; phrasebooks and airports have articles too.
  if (p.title.includes("/") || /phrasebook$|\bairport\b|national park/i.test(p.title)) return null;
  if (AREA_NAME.test(p.title)) return p.areaKm2 !== undefined && p.areaKm2 <= REGION_MAX_KM2 ? "region" : null;
  if (kinds.has("settlement")) return "town";
  if (kinds.has("country") || kinds.has("water") || kinds.has("road") || kinds.has("structure") || kinds.has("mountain")) return null;
  const small = p.areaKm2 !== undefined && p.areaKm2 <= REGION_MAX_KM2;
  if (kinds.has("island") || kinds.has("islands")) return p.areaKm2 === undefined || small ? "region" : null;
  if (kinds.has("protected") || kinds.has("site")) return null;
  if (kinds.has("admin")) {
    if (p.areaKm2 === undefined) return (p.population ?? 0) <= TOWN_MAX_PEOPLE ? "town" : null;
    if (p.areaKm2 <= TOWN_MAX_KM2) return "town";
    return small ? "region" : null;
  }
  // A plain region with no known size may be a continent.
  return kinds.has("region") && small ? "region" : null;
}

export function covered(kind: "town" | "region", p: Pick<RawPlace, "editions" | "population">): boolean {
  if (kind === "region") return p.editions >= REGION_EDITIONS;
  return p.editions >= TOWN_EDITIONS || (p.population ?? 0) >= TOWN_POPULATION;
}

/** "Bali (Crete)" is called Bali. */
export const nameOf = (title: string) => title.replace(/\s*\([^)]*\)$/, "");

async function main() {
  loadCities();
  const listed = getCities();
  const raw = await fetchPlaces();
  const classes = await fetchClasses(raw);

  const spelling = new Map<string, string>();
  for (const c of listed) if (!spelling.has(countryKey(c.country))) spelling.set(countryKey(c.country), c.country);
  const countryOf = (iso: string) => {
    const name = COUNTRY_NAMES[iso] ?? (intlNames.of(iso) ?? iso).replace(" & ", " and ").replace(/^St\. /, "Saint ");
    return spelling.get(countryKey(name)) ?? name;
  };

  const byLat = new Map<number, City[]>();
  for (const c of listed) byLat.set(Math.floor(c.lat), [...(byLat.get(Math.floor(c.lat)) ?? []), c]);
  const listedNear = (p: RawPlace) => {
    const lat = Math.floor(p.lat);
    return [lat - 1, lat, lat + 1]
      .flatMap((l) => byLat.get(l) ?? [])
      .filter((c) => haversineKm([p.lng, p.lat], [c.lng, c.lat]) <= SAME_NAME_KM);
  };

  const previous = existsSync(OUT) ? (JSON.parse(readFileSync(OUT, "utf-8")) as { builtAt: string; places: PlaceRow[] }) : undefined;
  const idByQid = new Map(previous?.places.map((p) => [p.qid, p.id]));
  const taken = new Set([...listed.map((c) => c.id), ...idByQid.values()]);

  const newCountries = new Set<string>();
  const found = new Map<string, { iso: string; p: RawPlace; kind: "town" | "region"; near: City[] }>();
  // By country code, so an item two countries share goes to the same one every time.
  for (const [iso, list] of [...raw].sort((a, b) => a[0].localeCompare(b[0])))
    for (const p of list) {
      if (found.has(p.qid) || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
      const kind = kindOf(p, new Set(p.classes.flatMap((c) => classes[c]?.kinds ?? [])));
      if (kind && covered(kind, p)) found.set(p.qid, { iso, p, kind, near: listedNear(p) });
    }
  // Gothenburg is listed as Göteborg and Bengaluru as Bangalore: compare every name the item has.
  const names = await fetchNames([...found.values()].filter((x) => x.near.length).map((x) => x.p.qid));
  const isListed = ({ p, kind, near }: { p: RawPlace; kind: string; near: City[] }) => {
    const own = new Set([nameOf(p.title), ...(names[p.qid] ?? [])].flatMap((n) => [fold(n), fold(n).replace(/ city$/, "")]));
    return near.some(
      (c) =>
        own.has(fold(c.name)) ||
        (kind === "town" && c.population > 0 && (p.population ?? 0) >= c.population / 4 && haversineKm([p.lng, p.lat], [c.lng, c.lat]) <= SAME_SPOT_KM)
    );
  };

  const places: PlaceRow[] = [];
  const all = [...found.values()].filter((x) => !isListed(x));
  // The best-known place gets the plain id. Ties by Wikidata id, so a rebuild gives the same ones.
  all.sort((a, b) => b.p.editions - a.p.editions || Number(a.p.qid.slice(1)) - Number(b.p.qid.slice(1)));
  for (const { iso, p, kind } of all) {
    const name = nameOf(p.title);
    const country = countryOf(iso);
    if (!spelling.has(countryKey(country))) newCountries.add(`${iso} ${country}`);
    const plain = (s: string) => slugify(s.normalize("NFKD").replace(/\p{M}/gu, ""), country);
    const id = idByQid.get(p.qid) ?? [plain(name), plain(p.title), `${plain(name)}-${p.qid.toLowerCase()}`].find((x) => !taken.has(x))!;
    taken.add(id);
    places.push({
      id, qid: p.qid, name, country, kind,
      lat: Math.round(p.lat * 1e4) / 1e4,
      lng: Math.round(p.lng * 1e4) / 1e4,
      // A region's residents are not a city's population: it would outrank every town in it.
      population: kind === "town" ? Math.round(p.population ?? 0) : 0,
      ...(p.editions >= PROMINENT_EDITIONS ? { prominent: true as const } : {}),
    });
  }
  places.sort((a, b) => a.id.localeCompare(b.id));

  // Nothing new: leave the file and its date alone.
  if (previous && JSON.stringify(previous.places) === JSON.stringify(places)) return console.log("[places] no change");
  const fetchedAt = statSync(join(process.cwd(), "data/cache/places/_classes.json")).mtime.toISOString().slice(0, 10);
  const head = {
    builtAt: fetchedAt,
    source: "Wikidata (CC0), items with an English Wikivoyage article; scripts/build-places.ts",
    method: { TOWN_EDITIONS, TOWN_POPULATION, REGION_EDITIONS, REGION_MAX_KM2, TOWN_MAX_KM2, PROMINENT_EDITIONS },
  };
  // One place a line, so a rebuild shows as a readable diff.
  writeFileSync(OUT, `${JSON.stringify(head, null, 1).slice(0, -2)},\n "places": [\n${places.map((p) => JSON.stringify(p)).join(",\n")}\n]}\n`);
  const n = (k: string) => places.filter((p) => p.kind === k).length;
  console.log(`[places] ${places.length}: ${n("town")} towns, ${n("region")} regions and islands. Countries not in the city list: ${[...newCountries].join(", ") || "none"}`);
}

if (process.argv[1]?.endsWith("build-places.ts")) await main();
