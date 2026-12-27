// The monthly check of the curated visa rules (ADR 0029). Pure, shared by server and browser.
//
// data/visa-curated.json is the home of each rule. The server cannot edit a committed file, so a
// check writes a dated Rule Record beside it: the day the source last agreed, and any change the
// owner accepted. `applyRuleRecords` lays the records over CURATED. A record belongs to the file
// row it was made against: once that row is edited, the record no longer applies and the file wins.

import { CURATED, countryName, type Curated, type SourceRef, type VisaData } from "./data";
import { dayNum } from "./days";

export type RuleKind = "zone" | "regime" | "nomad-visa" | "yellow-fever" | "tax-test" | "border-run";

/** A rule is read again this many days after its source was last read. */
export const RECHECK_DAYS = 30;
/** Past this many days without a good read, the check is overdue. */
export const OVERDUE_DAYS = 45;
/** A source that could not be read is tried again after this many days. */
export const RETRY_DAYS = 7;

/**
 * The fields an accepted difference may change, per kind. Kinds with none are report-only: the
 * solver fixes the Schengen members and day counts when it loads, and the yellow-fever table is
 * 125 rows, so those are edited in the file.
 */
export const EDITABLE: Record<RuleKind, readonly string[]> = {
  zone: [],
  regime: ["days", "windowDays", "landEntriesPerYear", "validFrom", "validUntil", "extension", "note"],
  "nomad-visa": ["duration", "income", "incomeMonthly", "note"],
  "yellow-fever": [],
  "tax-test": ["threshold", "atLeast", "note"],
  "border-run": ["note"],
};
const PROSE = new Set(["note", "duration", "income"]);

export interface RuleRecord {
  /** Fingerprint of the file row this record was made against. */
  base: string;
  /** The last day the source agreed with the rule, or the owner decided on a difference. */
  checked?: string;
  /** The last day the source was read, whatever it said. */
  lastRead?: string;
  failed?: { on: string; reason: string };
  /** What the owner accepted, with where it came from. */
  changes?: Record<string, unknown>;
  changedOn?: string;
  changeSource?: { url: string; quote: string };
  /** Differences the owner dismissed: the same one is not raised again. */
  dismissed?: string[];
}
export type RuleRecords = Record<string, RuleRecord>;

type Row = Record<string, unknown> & { checked: string };

export interface CuratedRule {
  id: string;
  kind: RuleKind;
  /** ISO-2 of the country, when the rule is about one. */
  country: string | null;
  sources: SourceRef[];
  row: Row;
}

/** Every curated rule that names a source, with a stable id. */
export function rulesOf(c: Curated): CuratedRule[] {
  const row = (x: unknown) => x as Row;
  return [
    ...c.zones.map((z) => ({ id: `zone:${z.id}`, kind: "zone" as const, country: null, sources: z.sources, row: row(z) })),
    ...c.regimes.map((r) => ({ id: `regime:${r.id}`, kind: "regime" as const, country: r.destination, sources: [r.source], row: row(r) })),
    ...c.nomadVisas.map((n) => ({ id: `nomad-visa:${n.country}`, kind: "nomad-visa" as const, country: n.country, sources: [{ title: n.source, url: n.url }], row: row(n) })),
    { id: "yellow-fever", kind: "yellow-fever" as const, country: null, sources: [c.yellowFever.source], row: row(c.yellowFever) },
    ...c.taxRules.map((t) => ({ id: `tax-test:${t.country}`, kind: "tax-test" as const, country: t.country, sources: [{ title: t.source, url: t.url }], row: row(t) })),
    ...c.borderRunNotes.map((b) => ({ id: `border-run:${b.destination}`, kind: "border-run" as const, country: b.destination, sources: [b.source], row: row(b) })),
  ];
}

/** The rules as committed, before any record. */
const FILE = new Map(rulesOf(structuredClone(CURATED)).map((r) => [r.id, r]));
const LIVE = new Map(rulesOf(CURATED).map((r) => [r.id, r]));

export const curatedRules = (): CuratedRule[] => [...LIVE.values()];
export const curatedRule = (id: string): CuratedRule | undefined => LIVE.get(id);

/** Short stable hash (FNV-1a), the same in the browser and on the server. */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** Changes when anything but the checked date of the committed row changes. */
export function ruleFingerprint(id: string): string {
  const { checked: _c, ...rest } = FILE.get(id)!.row;
  return hash(JSON.stringify(rest));
}

/** The record for a rule, unless the file row was edited after it was made. */
export function recordFor(records: RuleRecords, id: string): RuleRecord | undefined {
  const r = records[id];
  return r && FILE.has(id) && r.base === ruleFingerprint(id) ? r : undefined;
}

const latest = (...days: (string | undefined)[]) => days.filter((d): d is string => !!d).sort().at(-1);

/** Lay the records over CURATED, in place, starting from the committed file each time. */
export function applyRuleRecords(records: RuleRecords): void {
  for (const [id, live] of LIVE) {
    const file = FILE.get(id)!;
    const rec = recordFor(records, id);
    for (const f of EDITABLE[live.kind]) {
      const v = rec?.changes && f in rec.changes ? rec.changes[f] : file.row[f];
      if (v === undefined || (v === null && file.row[f] === undefined)) delete live.row[f];
      else live.row[f] = structuredClone(v);
    }
    live.row.checked = latest(file.row.checked, rec?.checked)!;
  }
}

// ── Age ───────────────────────────────────────────────────────────────

export const daysSince = (day: string, today: string): number => Math.max(0, dayNum(today) - dayNum(day));

