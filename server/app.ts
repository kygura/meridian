// The Hono app, without a listener: server/index.ts serves it on a port with the
// built frontend; server/vercel.ts exposes it as one Vercel function.
import { Hono } from "hono";

import { loadCities } from "./lib/cities.js";
import citiesRoutes from "./routes/cities.js";
import spotsRoutes from "./routes/spots.js";
import metricsRoutes from "./routes/metrics.js";
import agentRoutes from "./routes/agent.js";
import shortlistRoutes from "./routes/shortlist.js";
import bookingsRoutes from "./routes/bookings.js";
import newsRoutes from "./routes/news.js";
import seasonalityRoutes from "./routes/seasonality.js";
import journalRoutes from "./routes/journal.js";
import replayRoutes from "./routes/replay.js";
import { registerJournalFingerprint } from "./lib/journalFingerprint.js";
import importRoutes from "./routes/import.js";
import watchesRoutes from "./routes/watches.js";
import tripsRoutes from "./routes/trips.js";
import livabilityRoutes from "./routes/livability.js";
import likenessRoutes from "./routes/likeness.js";
import overlaysRoutes from "./routes/overlays.js";
import notificationsRoutes from "./routes/notifications.js";
import jobsRoutes from "./routes/jobs.js";
import sharedRoutes from "./routes/shared.js";
import rotationRoutes from "./routes/rotation.js";
import solverRoutes from "./routes/solver.js";
import visaRoutes from "./routes/visa.js";
import notionRoutes from "./routes/notion.js";
import gmailRoutes from "./routes/gmail.js";
import atlasRoutes from "./routes/atlas.js";
import atlasTelegramRoutes from "./routes/atlasTelegram.js";
// Registers the "bridges" daily job (Notion import, Gmail sync) with the one scheduler (ADR 0016).
import "./lib/bridgesJob.js";
// Before the events job, which may use all the time a Vercel function has left.
import "./lib/visaRulesJob.js";
import "./lib/eventsJob.js";
import { gateRoutes } from "./middleware/auth.js";
import { installGuards } from "./middleware/guards.js";
import authRoutes from "./routes/auth.js";

// Load city data on startup
loadCities();
// Fingerprint every journey on save (spec-journal §5).
registerJournalFingerprint();

export const app = new Hono();

// Security headers, CORS, CSRF, and the gates and rate limits for bookings, shortlist
// writes, the agent, news and flight search (ADR 0009).
installGuards(app);

// Owner-gate personal-data prefixes (spec-journal D1/R1) — each prefix itself and
// everything under it, including routes later tasks mount. Rotation, solver, Notion,
// Gmail, notifications and jobs also gate inside their own routers.
gateRoutes(app);

// Mount API routes
app.route("/api/cities", citiesRoutes);
app.route("/api/spots", spotsRoutes);
app.route("/api/metrics", metricsRoutes);
app.route("/api/agent", agentRoutes);
app.route("/api/shortlist", shortlistRoutes);
app.route("/api/bookings", bookingsRoutes);
app.route("/api/news", newsRoutes);
app.route("/api/seasonality", seasonalityRoutes);
app.route("/api/journal", journalRoutes);
app.route("/api/replay", replayRoutes);
app.route("/api/import", importRoutes);
app.route("/api/watches", watchesRoutes);
app.route("/api/trips", tripsRoutes);
app.route("/api/overlays", overlaysRoutes);
app.route("/api/livability", livabilityRoutes);
app.route("/api/likeness", likenessRoutes);
app.route("/api/notifications", notificationsRoutes);
app.route("/api/jobs", jobsRoutes);
app.route("/api/auth", authRoutes);
// Owner-only (ADR 0011).
app.route("/api/rotation", rotationRoutes);
// Owner-only (ADR 0015).
app.route("/api/solver", solverRoutes);
// Owner-only (ADR 0012).
app.route("/api/visa", visaRoutes);
// Owner-only (ADR 0017).
app.route("/api/notion", notionRoutes);
app.route("/api/gmail", gmailRoutes);
app.route("/api/atlas", atlasRoutes);
// Public by design: Telegram cannot send the Bearer token, so the webhook checks its own secret and chat (ADR 0020).
app.route("/api/telegram/atlas", atlasTelegramRoutes);
// Public by design: share and calendar links carry their own token (ADR 0010).
app.route("/api/shared", sharedRoutes);

// Health check
app.get("/api/health", (c) => {
  return c.json({ status: "ok", timestamp: new Date().toISOString() });
});

export default app;
