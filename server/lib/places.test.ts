import { readFileSync } from "fs";
import { join } from "path";
import { beforeAll, describe, expect, it } from "vitest";
import app from "../app";
import type { City } from "../../src/types";
import { loadCityList } from "../../src/lib/cityList";
import { hasOwnAirport } from "../../src/lib/airport";
import { countryKey } from "../../src/lib/countryNames";
import { searchCities as searchClient } from "../../src/ui/citySearch";
import { covered, kindOf, nameOf } from "../../scripts/build-places";
import type { Kind } from "../../scripts/build-places-fetch";
import { allPlaces, cityForIata, getCities, getCityById, loadCities, searchCities, type PlaceRow } from "./cities";
import { nearestCityId } from "./ingest/geo";
import { placeFacts } from "./placeData";

beforeAll(() => loadCities());

describe("places beyond the city list (ADR 0030)", () => {
  const rows = () => (JSON.parse(readFileSync(join(process.cwd(), "data/places.json"), "utf-8")) as { places: PlaceRow[] }).places;

  it("finds the Algarve and its towns, each with the airport it uses", () => {
    expect(searchCities("algarve")[0]).toMatchObject({ id: "algarve-portugal", kind: "region", iata: "FAO" });
    const tavira = getCityById("tavira-portugal")!;
    expect(tavira).toMatchObject({ iata: "FAO", kind: "town", timezone: "Europe/Lisbon" });
    expect(tavira.airportKm).toBeGreaterThan(20);
    expect(tavira.hub).toBeUndefined();
    expect(hasOwnAirport(tavira)).toBe(false);
  });

  it("does not reuse an id, or add a country under a second spelling", () => {
    const listed = new Set(getCities().map((c) => c.id));
    const spellings = new Map(getCities().map((c) => [countryKey(c.country), c.country]));
    const ids = rows().map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => listed.has(id))).toEqual([]);
    expect([...new Set(rows().filter((p) => !spellings.has(countryKey(p.country))).map((p) => p.country))].sort()).toEqual(["Liechtenstein", "Monaco", "Palestine"]);
  });

  it("leaves the city list, airport codes and positions as they were", () => {
    expect(getCities().every((c) => !c.kind)).toBe(true);
    expect(cityForIata("FAO")?.id).toBe("faro-portugal");
    // Tavira's own coordinates still belong to the listed city around them.
    expect(nearestCityId(37.1309, -7.6506)).toBe("faro-portugal");
  });

  it("gives a listed city without an airport the nearest one, and leaves out what is out of reach", () => {
    const far = getCities().filter((c) => c.iata && !hasOwnAirport(c));
    expect(far.length).toBeGreaterThan(500);
    expect(far.every((c) => c.airportKm! <= 500)).toBe(true);
  });

  it("reads a place's country figures, and no city-level ones", () => {
    const f = placeFacts(getCityById("tavira-portugal")!);
    expect(f.cost.monthlyEur?.granularity).toBe("country");
    expect(f.internet.fixed).toBeNull();
  });

  it("gives the app the whole list, in pages a Vercel function may return", async () => {
    let got: City[] = [];
    let largest = 0;
    await loadCityList(
      async (path) => {
        const res = await app.request(path);
        largest = Math.max(largest, (await res.clone().text()).length);
        return res;
      },
      (cities) => (got = cities)
    );
    expect(got.map((c) => c.id)).toEqual(allPlaces().map((c) => c.id));
    expect(got.some((c) => c.id === "faro-portugal")).toBe(true);
    expect(largest).toBeLessThan(4_000_000);
  });
});

describe("app search", () => {
  it("puts the exact name first and matches a code only to the airport's own city", () => {
    expect(searchClient(allPlaces(), "bali")[0].id).toBe("bali-indonesia");
    expect(searchClient(allPlaces(), "FAO").some((c) => c.id === "tavira-portugal")).toBe(false);
    expect(searchClient(allPlaces(), "evora")[0]?.country).toBe("Portugal");
  });
});

describe("what counts as a place", () => {
  const kinds = (...k: Kind[]) => new Set(k);
  it("keeps towns, islands and trip-sized regions", () => {
    expect(kindOf({ title: "Tavira", areaKm2: 607 }, kinds("admin", "region"))).toBe("town");
    expect(kindOf({ title: "Algarve", areaKm2: 4960 }, kinds("admin", "region"))).toBe("region");
    expect(kindOf({ title: "Siargao", areaKm2: 416 }, kinds("island", "region"))).toBe("region");
  });
  it("drops countries, parks, districts, phrasebooks and continents", () => {
    expect(kindOf({ title: "Albania", areaKm2: 28748 }, kinds("admin", "country", "region"))).toBeNull();
    expect(kindOf({ title: "Matobo National Park" }, kinds("admin", "protected", "region"))).toBeNull();
    expect(kindOf({ title: "Venice/Murano" }, kinds("island", "settlement"))).toBeNull();
    expect(kindOf({ title: "Uzbek phrasebook" }, kinds())).toBeNull();
    expect(kindOf({ title: "Andes", areaKm2: 3_300_000 }, kinds("region"))).toBeNull();
  });
  it("asks for some coverage or size", () => {
    expect(covered("town", { editions: 1, population: 900 })).toBe(false);
    expect(covered("town", { editions: 1, population: 10_538 })).toBe(true);
    expect(covered("region", { editions: 3 })).toBe(false);
    expect(nameOf("Bali (Crete)")).toBe("Bali");
  });
});