export function ageLabel(day: string, today: string): string {
  const n = daysSince(day, today);
  return n === 0 ? "today" : n === 1 ? "1 day ago" : `${n} days ago`;
}

export interface RuleStatus {
  id: string;
  kind: RuleKind;
  label: string;
  sources: SourceRef[];
  /** The day the rule was last confirmed against its source. */
  checked: string;
  ageDays: number;
  /** An ended rule is kept for past days and is not read again. */
  ended: boolean;
  due: boolean;
  overdue: boolean;
  /** Set when the last attempt could not read the source. */
  failed: { on: string; reason: string } | null;
  /** Set when an accepted change is laid over the file. */
  changedOn: string | null;
  /** The year its amount is for, when that year is over. */
  staleYear: number | null;
}

const KIND_LABEL: Record<RuleKind, string> = {
  zone: "area rule",
  regime: "stay limit",
  "nomad-visa": "digital-nomad visa",
  "yellow-fever": "certificate list",
  "tax-test": "tax test",
  "border-run": "border-run note",
};

export function ruleLabel(rule: CuratedRule, data: Pick<VisaData, "countries"> | null): string {
  if (rule.kind === "yellow-fever") return "Yellow fever certificate list";
  const name = rule.country ? countryName(data, rule.country) : String(rule.row.name);
  const { validFrom, validUntil } = rule.row;
  const when = validUntil ? `, until ${validUntil}` : validFrom ? `, from ${validFrom}` : "";
  return `${name}: ${KIND_LABEL[rule.kind]}${when}`;
}

export function ruleStatus(rule: CuratedRule, records: RuleRecords, today: string, data: Pick<VisaData, "countries"> | null): RuleStatus {
  const rec = recordFor(records, rule.id);
  const file = FILE.get(rule.id)!;
  const checked = latest(file.row.checked, rec?.checked)!;
  const read = latest(checked, rec?.lastRead)!;
  const failed = rec?.failed && rec.failed.on >= read ? rec.failed : null;
  const until = rule.row.validUntil as string | undefined;
  const ended = !!until && until < today;
  const year = (rule.row.incomeMonthly as { year?: number } | null | undefined)?.year;
  const staleYear = year !== undefined && year < Number(today.slice(0, 4)) ? year : null;
  // An amount for a year that is over is read again at once, not a month later.
  const wanted = daysSince(read, today) >= RECHECK_DAYS || (staleYear !== null && read.slice(0, 4) < today.slice(0, 4));
  return {
    id: rule.id,
    kind: rule.kind,
    label: ruleLabel(rule, data),
    sources: rule.sources,
    checked,
    ageDays: daysSince(checked, today),
    ended,
    due: !ended && wanted && !(failed && daysSince(failed.on, today) < RETRY_DAYS),
    overdue: !ended && daysSince(read, today) > OVERDUE_DAYS,
    failed,
    changedOn: rec?.changes ? (rec.changedOn ?? null) : null,
    staleYear,
  };
}

export const ruleStatuses = (records: RuleRecords, today: string, data: Pick<VisaData, "countries"> | null): RuleStatus[] =>
  curatedRules().map((r) => ruleStatus(r, records, today, data));

// ── Differences ───────────────────────────────────────────────────────

export interface RuleChange {
  field: string;
  from: unknown;
  to: unknown;
}

/** What a check found that the rule does not say: part of a Proposal (ADR 0015). */
export interface RuleFinding {
  ruleId: string;
  label: string;
  /** The file row it was compared with. */
  base: string;
  key: string;
  /** The day the source was read. */
  readOn: string;
  url: string;
  /** The text found, word for word. */
  quote: string;
  /** What differs, in a sentence, written by the model. */
  summary: string;
  changes: RuleChange[];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The proposed values that really differ from the rule in force. */
export function changesAgainst(rule: CuratedRule, proposed: Record<string, unknown>): RuleChange[] {
  return EDITABLE[rule.kind].filter((f) => f in proposed && !same(rule.row[f], proposed[f])).map((field) => ({ field, from: rule.row[field] ?? null, to: proposed[field] }));
}

/**
 * Identity of a difference, so next month's reading of the same page is recognised: by its
 * figures and dates when it has any, else by the text found (a model words a note differently
 * each time).
 */
export function findingKey(ruleId: string, changes: RuleChange[], quote: string): string {
  const hard = changes.filter((c) => !PROSE.has(c.field)).map((c) => [c.field, c.to]);
  return hash(JSON.stringify([ruleId, hard.length ? hard : quote.toLowerCase().replace(/\s+/g, " ").trim()]));
}

const FIELD_LABEL: Record<string, string> = {
  days: "Days",
  windowDays: "Window, days",
  landEntriesPerYear: "Land entries a year",
  validFrom: "From",
  validUntil: "Until",
  extension: "Extension",
  note: "Note",
  duration: "Duration",
  income: "Income",
  incomeMonthly: "Income a month",
  threshold: "Days for residency",
  atLeast: "Counts from the day itself",
};
export const fieldLabel = (f: string): string => FIELD_LABEL[f] ?? f;

export function valueLabel(v: unknown): string {
  if (v === null || v === undefined) return "none";
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (typeof v !== "object") return String(v);
  const o = v as { amount?: number; currency?: string; year?: number; days?: number; times?: number };
  if (o.amount !== undefined) return `${o.amount} ${o.currency} (${o.year})`;
  if (o.times !== undefined) return `${o.days} days, ${o.times} time${o.times === 1 ? "" : "s"}`;
  return JSON.stringify(v);
}
