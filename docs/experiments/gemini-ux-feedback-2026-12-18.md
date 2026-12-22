# Gemini browser-test feedback and remediation — 2026-12-18

This is a historical review. Its fixes and gaps describe the reviewed build. See the [user guide](../guide.md) for current actions and [ADR 0009](../adr/0009-semantic-assessment.md) for the later semantic assessment policy.

## Test scope

A simulated USTC computer-science undergraduate (sophomore, 2029 cohort) used the browser UI to search for 2027 summer AI/ML/data-science research opportunities. The run covered task creation, confirmation of 12 requirements, two discovery rounds, seven immutable source snapshots, comparison, workspace save and JSON export.

This is an AI-operated UX test, not a human-student usability study. Search relevance, source authority and actual eligibility still require human adjudication.

## Product findings

The highest-risk findings were:

1. A 2026 summer notice was left as unknown against a hard 2027 summer requirement, without a visible historical-period warning.
2. FuSEP 2027 appeared to match a local undergraduate profile despite text referring to international participants, passport data and visa application prerequisites.
3. Confirmed requirements were not passed into direct Exa search as relevance context.
4. A follow-up search replaced the previous candidate list, making prior results appear lost.
5. The primary composer exposed a local fake assistant reply instead of a real task action.
6. Extracted claims were too generic and missed decision-relevant eligibility, topic, dates, supervision and application details.
7. Saved source snapshots had no obvious reader/quote-navigation path; comparison URLs were plain text.
8. Unsupported HTTP sources silently lacked a full-text selection control.
9. The local-source browser listed only the optional pilot corpus, not snapshots saved by live discovery.
10. Closing comparison/source dialogs could discard the mobile source drawer state.

The user did not find a currently advertised opportunity that satisfied every hard constraint. The 2026 notices remain historical references; international/visiting programs are not assumed to be open to local students.

## Implemented remediation

### Decision-safety guardrails

- Detect explicit summer-year conflicts between a confirmed requirement and source text. A hard 2027 requirement versus an explicit 2026 summer notice becomes violated with exact source offsets and a historical-reference explanation.
- Detect high-signal international/visitor/passport/visa prerequisites when the user requires a local Chinese/USTC undergraduate profile. The affected assessment is downgraded to unknown, with exact quotes and an explicit request to verify eligibility with the organizer. This is a warning, not a claim that the student is definitely ineligible.
- Compute deterministic warnings before model assessment. If the model is unavailable, return those warnings with modelStatus unavailable; other criteria remain unknown. Cancellation still propagates normally.
- Make source URLs clickable in the comparison matrix and allow every cited quote to open the saved snapshot at its exact offset.

### Search and task behavior

- Show an explicit confirmation dialog before sending the task description and confirmed requirements to the external search service. Unconfirmed requirements are excluded.
- Pass confirmed hard constraints and preferences through Exa's supported objective field. AI query expansion remains disabled; the original query and result budget are preserved.
- Merge follow-up discovery results by canonical URL instead of replacing earlier candidates. Cumulative query metadata and costs are retained.
- Replace the fake local chat response: Enter starts a real information task on the welcome screen, and in an active task it opens the confirmed follow-up search flow.
- Explain why HTTP-only URLs cannot be selected for HTTPS full-text acquisition.

### Evidence and snapshot UX

- Pass confirmed requirements to extraction and prioritize eligibility, participant scope, year/date, topic, supervision, fees, application route and workload.
- Raise the claim budget when confirmed requirements are supplied; preserve exact source offsets.
- Add a snapshot reader and quote-location action from both extraction and comparison evidence.
- List snapshots from the active workspace store as well as the optional pilot corpus.
- Clean residual HTML superscript/subscript and common entities in newly acquired Exa text. Existing immutable snapshots are not rewritten.
- Keep the mobile source drawer open while comparison/source dialogs are opened and closed.

### Workspace settings

The settings panel now explains the current search behavior and why query expansion remains opt-in. It does not offer a switch that would silently reverse the previous Benchmark decision.

## Live re-analysis of the seven saved snapshots

The saved snapshots were re-analyzed against six representative confirmed criteria: 2027 summer timing, local undergraduate eligibility, AI/ML/data-science topic, supervision, no participation fee and institution scope.

- Five snapshots completed targeted extraction on the first pass, yielding 19–20 evidence-attached claims each.
- The FuSEP extraction initially returned HTTP 502, then succeeded on one retry with 20 claims, including the 2027 dates, undergraduate eligibility, two-years-of-study prerequisite, supervisor/application route, waived tuition/registration/housing and fellowship conditions.
- The 2026 USTC notice yielded 16 targeted claims. Its comparison model call returned HTTP 502, but the deterministic guardrail still returned HTTP 200 with modelStatus unavailable, a historical-period warning and a violated result for the 2027 timing requirement.
- FuSEP comparison returned HTTP 200 with modelStatus unavailable, an eligibility-scope warning citing international participants, Passport Data Page and Visa Application, and an unknown result for local-student eligibility.
- Re-analysis used existing snapshots only: zero new Exa search calls and zero new Exa contents calls. Model credits are not exposed by the provider and were not measured.

The FuSEP retry demonstrates the new extraction focus; the remaining HTTP 502s exposed a dependency on model availability. The later policy distinguishes missing judgments from verified results retained during an outage.

## Automated verification

The regression suite at the time covered year conflicts, identity-scope warnings, model-unavailable fallback, confirmed-requirement propagation, Exa objective context, multi-round result merging, snapshot browsing and quote navigation, unsupported HTTP links, and mobile drawer continuity.

## Gaps observed in the reviewed build

- Natural-language conversational answers and final research-brief generation are not yet a complete real workflow; the composer now routes honestly to task/search actions rather than fabricating a reply.
- Multi-source opportunity entity resolution and cross-document conflict aggregation remain incomplete.
- The Artifacts tab templates remain prototypes; student-readable Markdown/PDF report generation is still needed.
- Requirement inline editing/reclassification and undo remain product polish work.
- Persistent server-side task lifecycle, authentication and multi-user data isolation remain release requirements.
- The search results and extracted claims still need human relevance, freshness, authority and semantic-entailment review. A quote match proves text location, not that a claim is true or current.
