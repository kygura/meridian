import { useEffect, useState } from "react";
import { useResolvedTheme } from "../../shell/theme";
import { DIVERGING_VARS, readToken, toRgba } from "../../ui/palette";
import { TRIP_COLORS } from "../../lib/tripColors";
import { CLIMATE_MODES, modeRampVars, type ClimateMode } from "../../lib/climate";

// Canvas colours for the MapLibre globe, read from tokens.css (the original atlas
// palette: parchment land and ocean, ink borders, graticule, burnt-orange accent).
// The shell writes html[data-theme] in an effect that runs after ours, so read on the
// next frame.

export type RGBA = [number, number, number, number];

export interface MapColors {
  theme: "light" | "dark";
  /** Page colour around the globe. */
  bg: string;
  land: string;
  water: string;
  border: string;
  grat: string;
  equator: string;
  label: string;
  halo: string;
  /** Land outline, and the soft waterline halo in the sea around it. */
  coast: string;
  waterline: string;
  /** Country names (mono caps) and ocean / sea names (italic serif). */
  labelCountry: string;
  labelWater: string;
  /** Trip identity colours for the theme, index-aligned with TRIP_COLORS. */
  trip: string[];
  /** City dots: ink. */
  dot: string;
  /** Paper: casings and dot strokes. */
  paper: string;
  accent: string;
  /** Booked flights. */
  success: string;
  /** Sequential ramp, low to high (7 steps) as CSS colour strings. */
  ramp: string[];
  /** Seasons-layer ramps per climate mode (7 steps each). */
  ramps: Record<ClimateMode, string[]>;
  /** Diverging ramp, poor (red) -> good (green), 7 steps: city metric colours. */
  diverging: string[];
  /** Anomalies: conflicts, seasonal hazards, live news alerts. */
  danger: string;
  warning: string;
  info: string;
  /** Standing advisories (unsafe infrastructure and the like). */
  advisory: string;
  /** Year colours for past journeys: oldest -> newest. */
  yearFrom: RGBA;
  yearTo: RGBA;
}

function read(theme: "light" | "dark"): MapColors {
  const t = (n: string, fallback: string) => readToken(n) || fallback;
  const dark = theme === "dark";
  const ramp = [0, 1, 2, 3, 4, 5, 6].map((i) => t(`--ramp-${i}`, "#888888"));
  const ink = t("--ink", dark ? "#eef2f8" : "#1c1814");
  const ramps = Object.fromEntries(
    CLIMATE_MODES.map(({ value }) => [value, modeRampVars(value).map((v, i) => t(v, ramp[i] ?? "#888888"))])
  ) as Record<ClimateMode, string[]>;
  return {
    theme,
    bg: t("--bg", dark ? "#0b0f17" : "#f4ecd8"),
    land: t("--land", dark ? "#1f2738" : "#d6c6a2"),
    water: t("--ocean", dark ? "#0e1320" : "#e9dcbe"),
    border: t("--border-country", dark ? "rgba(238,242,248,0.45)" : "rgba(28,24,20,0.5)"),
    grat: t("--grat", dark ? "rgba(238,242,248,0.08)" : "rgba(28,24,20,0.10)"),
    equator: t("--equator", dark ? "rgba(238,242,248,0.22)" : "rgba(28,24,20,0.22)"),
    label: t("--map-label", dark ? "#b8c2d6" : "#3a342b"),
    halo: t("--land", dark ? "#1f2738" : "#d6c6a2"),
    coast: t("--map-coast", dark ? "rgba(238,242,248,0.55)" : "rgba(28,24,20,0.65)"),
    waterline: t("--map-waterline", dark ? "rgba(238,242,248,0.07)" : "rgba(28,24,20,0.09)"),
    labelCountry: t("--map-label-country", dark ? "#8a94a9" : "#6b624f"),
    labelWater: t("--map-label-water", dark ? "#6f86ad" : "#7a8a8c"),
    trip: TRIP_COLORS.map((c, i) => t(`--trip-${String(i + 1).padStart(2, "0")}`, c)),
    dot: t("--map-dot", ink),
    paper: t("--surface", dark ? "#161c2c" : "#fbf5e6"),
    accent: t("--accent", dark ? "#f59e0b" : "#c2680c"),
    success: t("--success", dark ? "#7ccf6a" : "#2a722d"),
    ramp,
    ramps,
    diverging: DIVERGING_VARS.map((v, i) => t(v, ["#b3261e", "#d9685f", "#ecbdb2", "#e6dbc0", "#bcd8a8", "#6aa35a", "#2a722d"][i]!)),
    danger: t("--danger", dark ? "#ff5b5b" : "#b3261e"),
    warning: t("--warning", dark ? "#f59e0b" : "#c2680c"),
    info: t("--info", dark ? "#60a5fa" : "#1e40af"),
    advisory: t("--trip-c", dark ? "#a78bfa" : "#6d28d9"),
    // Oldest trips fade toward muted ink; the newest burn in the accent.
    yearFrom: toRgba(t("--muted", dark ? "#8a94a9" : "#6b624f")),
    yearTo: toRgba(t("--accent", dark ? "#f59e0b" : "#c2680c")),
  };
}

export function useMapColors(): MapColors {
  const theme = useResolvedTheme();
  const [colors, setColors] = useState<MapColors>(() => read(theme));
  useEffect(() => {
    const raf = requestAnimationFrame(() => setColors(read(theme)));
    return () => cancelAnimationFrame(raf);
  }, [theme]);
  return colors;
}

export function mixRgba(a: RGBA, b: RGBA, t: number, alpha = 255): RGBA {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
    alpha,
  ];
}

export function withAlpha(c: RGBA, alpha: number): RGBA {
  return [c[0], c[1], c[2], alpha];
}

/** RGBA tuple -> CSS colour for MapLibre paint properties. */
export function cssColor(c: RGBA): string {
  return `rgba(${c[0]},${c[1]},${c[2]},${+(c[3] / 255).toFixed(3)})`;
}
