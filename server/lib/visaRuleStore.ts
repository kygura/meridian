// Rule Records (ADR 0029): one "visa-rules.json" document in the shared store with what the
// monthly check found for each curated visa rule. Everything that reads the curated rules on the
// server calls loadRuleRecords() first, so checked dates and accepted changes are in force.

import { createJsonStore } from "./jsonStore.js";
import { applyRuleRecords, type RuleRecords } from "../../src/lib/visa/ruleChecks.js";

export interface VisaRulesDoc {
  version: 1;
  rules: RuleRecords;
  /** The last time the routine was started for this check. */
  lastFire?: { on: string; error?: string };
}

const store = createJsonStore<VisaRulesDoc>("visa-rules.json", () => ({ version: 1, rules: {} }));

export async function readVisaRulesDoc(): Promise<VisaRulesDoc> {
  const d = await store.read();
  applyRuleRecords(d.rules);
  return d;
}

export async function loadRuleRecords(): Promise<RuleRecords> {
  return (await readVisaRulesDoc()).rules;
}

export async function updateVisaRulesDoc<T>(fn: (d: VisaRulesDoc) => T): Promise<T> {
  return store.update((d) => {
    const out = fn(d);
    applyRuleRecords(d.rules);
    return out;
  });
}
