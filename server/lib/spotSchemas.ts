// Spot shapes (ADR 0027), kept apart from the loader so schemas elsewhere (Atlas) can import them cheaply.
// Mirrors src/types.ts Spot and SpotRef.

import { z } from "zod";

const month = z.number().int().min(1).max(12);

export const LANDSCAPES = [
  "mountains",
  "lakes",
  "falls",
  "fjords",
  "glaciers",
  "coast",
  "islands",
  "reefs",
  "desert",
  "canyons",
  "rocks",
  "wildlife",
] as const;

/** Where a spot is. The Atlas wishlist keeps just this beside its city. */
export const spotRefSchema = z.object({
  name: z.string().trim().min(1).max(200),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const spotSchema = spotRefSchema.extend({
  id: z.string().regex(/^[a-z0-9-]{1,80}$/),
  country: z.string().regex(/^[A-Z]{2}$/),
  landscape: z.enum(LANDSCAPES),
  bestMonths: z.array(z.object({ start: month, end: month })).min(1).max(4),
  why: z.string().min(1).max(300),
});
export type Spot = z.infer<typeof spotSchema>;

export const spotsFileSchema = z.object({ version: z.literal(1), spots: z.array(spotSchema) });
