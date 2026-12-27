import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { decideProposal, listProposals } from "./replan";
import { updateSolverDoc } from "./solverStore";
import { getVisaData } from "./visaData";
import { checkGroup, pageText } from "./visaRuleReader";
import { listRules, recordChecks } from "./visaRules";
import { runVisaRulesJob } from "./visaRulesJob";
import { loadRuleRecords, updateVisaRulesDoc } from "./visaRuleStore";
import { CURATED } from "../../src/lib/visa/data";
import { entryRule } from "../../src/lib/visa/rules";
import { applyRuleRecords, curatedRule } from "../../src/lib/visa/ruleChecks";

const TH = "regime:th-exempt-2026";
const URL_TH = curatedRule(TH)!.sources[0].url;
const FILE_DATE = curatedRule(TH)!.row.checked;
const at = (day: string) => new Date(`${day}T06:00:00Z`);
const QUOTE = "You can stay for up to 60 days without a visa.";
const changed = (days = 60, quote = QUOTE) => ({ id: TH, outcome: "changed", url: URL_TH, quote, summary: "The page now gives another number of days.", changes: { days } });
const same = { id: TH, outcome: "same", url: URL_TH, quote: "up to 30 days without a visa" };
const rule = async (day: string, id = TH) => (await listRules(day)).find((r) => r.id === id)!;
const thaiDays = () => entryRule(getVisaData()!, ["US"], "TH", "2027-03-01").limit;

let TMP: string;
const sent: { kind: string; title: string; body?: string; dedupeKey: string }[] = [];
const notify = async (n: (typeof sent)[number]) => void sent.push(n);
const record = (results: unknown[], day: string) => recordChecks(results, { now: at(day), notify: notify as never });

beforeEach(() => {
  TMP = mkdtempSync(join(tmpdir(), "meridian-visa-rules-"));
  process.env.DATA_DIR = TMP;
  sent.length = 0;
});
afterEach(() => {
  rmSync(TMP, { recursive: true, force: true });
  delete process.env.DATA_DIR;
  applyRuleRecords({});
});

describe("rule ages", () => {
  it("lists every sourced rule once, with its age", async () => {
    const rules = await listRules("2026-12-27");
    expect(new Set(rules.map((r) => r.id)).size).toBe(rules.length);
    expect(rules).toHaveLength(CURATED.zones.length + CURATED.regimes.length + CURATED.nomadVisas.length + CURATED.taxRules.length + CURATED.borderRunNotes.length + 1);
    expect((await rule("2026-12-27")).ageDays).toBe(47);
  });
  it("is due after 30 days and overdue after 45; an ended rule is neither", async () => {
    expect(await rule("2026-12-09")).toMatchObject({ due: false, overdue: false });
    expect(await rule("2026-12-10")).toMatchObject({ due: true, overdue: false });
    expect(await rule("2026-12-26")).toMatchObject({ due: true, overdue: true });
    expect(await rule("2026-12-26", "regime:th-exempt-before")).toMatchObject({ ended: true, due: false, overdue: false });
  });
  it("reads an amount again as soon as its year is over", async () => {
    const id = "nomad-visa:ES";
    await record([{ id, outcome: "same", url: curatedRule(id)!.sources[0].url, quote: "200% of the minimum wage" }], "2026-12-28");
    expect(await rule("2026-12-31", id)).toMatchObject({ due: false, staleYear: null });
    expect(await rule("2027-01-01", id)).toMatchObject({ due: true, staleYear: 2026 });
  });
});

