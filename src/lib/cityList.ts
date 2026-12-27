import type { City } from "../types";

/** Most cities one answer holds. A whole-list answer would near the 4.5 MB a Vercel function may return. */
export const CITY_PAGE = 10_000;

export const cityPagePath = (page: number) => `/api/cities?limit=${CITY_PAGE}&offset=${page * CITY_PAGE}`;

/**
 * Every city and place, a page at a time. `onPage` gets the list so far, in order, so the first
 * page (the cities and most airports) shows while the rest loads. A failed page ends the load.
 */
export async function loadCityList(get: (path: string) => Promise<Response>, onPage: (cities: City[]) => void): Promise<void> {
  const all: City[] = [];
  for (let page = 0; ; page++) {
    const res = await get(cityPagePath(page));
    if (!res.ok) return;
    const data = (await res.json()) as { total: number; cities: City[] };
    if (!Array.isArray(data?.cities) || !data.cities.length) return;
    all.push(...data.cities);
    onPage([...all]);
    if (all.length >= data.total) return;
  }
}
