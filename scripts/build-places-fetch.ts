// Step 1 of scripts/build-places.ts (ADR 0030): what Wikidata knows about every destination English
// Wikivoyage covers, one query per country, cached in data/cache/places so a stopped run resumes.
// Only facts are taken (names, coordinates, population, area, class, links): Wikidata is CC0.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";

const CACHE = join(process.cwd(), "data/cache/places");
const ENDPOINT = "https://query.wikidata.org/sparql";
// A generic client name: no project or owner details go to the data providers.
const UA = process.env.DATA_UA ?? "city-data-builder/1.0 (open-data build script)";
/** Wikidata allows five queries at once per client. */
const PARALLEL = 3;

/** One destination as fetched. */
export interface RawPlace {
  qid: string;
  /** English Wikivoyage article. */
  title: string;
  /** Wikivoyage language editions that cover it. */
  editions: number;
  lat: number;
  lng: number;
  label?: string;
  population?: number;
  areaKm2?: number;
  classes: string[];
}

type Row = Record<string, { value: string } | undefined>;

export async function sparql(query: string): Promise<Row[]> {
  for (let attempt = 0; ; attempt++) {
    let wait = 5 * (attempt + 1);
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "User-Agent": UA, Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ query }),
        signal: AbortSignal.timeout(75_000),
      });
      if (res.ok) return ((await res.json()) as { results: { bindings: Row[] } }).results.bindings;
      wait = Math.min(90, Number(res.headers.get("retry-after")) || wait);
      if (attempt >= 5) throw new Error(`Wikidata answered ${res.status}`);
    } catch (e) {
      if (attempt >= 5) throw e;
    }
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
}

const idOf = (uri: string) => uri.slice(uri.lastIndexOf("/") + 1);

/** Runs `work` over `items`, a few at a time. */
export async function pooled<T>(items: T[], work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  await Promise.all(Array.from({ length: PARALLEL }, async () => { for (let x = queue.shift(); x !== undefined; x = queue.shift()) await work(x); }));
}

// Two queries per country: joined into one they run past Wikidata's 60 second limit.
const covered = (qid: string) => `?item wdt:P17 wd:${qid}. ?en schema:about ?item; schema:isPartOf <https://en.wikivoyage.org/>; schema:name ?t.`;
const editionsQuery = (qid: string) => `SELECT ?item (COUNT(DISTINCT ?ed) AS ?n) WHERE {
  hint:Query hint:optimizer "None". ${covered(qid)}
  ?b schema:about ?item; schema:isPartOf ?ed. FILTER(CONTAINS(STR(?ed), "wikivoyage"))
} GROUP BY ?item`;
const factsQuery = (qid: string) => `SELECT ?item (SAMPLE(?t) AS ?title) (SAMPLE(?la) AS ?lat) (SAMPLE(?lo) AS ?lng) (SAMPLE(?l) AS ?label) (MAX(?p) AS ?pop) (MAX(?m2) AS ?area) (GROUP_CONCAT(DISTINCT ?c; separator=" ") AS ?classes) WHERE {
  ${covered(qid)}
  ?item p:P625 ?cs. ?cs a wikibase:BestRank; psv:P625 ?v. ?v wikibase:geoLatitude ?la; wikibase:geoLongitude ?lo.
  OPTIONAL { ?item rdfs:label ?l. FILTER(LANG(?l) = "en") }
  OPTIONAL { ?item wdt:P1082 ?p }
  OPTIONAL { ?item p:P2046/psn:P2046/wikibase:quantityAmount ?m2 }
  OPTIONAL { ?item wdt:P31 ?c }
} GROUP BY ?item`;

export async function fetchPlaces(): Promise<Map<string, RawPlace[]>> {
  mkdirSync(CACHE, { recursive: true });
  const listFile = join(CACHE, "_countries.json");
  if (!existsSync(listFile)) {
    const rows = await sparql(`SELECT ?iso (SAMPLE(?c) AS ?country) WHERE { ?c wdt:P297 ?iso. FILTER NOT EXISTS { ?c wdt:P576 ?end } } GROUP BY ?iso`);
    writeFileSync(listFile, JSON.stringify(rows.map((r) => [r.iso!.value, idOf(r.country!.value)])));
  }
  const countries = JSON.parse(readFileSync(listFile, "utf-8")) as [string, string][];
  const out = new Map<string, RawPlace[]>();
  await pooled(countries, async ([iso, qid]) => {
    const file = join(CACHE, `${iso}.json`);
    if (!existsSync(file)) {
      const editions = new Map((await sparql(editionsQuery(qid))).map((r) => [r.item!.value, Number(r.n!.value)]));
      const rows = await sparql(factsQuery(qid));
      const places: RawPlace[] = rows.map((r) => ({
        qid: idOf(r.item!.value),
        title: r.title!.value,
        editions: editions.get(r.item!.value) ?? 1,
        lat: Number(r.lat!.value),
        lng: Number(r.lng!.value),
        ...(r.label ? { label: r.label.value } : {}),
        ...(r.pop ? { population: Number(r.pop.value) } : {}),
        ...(r.area ? { areaKm2: Number(r.area.value) / 1e6 } : {}),
        classes: (r.classes?.value ?? "").split(" ").filter(Boolean).map(idOf),
      }));
      writeFileSync(file, JSON.stringify(places));
      console.log(`${iso} ${places.length}`);
    }
    out.set(iso, JSON.parse(readFileSync(file, "utf-8")) as RawPlace[]);
  });
  return out;
}

