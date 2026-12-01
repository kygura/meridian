/** Trip identity palette — saturated but legible on both parchment and night themes. */
export const TRIP_COLORS: string[] = [
  "#b3261e", // vermilion
  "#0f766e", // teal
  "#6d28d9", // violet
  "#c2680c", // ochre
  "#1d4ed8", // cobalt
  "#be185d", // magenta
  "#4d7c0f", // olive
  "#0e7490", // petrol
  "#7c2d12", // rust
  "#a16207", // brass
  "#166534", // forest
  "#5b21b6", // indigo
];

const LEGACY: Record<string, string> = {
  a: "#b3261e",
  b: "#0f766e",
  c: "#6d28d9",
};

/** Map legacy "a"/"b"/"c" trip colors to hexes; pass real hexes through. */
export function resolveTripColor(color: string): string {
  return LEGACY[color] ?? color;
}

/** Random palette color, avoiding ones already used by other trips when possible. */
export function randomTripColor(used: string[]): string {
  const usedSet = new Set(used.map(resolveTripColor));
  const free = TRIP_COLORS.filter((c) => !usedSet.has(c));
  const pool = free.length > 0 ? free : TRIP_COLORS;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Night-theme counterparts of TRIP_COLORS, same order (mirrors --trip-01..12 in dark). */
export const TRIP_COLORS_NIGHT: string[] = [
  "#ff6b5e",
  "#2dd4bf",
  "#a78bfa",
  "#f59e0b",
  "#7aa2ff",
  "#f472b6",
  "#a3c34a",
  "#38bdf8",
  "#e8875a",
  "#e0b23c",
  "#5fbf73",
  "#9d8cff",
];

/** Index into TRIP_COLORS after legacy resolve, or -1 for off-palette colours. */
export function tripColorIndex(color: string): number {
  return TRIP_COLORS.indexOf(resolveTripColor(color));
}

/** How far Night lifts an off-palette colour toward white (mirrors --trip-lift in dark). */
export const NIGHT_LIFT = 0.35;

/**
 * CSS value for DOM use: var(--trip-NN) for palette colours (follows theme); off-palette hexes
 * are mixed toward white by --trip-lift (0% light, 35% Night) so a dark custom colour stays visible.
 */
export function tripColorVar(color: string): string {
  const i = tripColorIndex(color);
  return i < 0 ? `color-mix(in srgb, ${resolveTripColor(color)}, white var(--trip-lift, 0%))` : `var(--trip-${String(i + 1).padStart(2, "0")})`;
}

/** A #rgb/#rrggbb hex mixed toward white by `t` (0..1); anything else is returned as is. */
export function liftHex(hex: string, t: number): string {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  const ch = [0, 2, 4].map((o) => parseInt(h.slice(o, o + 2), 16));
  return `#${ch.map((v) => Math.round(v + (255 - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

/** Theme-specific hex for palette colours; off-palette ones are lifted in Night (see tripColorVar). */
export function tripColorHex(color: string, dark: boolean): string {
  const i = tripColorIndex(color);
  if (i < 0) return dark ? liftHex(resolveTripColor(color), NIGHT_LIFT) : resolveTripColor(color);
  return (dark ? TRIP_COLORS_NIGHT : TRIP_COLORS)[i];
}
