// The monthly check of the curated visa rules (ADR 0029). A reader (the claude.ai routine, or the
// API reader in visaRuleReader.ts) says per rule whether its source still agrees; this module
// validates that, records it, and puts a difference in the re-plan queue as a Proposal. No rule
// changes here without the owner's accept.

import { createHash } from "crypto";
import { z } from "zod";
import { isoDateSchema } from "./journalSchemas.js";
import { notify, type NotifyInput } from "./notifier.js";
import { updateSolverDoc } from "./solverStore.js";
import { getVisaData } from "./visaData.js";
import { loadRuleRecords, updateVisaRulesDoc } from "./visaRuleStore.js";
import { todayIso } from "../../src/lib/rotation.js";
import type { Proposal } from "../../src/lib/solver/settings.js";
import {
  changesAgainst,
  curatedRule,
  EDITABLE,
  findingKey,
  recordFor,
  ruleFingerprint,
  ruleStatus,
  ruleStatuses,
  type CuratedRule,
  type RuleFinding,
  type RuleKind,
  type RuleRecord,
  type RuleStatus,
} from "../../src/lib/visa/ruleChecks.js";

// ── What a reader may send ────────────────────────────────────────────

const dayCount = z.number().int().min(1).max(3660);
const prose = z.string().trim().min(1).max(600);

/** The values a change may take, so an accepted one always fits the engine. */
const CHANGES: Record<RuleKind, z.ZodTypeAny> = {
  zone: z.object({}).strict(),
  regime: z
    .object({
      days: dayCount,
      windowDays: dayCount,
      landEntriesPerYear: z.number().int().min(1).max(50).nullable(),
      validFrom: isoDateSchema,
      validUntil: isoDateSchema.nullable(),
      extension: z.object({ days: dayCount, times: z.number().int().min(1).max(20), note: prose }).strict().nullable(),
      note: prose,
    })
    .partial()
    .strict(),
  "nomad-visa": z
    .object({
      duration: prose,
      income: prose,
      incomeMonthly: z.object({ amount: z.number().positive().max(1e9), currency: z.string().regex(/^[A-Z]{3}$/), year: z.number().int().min(2020).max(2100) }).strict().nullable(),
      note: prose,
    })
    .partial()
    .strict(),
  "yellow-fever": z.object({}).strict(),
  "tax-test": z.object({ threshold: dayCount, atLeast: z.boolean(), note: prose }).partial().strict(),
  "border-run": z.object({ note: prose }).partial().strict(),
};

const quote = z.string().trim().min(15).max(1200);
export const checkResultSchema = z.discriminatedUnion("outcome", [
  z.object({ id: z.string().max(80), outcome: z.literal("same"), url: z.string().url().max(500), quote }),
  z.object({ id: z.string().max(80), outcome: z.literal("changed"), url: z.string().url().max(500), quote, summary: z.string().trim().min(5).max(400), changes: z.record(z.unknown()).default({}) }),
  z.object({ id: z.string().max(80), outcome: z.literal("unreadable"), reason: z.string().trim().min(3).max(300) }),
]);
export type CheckResult = z.infer<typeof checkResultSchema>;
export const checksSchema = z.object({ results: z.array(z.unknown()).min(1).max(100) });

export interface CheckReport {
  confirmed: string[];
  /** Differences put in the queue. */
  raised: string[];
  /** Differences already waiting there, or dismissed before. */
  known: string[];
  unreadable: string[];
  /** Results that were not recorded, with why: fix and send again. */
  rejected: { id: string; reason: string }[];
}

const host = (u: string) => new URL(u).hostname.replace(/^www\./, "");
const issuesOf = (e: z.ZodError) => e.issues.slice(0, 3).map((i) => `${i.path.join(".") || "changes"}: ${i.message}`).join("; ");