/** Broad kinds a Wikidata class can fall under. */
export const KINDS = {
  settlement: "Q486972",
  island: "Q23442",
  islands: "Q33837",
  admin: "Q56061",
  region: "Q82794",
  country: "Q6256",
  protected: "Q473972",
  mountain: "Q8502",
  water: "Q15324",
  site: "Q839954",
  neighbourhood: "Q123705",
  road: "Q34442",
  structure: "Q811979",
} as const;
export type Kind = keyof typeof KINDS;

/** Class id → its English name and the broad kinds it is a subclass of. */
export async function fetchClasses(places: Map<string, RawPlace[]>): Promise<Record<string, { label: string; kinds: Kind[] }>> {
  const file = join(CACHE, "_classes.json");
  const known: Record<string, { label: string; kinds: Kind[] }> = existsSync(file) ? JSON.parse(readFileSync(file, "utf-8")) : {};
  const missing = [...new Set([...places.values()].flat().flatMap((p) => p.classes))].filter((c) => !known[c]);
  const nameOf = new Map(Object.entries(KINDS).map(([k, q]) => [q as string, k as Kind]));
  const batches = Array.from({ length: Math.ceil(missing.length / 100) }, (_, i) => missing.slice(i * 100, (i + 1) * 100));
  await pooled(batches, async (batch) => {
    const rows = await sparql(`SELECT ?c (SAMPLE(?lb) AS ?l) (GROUP_CONCAT(DISTINCT ?root; separator=" ") AS ?r) WHERE {
      VALUES ?c { ${batch.map((c) => `wd:${c}`).join(" ")} }
      OPTIONAL { ?c rdfs:label ?lb. FILTER(LANG(?lb) = "en") }
      OPTIONAL { ?c wdt:P279* ?root. VALUES ?root { ${Object.values(KINDS).map((q) => `wd:${q}`).join(" ")} } }
    } GROUP BY ?c`);
    for (const r of rows) known[idOf(r.c!.value)] = { label: r.l?.value ?? "", kinds: (r.r?.value ?? "").split(" ").filter(Boolean).map((u) => nameOf.get(idOf(u))!) };
    writeFileSync(file, JSON.stringify(known));
  });
  return known;
}

/** Every name Wikidata has for these items: labels in all languages and the English aliases. */
export async function fetchNames(qids: string[]): Promise<Record<string, string[]>> {
  const file = join(CACHE, "_names.json");
  const known: Record<string, string[]> = existsSync(file) ? JSON.parse(readFileSync(file, "utf-8")) : {};
  const missing = qids.filter((q) => !known[q]);
  const batches = Array.from({ length: Math.ceil(missing.length / 200) }, (_, i) => missing.slice(i * 200, (i + 1) * 200));
  await pooled(batches, async (batch) => {
    const rows = await sparql(`SELECT ?i (GROUP_CONCAT(DISTINCT STR(?n); separator="|") AS ?names) WHERE {
      VALUES ?i { ${batch.map((q) => `wd:${q}`).join(" ")} }
      { ?i rdfs:label ?n } UNION { ?i skos:altLabel ?n. FILTER(LANG(?n) = "en") }
    } GROUP BY ?i`);
    for (const q of batch) known[q] = [];
    for (const r of rows) known[idOf(r.i!.value)] = (r.names?.value ?? "").split("|");
    writeFileSync(file, JSON.stringify(known));
  });
  return known;
}

if (process.argv[1]?.endsWith("build-places-fetch.ts")) {
  const m = await fetchPlaces();
  console.log(`${Object.keys(await fetchClasses(m)).length} classes`);
  console.log(`${m.size} countries, ${[...m.values()].reduce((s, l) => s + l.length, 0)} destinations`);
}
