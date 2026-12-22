# 0009 — Integrate model interpretation with verifiable evidence

Accepted for Sprint 2.5, refs #33, #28 and #29. Updates the interpretation
and evidence selection portions of [0007](0007-opportunity-evidence.md) and
[0008](0008-scoped-assessment.md). The [integration decision](0001-foundation.md#集成优先) explains the choice to reuse existing tools.

## Context and audit

A clause that mentions two groups can grant a different right to each.
A second date may describe the applicant. A caveat may describe an
unrelated exception. Code that guessed meaning from tokens produced
incorrect decisions even when all quotes were exact.

| Area | Decision |
| --- | --- |
| Proposed `condition-support.ts` and `word-spans.ts` | Withdraw the word lists, segmenter, synonym mapping, clause polarity checks and enumeration expansion. They encoded the evaluation language in the product. |
| `participation.ts`, `opportunities.ts` | Keep literal version-label checks and numeric year interval consistency as conservative identity vetoes. Compare the short label and the actual participation label independently. Never use these numbers to judge a requirement. Opaque labels can require separate treatment even when equivalent. |
| `opportunity-evidence.ts`, `ai/opportunities.ts` | The model selects complete applicable excerpts, including governing qualifiers. Remove automatic list extension, material dictionaries and interpretation of negated headings. Code checks unique bounded spans. The user confirms prose attribution. |
| `opportunity-table.ts` | Keep the existing narrow table adapter. Exact header names, placeholders and whole-cell count shapes serve layout validation. A suspicious column is withheld, never repaired by inference. |
| `comparison.ts` and scoped assessment | Remove interpretation of raw dates, actor identity, institutional affiliation, permission, background, year of study and reason wording. Use one shared semantic contract and two independent evidence boundaries. |

## Decision

Use the existing Vercel AI SDK JSON mode and Zod validation from
[0002](0002-ai-runtime.md). Each assessment sends only confirmed conditions
to one model call per selected source or opportunity member. The former
receives a bounded public snapshot, the latter only the reviewed title and
field excerpts. No general language engine, new service or automatic search.

For each condition the model proposes a status, evidence relation,
applicability, optional time or scope concern, explanation and citations.
It interprets the full condition across languages, including exceptions,
alternatives and uncertainty. The program checks allowed fields, version,
exact excerpt, uniqueness and consistency of the supplied enums. A definite
judgment requires an applicable relation consistent with the proposed
status. A negative result also needs an explicit counterevidence pair. The
condition excerpt must occur in this exact confirmed requirement and the
opposing excerpt must occur in a cited passage. The model identifies the
kind of incompatibility. A conflict needs two distinct passages. Inconsistent claims
become unknown. Missing or invalid scoped responses remain retryable.
Model reasons are display data. A second field from the same response
is a consistency check, never an independent semantic reviewer.

A cold request without a configured model cannot infer a warning from
prose. The API reports unavailable. Explicitly restored results and
trusted local replay can retain a prior grounded result for the same
inputs. A new client request cannot supply a prior verdict. No new
server-side record of private goals or answers is kept.

## Alternatives

| Method | Reliability and generalization | Latency and cost | Maintenance |
| --- | --- | --- | --- |
| Handwritten language checks | Reproducible on known strings, brittle on unseen semantics | No model wait for intercepted rows | Per-domain exceptions and inconsistent logic |
| Free-form model answer | Broad language coverage, no reliable citation or state contract | One generation | Hard to verify, resume or compare |
| Structured model proposal with evidence gates (selected) | Generalizes across input domains. Can still make a consistent but wrong interpretation | One generation per member, with some extra output tokens. Previously intercepted cases now need a model | One shared contract and scoped adapters |
| Second model for every verdict | May catch mistakes but can share the first model's biases | Up to twice the calls, an extra generation if sequential | More provider and failure handling |

Use independent, pre-labelled holdouts and user verification of important
decisions. Consider another review call only if observed risk and student
benefit justify the added latency and cost. No automatic exclusion.

## Verification

Use the [shared interpretation contract](../../src/semantic-assessment.ts) and [assessment policy](../../src/ai/semantic-assessment.ts) for both evidence scopes. Keep deterministic tests for schema, citation integrity, cancellation,
partial failures and recovery. Exercise prior language cases through the
configured model separately. Follow the [evaluation protocol](../experiments/README.md#验证约定) for unseen cases. Keep original outcomes and report all failures. See the
[Sprint 2.5 validation notes](../experiments/semantic-assessment.md).
A semantic fixture pass does not measure usefulness to students.