describe("recording a check", () => {
  it("with no news moves only the checked date", async () => {
    const before = structuredClone(curatedRule(TH)!.row);
    expect((await record([same], "2026-12-27")).confirmed).toEqual([TH]);
    expect(curatedRule(TH)!.row).toEqual({ ...before, checked: "2026-12-27" });
    expect(await listProposals("2026-12-27")).toEqual([]);
    expect(sent).toEqual([]);
    expect(entryRule(getVisaData()!, ["US"], "TH", "2027-03-01").sources[0].checked).toBe("2026-12-27");
  });
  it("keeps the old date when the source can't be read, and says why", async () => {
    await record([{ id: TH, outcome: "unreadable", reason: "the page answered 403" }], "2026-12-27");
    expect(await rule("2026-12-28")).toMatchObject({ checked: FILE_DATE, due: false, overdue: true, failed: { on: "2026-12-27", reason: "the page answered 403" } });
    expect((await rule("2027-01-03")).due).toBe(true);
    await record([same], "2027-01-03");
    expect((await rule("2027-01-03")).failed).toBeNull();
  });
  it("queues a difference with its source and text, and leaves the rule alone", async () => {
    expect((await record([changed()], "2026-12-27")).raised).toEqual([TH]);
    const [p] = await listProposals("2026-12-27");
    expect(p).toMatchObject({ status: "open", planB: null, rule: { ruleId: TH, url: URL_TH, quote: QUOTE, readOn: "2026-12-27", changes: [{ field: "days", from: 30, to: 60 }] } });
    expect(thaiDays()).toEqual({ kind: "per-entry", days: 30 });
    expect(await rule("2026-12-27")).toMatchObject({ checked: FILE_DATE, overdue: false });
    expect(sent.map((n) => n.kind)).toEqual(["visa-rule"]);
    // The same text next month is not raised again; a different value replaces it.
    expect((await record([changed(60, "Stay up to 60 days, visa free.")], "2027-01-27")).known).toEqual([TH]);
    expect((await record([changed(45)], "2027-01-28")).raised).toEqual([TH]);
    expect((await listProposals("2027-01-28")).map((x) => x.status)).toEqual(["open", "superseded"]);
    // The source agrees again: nothing is left to decide.
    await record([same], "2027-01-29");
    expect((await listProposals("2027-01-29")).map((x) => x.status)).toEqual(["superseded", "superseded"]);
  });
  it("rejects what does not fit and keeps the rest", async () => {
    const r = await record(
      [
        { ...same, id: "regime:nope" },
        { ...changed(), id: "regime:vn-exempt", url: "https://example.com/visa" },
        { ...changed(), changes: { days: "sixty" } },
        { ...changed(), changes: { destination: "FR" } },
        { ...changed(30) },
        { id: "zone:schengen", outcome: "changed", url: CURATED.zones[0].sources[0].url, quote: "Cyprus joined the area", summary: "A new member.", changes: { days: 91 } },
        { id: "regime:ge-year", outcome: "unreadable", reason: "timed out" },
      ],
      "2026-12-27"
    );
    expect(r.rejected).toHaveLength(6);
    expect(r.unreadable).toEqual(["regime:ge-year"]);
    expect(Object.keys(await loadRuleRecords())).toEqual(["regime:ge-year"]);
  });
});

describe("the owner's decision", () => {
  const open = async (day: string) => (await listProposals(day)).find((p) => p.status === "open")!;

  it("accept puts the value in force; an edit of the file retires it", async () => {
    await record([changed()], "2026-12-27");
    await decideProposal((await open("2026-12-27")).id, "accept", { now: at("2026-12-29") });
    expect(thaiDays()).toEqual({ kind: "per-entry", days: 60 });
    expect(await rule("2026-12-29")).toMatchObject({ checked: "2026-12-27", changedOn: "2026-12-29" });
    await updateVisaRulesDoc((d) => void (d.rules[TH].base = "another row"));
    expect(thaiDays()).toEqual({ kind: "per-entry", days: 30 });
    expect((await rule("2026-12-29")).checked).toBe(FILE_DATE);
  });
  it("dismiss keeps the rule and does not ask about the same difference again", async () => {
    await record([changed()], "2026-12-27");
    await decideProposal((await open("2026-12-27")).id, "dismiss", { now: at("2026-12-27") });
    expect((await record([changed()], "2027-01-27")).known).toEqual([TH]);
    expect(await open("2027-01-27")).toBeUndefined();
    expect(thaiDays()).toEqual({ kind: "per-entry", days: 30 });
    expect((await rule("2027-01-27")).checked).toBe("2027-01-27");
  });
  it("snooze hides it for the days asked and changes nothing", async () => {
    await record([changed()], "2026-12-27");
    await decideProposal((await open("2026-12-27")).id, "snooze", { days: 7, now: at("2026-12-27") });
    expect(await open("2027-01-02")).toBeUndefined();
    expect(await open("2027-01-03")).toBeDefined();
    expect((await rule("2026-12-27")).checked).toBe(FILE_DATE);
  });
  it("refuses to accept a report-only difference, or one the rule has moved on from", async () => {
    await record([{ id: "zone:schengen", outcome: "changed", url: CURATED.zones[0].sources[0].url, quote: "Cyprus joined the area", summary: "A new member." }], "2026-12-27");
    expect(await decideProposal((await open("2026-12-27")).id, "accept")).toMatchObject({ error: "no_change" });
    await updateSolverDoc((d) => void (d.proposals = []));
    await record([changed()], "2026-12-27");
    await updateSolverDoc((d) => void (d.proposals[0].rule!.base = "older row"));
    expect(await decideProposal((await open("2026-12-27")).id, "accept")).toMatchObject({ error: "stale" });
    expect((await open("2026-12-27")).status).toBe("open");
  });
});

