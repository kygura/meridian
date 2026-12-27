// The daily job "visa-rules" (ADR 0029, ADR 0016). Most days nothing is due. When a rule was last
// read a month ago it starts the claude.ai routine (at most once a week), or with
// VISA_CHECK_RUNNER=api reads the sources here with the server's own Anthropic key. It also warns
// when a check is overdue. server/app.ts imports this module so the job exists on every host.

import { hasAnthropicKey } from "./agent/claude.js";
import { registerDailyJob } from "./dailyJobs.js";
import { notify, type NotifyInput } from "./notifier.js";
import { routineTrigger, triggerRoutine } from "./routineTrigger.js";
import { checkGroup, groupBySource } from "./visaRuleReader.js";
import { listRules, recordChecks } from "./visaRules.js";
import { readVisaRulesDoc, updateVisaRulesDoc } from "./visaRuleStore.js";
import { todayIso } from "../../src/lib/rotation.js";
import { daysSince, RETRY_DAYS } from "../../src/lib/visa/ruleChecks.js";

/** Time the API reader may take before it stops starting pages. On Vercel one page a day: the function shares 60 s with the other jobs. */
const API_BUDGET_MS = 4 * 60_000;

export interface CheckRunner {
  mode: "routine" | "api";
  /** What is missing for the check to run, or null when it is ready. */
  missing: string | null;
}

export function checkRunner(env: NodeJS.ProcessEnv = process.env): CheckRunner {
  if (env.VISA_CHECK_RUNNER?.trim() === "api") return { mode: "api", missing: hasAnthropicKey() ? null : "ANTHROPIC_API_KEY is not set on the server" };
  return { mode: "routine", missing: visaTrigger(env) ? null : "the monthly routine is not connected (VISA_ROUTINE_FIRE_URL and VISA_ROUTINE_TOKEN)" };
}
const visaTrigger = (env: NodeJS.ProcessEnv) => routineTrigger("VISA_ROUTINE_FIRE_URL", "VISA_ROUTINE_TOKEN", env);

export interface VisaRulesJobDeps {
  now?: Date;
  env?: NodeJS.ProcessEnv;
  fetch?: typeof fetch;
  notify?: (n: NotifyInput) => Promise<unknown>;
  check?: typeof checkGroup;
}

export async function runVisaRulesJob(deps: VisaRulesJobDeps = {}): Promise<Record<string, unknown>> {
  const now = deps.now ?? new Date();
  const env = deps.env ?? process.env;
  const today = todayIso(now);
  const runner = checkRunner(env);
  const due = (await listRules(today)).filter((r) => r.due);
  const out: Record<string, unknown> = { mode: runner.mode, due: due.length };

  if (due.length && runner.missing) out.waiting = runner.missing;
  else if (due.length && runner.mode === "routine") {
    const last = (await readVisaRulesDoc()).lastFire;
    if (last && !last.error && daysSince(last.on, today) < RETRY_DAYS) out.waiting = `routine started on ${last.on}`;
    else {
      const error = await triggerRoutine(visaTrigger(env)!, "visa rules check", deps.fetch);
      await updateVisaRulesDoc((d) => void (d.lastFire = { on: today, ...(error ? { error } : {}) }));
      out[error ? "error" : "fired"] = error ?? true;
    }
  } else if (due.length) {
    const groups = groupBySource(due);
    const stopAt = Date.now() + API_BUDGET_MS;
    const totals = { confirmed: 0, raised: 0, unreadable: 0, rejected: 0 };
    for (const g of env.VERCEL ? groups.slice(0, 1) : groups) {
      if (Date.now() > stopAt) break;
      let results;
      try {
        results = await (deps.check ?? checkGroup)(g);
      } catch (err) {
        // Claude failed, not the source: nothing is recorded and tomorrow tries again.
        out.error = (err instanceof Error ? err.message : String(err)).slice(0, 200);
        break;
      }
      const r = await recordChecks(results, { now, notify: deps.notify });
      for (const k of Object.keys(totals) as (keyof typeof totals)[]) totals[k] += r[k].length;
    }
    Object.assign(out, totals);
  }

  const overdue = (await listRules(today)).filter((r) => r.overdue);
  out.overdue = overdue.length;
  if (overdue.length) {
    const oldest = overdue.reduce((a, b) => (a.checked < b.checked ? a : b));
    await (deps.notify ?? notify)({
      kind: "visa-rules-overdue",
      title: `${overdue.length} visa ${overdue.length === 1 ? "rule is" : "rules are"} overdue for a check`,
      body: `Oldest: ${oldest.label}, last checked ${oldest.checked}.${runner.missing ? ` The check cannot run: ${runner.missing}.` : ""}`,
      url: "/#/plan/days",
      // Once a month while it lasts.
      dedupeKey: `visa-rules-overdue:${today.slice(0, 7)}`,
    });
  }
  return out;
}

registerDailyJob({ name: "visa-rules", run: ({ now }) => runVisaRulesJob({ now }) });
