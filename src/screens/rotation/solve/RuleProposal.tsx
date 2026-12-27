// A visa-rule difference in the re-plan queue (ADR 0029): the text found at the source, and the
// suggested values beside the ones in force.

import { SourceLink } from "../../visa/VisaParts";
import { fieldLabel, valueLabel, type RuleFinding } from "../../../lib/visa/ruleChecks";

export function RuleProposal({ f }: { f: RuleFinding }) {
  return (
    <>
      <p className="rotation-p">{f.summary}</p>
      <blockquote className="replan-quote">{f.quote}</blockquote>
      <SourceLink title={`Found at ${new URL(f.url).hostname}`} url={f.url} checked={f.readOn} />
      {f.changes.length ? (
        <dl className="replan-rule" aria-label="Suggested change">
          {f.changes.map((c) => (
            <div key={c.field}>
              <dt>{fieldLabel(c.field)}</dt>
              <dd>
                <span className="rotation-muted">Now:</span> {valueLabel(c.from)}
              </dd>
              <dd>
                <span className="rotation-muted">Suggested:</span> {valueLabel(c.to)}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="rotation-fine">Meridian can't set this one itself. If the source is right, edit the rule in data/visa-curated.json.</p>
      )}
    </>
  );
}
