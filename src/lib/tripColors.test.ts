import { describe, it, expect } from "vitest";
import {
  TRIP_COLORS,
  TRIP_COLORS_NIGHT,
  randomTripColor,
  resolveTripColor,
  tripColorHex,
  tripColorIndex,
  tripColorVar,
  liftHex,
} from "./tripColors";

describe("tripColors", () => {
  it("has at least 12 distinct colors", () => {
    expect(new Set(TRIP_COLORS).size).toBeGreaterThanOrEqual(12);
  });
  it("randomTripColor avoids colors already in use", () => {
    const used = TRIP_COLORS.slice(0, TRIP_COLORS.length - 1);
    for (let i = 0; i < 20; i++) {
      expect(randomTripColor(used)).toBe(TRIP_COLORS[TRIP_COLORS.length - 1]);
    }
  });
  it("randomTripColor still returns a palette color when all are used", () => {
    expect(TRIP_COLORS).toContain(randomTripColor([...TRIP_COLORS]));
  });
  it("resolves legacy a/b/c and passes hexes through", () => {
    expect(resolveTripColor("a")).toBe("#b3261e");
    expect(resolveTripColor("b")).toBe("#0f766e");
    expect(resolveTripColor("c")).toBe("#6d28d9");
    expect(resolveTripColor("#123456")).toBe("#123456");
  });

  it("night palette parallels the light palette", () => {
    expect(TRIP_COLORS_NIGHT).toHaveLength(TRIP_COLORS.length);
    expect(new Set(TRIP_COLORS_NIGHT).size).toBe(TRIP_COLORS_NIGHT.length);
  });
  it("tripColorIndex resolves legacy and flags off-palette", () => {
    expect(tripColorIndex("#b3261e")).toBe(0);
    expect(tripColorIndex("a")).toBe(0);
    expect(tripColorIndex("c")).toBe(2);
    expect(tripColorIndex("#5b21b6")).toBe(11);
    expect(tripColorIndex("#123456")).toBe(-1);
  });
  it("tripColorVar gives 2-digit token vars for palette colours", () => {
    expect(tripColorVar("#b3261e")).toBe("var(--trip-01)");
    expect(tripColorVar("a")).toBe("var(--trip-01)");
    expect(tripColorVar("b")).toBe("var(--trip-02)");
    expect(tripColorVar("#5b21b6")).toBe("var(--trip-12)");
  });
  it("tripColorVar lifts off-palette colours by the theme's --trip-lift", () => {
    expect(tripColorVar("#123456")).toBe("color-mix(in srgb, #123456, white var(--trip-lift, 0%))");
  });
  it("liftHex mixes toward white and leaves non-hex values alone", () => {
    expect(liftHex("#000000", 0.5)).toBe("#808080");
    expect(liftHex("#fff", 0.35)).toBe("#ffffff");
    expect(liftHex("rgba(1,2,3,1)", 0.5)).toBe("rgba(1,2,3,1)");
  });
  it("tripColorHex picks the theme hex", () => {
    expect(tripColorHex("a", false)).toBe("#b3261e");
    expect(tripColorHex("a", true)).toBe("#ff6b5e");
    expect(tripColorHex("#0f766e", true)).toBe("#2dd4bf");
    expect(tripColorHex("#123456", true)).toBe(liftHex("#123456", 0.35));
    expect(tripColorHex("#123456", false)).toBe("#123456");
  });
});
