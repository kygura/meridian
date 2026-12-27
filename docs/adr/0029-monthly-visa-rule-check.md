# The curated visa rules are read again every month; the owner decides on every difference

ADR 0012 gave each hand-written visa rule a source and a checked date, and nothing went back to the sources afterwards. This adds the check.

**Where a rule lives.** `data/visa-curated.json` stays the home of each rule. The server cannot edit a committed file, so a check writes a dated *Rule Record* in the store (`visa-rules.json`): the day the source last agreed, the last failed read, and the changes the owner accepted with their source and quote. `applyRuleRecords` (`src/lib/visa/ruleChecks.ts`) lays the records over the file, on the server wherever visa data is loaded and in the browser from the same answer. A record carries a fingerprint of the row it was made against. Once that row is edited in the file, the record stops applying, so the two can never disagree.

**Who reads.** A claude.ai routine (`docs/routines/visa-rules.md`), started by the daily job `visa-rules` through its API trigger when something is due, at most once a week. The option is `VISA_CHECK_RUNNER=api`: the server fetches the pages itself and asks Claude with its own `ANTHROPIC_API_KEY`. It is a separate switch so that a key set for Ask does not start spending on this. The API reader handles web pages only (no PDF, no page that needs a browser) and drops an answer whose quote is not on the page. On Vercel it reads one page a day, because the function shares 60 seconds with the other jobs.

**When.** A rule is due 30 days after its source was last read. A source that could not be read is tried again after 7 days. A rule with an amount for a year that is over is due at once. A rule past its end date is kept for past days and never read again. After 45 days without a good read the check is overdue: the Days page says so and one Notice a month goes out.

**What happens with an answer.**

| The source | The rule | Checked date | Queue |
|---|---|---|---|
| agrees | unchanged | today | a waiting difference for it is withdrawn |
| differs | unchanged | unchanged | a Proposal with the source, the text found and the suggested values beside the current ones |
| differs as already dismissed | unchanged | today | nothing |
| cannot be read | unchanged | unchanged, and the reason is shown | nothing |

The Proposal sits in the re-plan queue (ADR 0015) with the same accept, dismiss and snooze. A new plan B does not replace it. Accept puts the values in force and dates the rule to the day the page was read; it is refused if the rule changed in between. Dismiss keeps the rule and remembers the difference.

**Report only.** The Schengen members and day counts are constants the solver reads when it loads, and the yellow-fever list is 125 rows. A difference there is shown, but the owner edits the file.

Rejected: a pull request per difference (the owner decides in the app, and a rule would wait on a deploy); writing the store's values back to the file from a job (needs a repository credential on the server); letting the routine search for another source when one fails (the rule would then cite a page nobody checked).
