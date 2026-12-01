import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";

// The land layer must hold the islands people travel to. At 1:110m it didn't: the Canaries,
// Madeira, Malta and others were cities on open sea.

type Ring = [number, number][];
const fc = JSON.parse(readFileSync(join(process.cwd(), "public/geo/countries.json"), "utf8")) as {
  features: { properties: Record<string, string>; geometry: { coordinates: Ring[][] } }[];
};

function inRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The country whose land is at (or within ~5 km of) a point, if any. */
function landAt(lat: number, lng: number): string | undefined {
  for (const [dx, dy] of [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05]]) {
    for (const f of fc.features)
      for (const poly of f.geometry.coordinates)
        if (inRing(lng + dx, lat + dy, poly[0]) && !poly.slice(1).some((h) => inRing(lng + dx, lat + dy, h))) return f.properties.admin;
  }
  return undefined;
}

describe("country polygons", () => {
  it.each([
    ["Las Palmas", 28.1, -15.43, "Spain"],
    ["Santa Cruz de Tenerife", 28.47, -16.25, "Spain"],
    ["Arrecife", 28.96, -13.55, "Spain"],
    ["Palma", 39.57, 2.65, "Spain"],
    ["Funchal", 32.65, -16.88, "Portugal"],
    ["Ponta Delgada", 37.75, -25.67, "Portugal"],
    ["Valletta", 35.9, 14.51, "Malta"],
    ["Port Louis", -20.17, 57.5, "Mauritius"],
    ["Saint-Denis, Réunion", -20.88, 55.45, "France"],
    ["Manama", 26.24, 50.58, "Bahrain"],
    ["Malé", 4.17, 73.51, "Maldives"],
    ["Bridgetown", 13.1, -59.62, "Barbados"],
    ["Rhodes", 36.44, 28.22, "Greece"],
    ["Jeju", 33.51, 126.52, "South Korea"],
    ["Praia", 14.92, -23.52, "Cape Verde"],
    ["Lampedusa", 35.5, 12.6, "Italy"],
  ])("%s is on land", (_name, lat, lng, country) => {
    expect(landAt(lat, lng)).toBe(country);
  });

  it("keeps the properties the app joins on", () => {
    const spain = fc.features.find((f) => f.properties.admin === "Spain");
    expect(spain?.properties).toMatchObject({ name: "Spain", continent: "Europe", subregion: "Southern Europe" });
  });
});

describe("companion geo files", () => {
  const load = (n: string) =>
    JSON.parse(readFileSync(join(process.cwd(), "public/geo", n), "utf8")) as { type: string; features: { properties: Record<string, unknown>; geometry: { type: string } }[] };

  it.each(["coast.json", "coast-hi.json", "boundaries.json", "country-labels.json"])("%s parses with >100 features", (name) => {
    const f = load(name);
    expect(f.type).toBe("FeatureCollection");
    expect(f.features.length).toBeGreaterThan(100);
  });

  it("the detail coast has the same lines as the simplified one, with more points", () => {
    const points = (n: string) => JSON.stringify(load(n).features).split("],[").length;
    expect(load("coast-hi.json").features).toHaveLength(load("coast.json").features.length);
    expect(points("coast-hi.json")).toBeGreaterThan(points("coast.json") * 2);
  });

  it("tags the Kosovo–Serbia line disputed (ISO doesn't recognise it)", () => {
    const near = (f: { geometry: { type: string } }, x: number, y: number) =>
      JSON.stringify(f.geometry).includes(`[${x},${y}]`);
    const kosovo = load("boundaries.json").features.filter((f) => near(f, 21.057, 43.092));
    expect(kosovo.length).toBeGreaterThan(0);
    for (const f of kosovo) expect(f.properties.kind).toBe("disputed");
  });

  it("1:10m cells: every indexed cell exists, with land named like countries.json", () => {
    const index = JSON.parse(readFileSync(join(process.cwd(), "public/geo/hi/index.json"), "utf8")) as { cell: number; v: string; cells: string[] };
    expect(index.cell).toBe(10);
    expect(index.v).toMatch(/^[0-9a-f]{10}$/);
    expect(index.cells.length).toBeGreaterThan(300);
    const names = new Set(fc.features.map((f) => f.properties.name));
    const cell = JSON.parse(readFileSync(join(process.cwd(), "public/geo/hi/0_4.json"), "utf8"));
    expect(Object.keys(cell)).toEqual(["land", "coast", "borders"]);
    const landNames = cell.land.features.map((f: { properties: { name: string } }) => f.properties.name);
    expect(landNames).toContain("France");
    expect(landNames.every((n: string) => names.has(n))).toBe(true);
    expect(cell.coast.features.length).toBeGreaterThan(0);
  });

  it("every label point has a name and a rank of 1-4", () => {
    for (const f of load("country-labels.json").features) {
      expect(f.geometry.type).toBe("Point");
      expect(typeof f.properties.name).toBe("string");
      expect([1, 2, 3, 4]).toContain(f.properties.rank);
    }
  });
});