describe("the daily job", () => {
  const routine = { VISA_ROUTINE_FIRE_URL: "https://routine.test/fire", VISA_ROUTINE_TOKEN: "t" };
  const run = (day: string, env: Record<string, string>, extra: object = {}) => runVisaRulesJob({ now: at(day), env, notify: notify as never, ...extra });

  it("does nothing until a rule is due, then starts the routine once a week at most", async () => {
    const fetchFn = vi.fn(async () => new Response("{}"));
    expect(await run("2026-12-01", routine, { fetch: fetchFn })).toMatchObject({ due: 0, overdue: 0 });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(await run("2026-12-10", routine, { fetch: fetchFn })).toMatchObject({ fired: true });
    expect(await run("2026-12-11", routine, { fetch: fetchFn })).toMatchObject({ waiting: "routine started on 2026-12-10" });
    expect(await run("2026-12-17", routine, { fetch: fetchFn })).toMatchObject({ fired: true });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
  it("tries again the next day when the trigger fails", async () => {
    const fetchFn = vi.fn(async () => new Response("no", { status: 500 }));
    expect((await run("2026-12-10", routine, { fetch: fetchFn })).error).toMatch(/500/);
    await run("2026-12-11", routine, { fetch: fetchFn });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
  it("warns when overdue, says what is missing, and never uses a key it was not told to use", async () => {
    const check = vi.fn();
    const out = await run("2026-12-27", { ANTHROPIC_API_KEY: "k" }, { check });
    expect(out.waiting).toMatch(/not connected/);
    expect(check).not.toHaveBeenCalled();
    expect(sent[0]).toMatchObject({ kind: "visa-rules-overdue", dedupeKey: "visa-rules-overdue:2026-12" });
  });
});

describe("the API reader", () => {
  const filler = "Entry rules for visitors. ".repeat(30);
  const page = (text: string, init?: ResponseInit) => (async () => new Response(`<html><head><title>x</title></head><body><p>${filler}</p><p>${text}</p></body></html>`, { headers: { "content-type": "text/html" }, ...init })) as unknown as typeof fetch;
  const client = (results: unknown[]) => ({ messages: { create: vi.fn(async () => ({ stop_reason: "tool_use", content: [{ type: "tool_use", name: "record_checks", input: { results } }] })) } });
  const th = async () => [await rule("2026-12-27")];

  it("reads text out of a page", () => {
    expect(pageText("<style>p{}</style><p>Up&nbsp;to <b>30</b> days&#39; stay</p><script>1</script><p>&pound;5</p>")).toBe("Up to 30 days' stay\n£5");
  });
  it("keeps an answer whose quote is on the page", async () => {
    const [r] = await checkGroup(await th(), { fetch: page("You can stay for up to <b>60 days</b> without a visa."), client: client([{ id: TH, outcome: "changed", quote: QUOTE, summary: "60 days now", changes: { days: 60 } }]) as never });
    expect(r).toMatchObject({ outcome: "changed", url: URL_TH, changes: { days: 60 } });
    expect((await record([r], "2026-12-27")).raised).toEqual([TH]);
  });
  it("treats an invented quote, a missing answer, an error page and an empty page as unreadable", async () => {
    const made = client([{ id: TH, outcome: "same", quote: "a sentence nobody wrote there" }]);
    expect((await checkGroup(await th(), { fetch: page("30 days."), client: made as never }))[0]).toMatchObject({ outcome: "unreadable", reason: expect.stringMatching(/not on the page/) });
    expect((await checkGroup(await th(), { fetch: page("30 days."), client: client([]) as never }))[0].outcome).toBe("unreadable");
    const unused = client([]);
    expect((await checkGroup(await th(), { fetch: page("", { status: 403 }), client: unused as never }))[0]).toMatchObject({ outcome: "unreadable", reason: expect.stringMatching(/403/) });
    const empty = (async () => new Response("", { status: 202, headers: { "content-type": "text/html" } })) as unknown as typeof fetch;
    expect((await checkGroup(await th(), { fetch: empty, client: unused as never }))[0].outcome).toBe("unreadable");
    expect(unused.messages.create).not.toHaveBeenCalled();
  });
});
