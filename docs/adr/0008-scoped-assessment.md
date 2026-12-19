# 0008 — Assess one evidence set at a time

Accepted for Sprint 2.3, refs #28, #7 and ADR 0007.

## Decision

An assessment request covers one selected mention and 1–12 explicitly
confirmed hard conditions or preferences. The browser resolves identity
decisions into candidates and dispatches at most two independent requests
at once. Unknown questions stay in the browser. Users may compare up to
four candidates. No rule removes a candidate or ranks people.

The server retrieves the public version and verifies the content hash,
title and evidence. It reconstructs recognized table rows and compares
the exact column spans. A table cannot be submitted as prose. Prose
requires explicit user review of attribution, exact excerpt verification,
bounded scope and same-line checks for positions. The local service cannot
authenticate a user's attestation or establish semantic entailment.
The server records a fingerprint of each emitted public prose span set
under the ignored capture directory. A fingerprint covers the immutable
version, kind and labeled offsets, never user decisions or goals.
Replaying a widened scope, even with real quotes, fails. If these local
receipts are cleared or predate this feature, resolve the source again.

The configured model sees only named quotations from this mention and
confirmed conditions needing interpretation. The model cites keys from
that set. The application resolves references back to the original offsets,
rejects nonexistent or duplicate citations, and requires two distinct
excerpts for a conflict. Two labels at the same version and offsets count
only once. Old checkpoints referring to one identical span under two
labels can restore that span once. Source comparison remains separate.

Scoped year and visitor checks use only relevant named fields. Conditions
with several possible summers require interpretation of the whole condition.
No single-year rule may reject them. If a model infers permission or a
prohibition from silence, preserve uncertainty. An unrelated subject cannot
establish a stated preference. These language checks are conservative
heuristics with limited cross-language coverage. Model failure
keeps those warnings and leaves the other judgments unknown. Timeout or
cancellation does not guarantee a refund or upstream cancellation.

## Identity, conflicts and recovery

A user-confirmed group retains a result for each original mention. On a
condition, contradictory answers or a cited conflict surface as conflict.
Any other incomplete or unknown member keeps the combined answer unknown.
Users can inspect all reasons and navigate to the exact excerpts. Agreement
is provisional and does not prove eligibility.

Checkpoints record selection, conditions, member results and evidence. An
interrupted browser request never resumes automatically. An explicit retry
keeps completed answers for unchanged inputs and resends only missing or
invalid conditions within a partial answer. Conditions and selection are
compared to the previous run. Changing the grouping or revoking relevant
evidence review invalidates the dependent results.

## Alternatives and limits

Reusing the whole-source assessment would let one position inherit another's
requirements. Concatenating sources before assessment would obscure the
provenance of conflicting judgments. Per-mention calls cost more for grouped
opportunities, but bound the data exposed to each call and allow independent
retries. The current guardrails cover selected high-risk language only.
Relevance, source authority and the applicability of general notices still
require review.
