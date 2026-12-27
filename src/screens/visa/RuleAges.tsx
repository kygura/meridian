// How old each curated visa rule is, and whether its monthly check is overdue (ADR 0029).

import { useEffect, useState } from "react";
import { Badge, Card, Disclosure, SectionHeader } from "../../ui";
import { getVisaRules } from "../../lib/visaApi";
import { OVERDUE_DAYS, RECHECK_DAYS, ageLabel, type RuleStatus } from "../../lib/visa/ruleChecks";
import { SourceLink } from "./VisaParts";
import "./visa.css";

type Loaded = Awaited<ReturnType<typeof getVisaRules>>;

function RuleRow({ r, today }: { r: RuleStatus; today: string }) {
  return (
    <li>
      <div className="visa-rule-head">
        <strong>{r.label}</strong>
        {r.ended ? <Badge>Ended</Badge> : <Badge tone={r.overdue ? "warning" : "neutral"}>{r.overdue ? "Check overdue" : `Checked ${ageLabel(r.checked, today)}`}</Badge>}
        {r.failed && <Badge tone="warning">Source not read</Badge>}
        {r.staleYear !== null && <Badge tone="warning">{r.staleYear} amount</Badge>}
      </div>
      <span className="visa-source num">
        Last checked {r.checked}, {ageLabel(r.checked, today)}.
        {r.failed ? ` On ${r.failed.on} the source could not be read: ${r.failed.reason}.` : ""}
        {r.changedOn ? ` Changed on ${r.changedOn} when you accepted a difference.` : ""}
      </span>
      {r.sources.map((s) => (
        <SourceLink key={s.url} title={s.title} url={s.url} />
      ))}
    </li>
  );
}

export function RuleAges() {
  const [state, setState] = useState<Loaded | "error" | null>(null);
  useEffect(() => {
    let live = true;
    getVisaRules()
      .then((r) => live && setState(r))
      .catch(() => live && setState("error"));
    return () => {
      live = false;
    };
  }, []);
  if (state === null) return null;
  const heading = (meta?: string) => <SectionHeader id="visa-rules" title="Hand-checked rules" meta={meta} />;
  if (state === "error")
    return (
      <section aria-labelledby="visa-rules">
        {heading()}
        <p className="visa-disclaimer">Couldn't load when the rules were last checked.</p>
      </section>
    );
  const overdue = state.rules.filter((r) => r.overdue);
  const rules = [...state.rules].sort((a, b) => Number(a.ended) - Number(b.ended) || a.checked.localeCompare(b.checked) || a.label.localeCompare(b.label));
  return (
    <section aria-labelledby="visa-rules">
      {heading(overdue.length ? `${overdue.length} overdue` : `${rules.length} rules`)}
      {overdue.length > 0 && (
        <Card padding="sm" className="visa-overdue" role="status">
          {overdue.length} of {rules.length} rules have gone more than {OVERDUE_DAYS} days without a check, so they may be out of date. Open the source before you rely on one.
          {state.runner.missing ? ` The check can't run yet: ${state.runner.missing}.` : ""}
        </Card>
      )}
      <p className="visa-disclaimer">
        Each source is read again every {RECHECK_DAYS} days. If one says something else, it waits for you under <a href="#/rotation">Rotation › Re-plan</a>; no rule changes until you accept.
      </p>
      <Disclosure summary="Every rule and its age">
        <ul className="visa-rules">
          {rules.map((r) => (
            <RuleRow key={r.id} r={r} today={state.today} />
          ))}
        </ul>
      </Disclosure>
    </section>
  );
}
