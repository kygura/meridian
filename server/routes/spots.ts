import { Hono } from "hono";
import { getSpots, spotComfort } from "../lib/spots.js";

const spots = new Hono();

/** GET /api/spots: every spot with its monthly comfort from its own climate cell (null = no data yet). */
spots.get("/", (c) =>
  c.json({ spots: getSpots().map((s) => ({ ...s, comfort: spotComfort(s) })) })
);

export default spots;