/** Records what a reader found today. Each result stands alone: a bad one is reported and the rest kept. */
export async function recordChecks(raw: unknown[], opts: { now?: Date; notify?: (n: NotifyInput) => Promise<unknown> } = {}): Promise<CheckReport> {
  const now = opts.now ?? new Date();
  const today = todayIso(now);
  const data = getVisaData();
  const records = await loadRuleRecords();
  const report: CheckReport = { confirmed: [], raised: [], known: [], unreadable: [], rejected: [] };
  const findings: RuleFinding[] = [];
  const patches = new Map<string, (r: RuleRecord) => void>();

  for (const item of raw) {
    const parsed = checkResultSchema.safeParse(item);
    const id = String((item as { id?: unknown } | null)?.id ?? "?").slice(0, 80);
    const reject = (reason: string) => report.rejected.push({ id, reason });
    if (!parsed.success) {
      reject(issuesOf(parsed.error));
      continue;
    }
    const res = parsed.data;
    const rule = curatedRule(res.id);
    if (!rule) {
      reject("no such rule");
      continue;
    }
    if (patches.has(id)) {
      reject("sent twice");
      continue;
    }
    if (res.outcome === "unreadable") {
      // The checked date stays where it was.
      patches.set(id, (r) => void (r.failed = { on: today, reason: res.reason }));
      report.unreadable.push(id);
      continue;
    }
    if (!rule.sources.some((s) => host(s.url) === host(res.url))) {
      reject(`the page read must be on the rule's own source (${rule.sources.map((s) => host(s.url)).join(", ")})`);
      continue;
    }
    const confirm = (r: RuleRecord) => {
      r.checked = today;
      r.lastRead = today;
      delete r.failed;
    };
    if (res.outcome === "same") {
      patches.set(id, (r) => {
        confirm(r);
        delete r.dismissed;
      });
      report.confirmed.push(id);
      continue;
    }
    const values = CHANGES[rule.kind].safeParse(res.changes);
    if (!values.success) {
      reject(EDITABLE[rule.kind].length ? issuesOf(values.error) : "this rule is edited by hand: send no changes, only the summary and quote");
      continue;
    }
    const changes = changesAgainst(rule, values.data as Record<string, unknown>);
    if (!changes.length && Object.keys(res.changes).length) {
      reject("the changes sent equal the rule: send outcome \"same\"");
      continue;
    }
    const key = findingKey(id, changes, res.quote);
    if (recordFor(records, id)?.dismissed?.includes(key)) {
      // The owner has already said the rule stands against this text.
      patches.set(id, confirm);
      report.known.push(id);
      continue;
    }
    findings.push({ ruleId: id, label: ruleStatus(rule, records, today, data).label, base: ruleFingerprint(id), key, readOn: today, url: res.url, quote: res.quote, summary: res.summary, changes });
    patches.set(id, (r) => {
      r.lastRead = today;
      delete r.failed;
    });
  }

  // The queue first: if the second write is lost, the rule is read again and the finding is known.
  const isWaiting = (p: Proposal) => !!p.rule && (p.status === "open" || p.status === "snoozed");
  const raised: Proposal[] = [];
  if (findings.length || report.confirmed.length) {
    await updateSolverDoc((d) => {
      for (const p of d.proposals) if (isWaiting(p) && report.confirmed.includes(p.rule!.ruleId)) p.status = "superseded";
      for (const f of findings) {
        const waiting = d.proposals.filter((p) => isWaiting(p) && p.rule!.ruleId === f.ruleId);
        if (waiting.some((p) => p.rule!.key === f.key && p.rule!.base === f.base)) {
          report.known.push(f.ruleId);
          continue;
        }
        for (const p of waiting) p.status = "superseded";
        const id = `vr-${today.replace(/-/g, "")}-${createHash("sha256").update(`${f.ruleId}|${f.base}|${f.key}`).digest("hex").slice(0, 8)}`;
        const proposal: Proposal = { id, createdAt: now.toISOString(), status: "open", shifts: [], planB: null, diff: null, rule: f };
        d.proposals = [proposal, ...d.proposals.filter((p) => p.id !== id)];
        raised.push(proposal);
        report.raised.push(f.ruleId);
      }
    });
  }
  if (patches.size) {
    await updateVisaRulesDoc((d) => {
      for (const [id, patch] of patches) patch((d.rules[id] = currentRecord(d.rules[id], id)));
    });
  }
  if (raised.length) {
    await (opts.notify ?? notify)({
      kind: "visa-rule",
      title: (raised.length === 1 ? `Visa rule may have changed. ${raised[0].rule!.label}` : `${raised.length} visa rules may have changed`).slice(0, 160),
      body: `${raised.map((p) => `${p.rule!.label}. ${p.rule!.summary} (${p.rule!.url})`).join("\n")}`.slice(0, 1900) + "\nNo rule changes until you accept it.",
      url: "/#/rotation",
      dedupeKey: `visa-rule:${raised.map((p) => p.id).sort().join(",")}`.slice(0, 200),
    });
  }
  return report;
}

/** The record to write to: a fresh one when the file row was edited since the old one. */
function currentRecord(rec: RuleRecord | undefined, id: string): RuleRecord {
  const base = ruleFingerprint(id);
  return rec && rec.base === base ? rec : { base };
}

/** Applies the owner's accept or dismiss of a rule difference. An error leaves everything as it was. */
export async function decideRuleFinding(f: RuleFinding, action: "accept" | "dismiss", now = new Date()): Promise<{ error: string; message: string } | null> {
  const today = todayIso(now);
  return updateVisaRulesDoc((d) => {
    const rule = curatedRule(f.ruleId);
    const inForce = !!rule && ruleFingerprint(f.ruleId) === f.base;
    if (action === "accept") {
      if (!f.changes.length) return { error: "no_change", message: "This difference has no value Meridian can set. Edit the rule in data/visa-curated.json, then dismiss it." };
      if (!inForce || changesAgainst(rule!, Object.fromEntries(f.changes.map((c) => [c.field, c.from]))).length)
        return { error: "stale", message: "The rule changed since this was found. Dismiss it: the next check reads the source again." };
    }
    if (!inForce) return null;
    const r = (d.rules[f.ruleId] = currentRecord(d.rules[f.ruleId], f.ruleId));
    // Either way the owner has settled the rule against what the source said that day.
    r.checked = [r.checked, f.readOn].filter((x): x is string => !!x).sort().at(-1);
    if (action === "accept") {
      r.changes = { ...r.changes, ...Object.fromEntries(f.changes.map((c) => [c.field, c.to])) };
      r.changedOn = today;
      r.changeSource = { url: f.url, quote: f.quote };
    } else r.dismissed = [...new Set([...(r.dismissed ?? []), f.key])].slice(-20);
    return null;
  });
}

// ── What a reader is given ────────────────────────────────────────────

export interface RuleForReader extends RuleStatus {
  /** The rule as it stands now. */
  rule: Record<string, unknown>;
  /** The fields a change may set; none means report only. */
  editable: readonly string[];
}

export const forReader = (rule: CuratedRule, status: RuleStatus): RuleForReader => ({ ...status, rule: rule.row, editable: EDITABLE[rule.kind] });

export async function listRules(today = todayIso()): Promise<RuleForReader[]> {
  const records = await loadRuleRecords();
  return ruleStatuses(records, today, getVisaData()).map((s) => forReader(curatedRule(s.id)!, s));
}
