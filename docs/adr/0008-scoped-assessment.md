# 0008 — Assess one evidence set at a time

Accepted for Sprint 2.3, refs #28, #7 and [ADR 0007](0007-opportunity-evidence.md).

## Decision

Each request covers one selected mention and the user's confirmed conditions.
Unresolved questions stay in the browser. The browser groups mentions only
after identity review and bounds concurrent requests. No rule removes a
candidate or ranks people. The [assessment contract](../../src/opportunity-assessment.ts)
and [workspace](../../src/useOpportunityAssessment.ts) define the active limits.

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

[Decision 0009](0009-semantic-assessment.md) replaces language heuristics.
The model interprets time roles, applicability and evidential support.
The application checks the returned structure and citations. A provider
failure preserves any reusable prior judgments and leaves gaps unresolved.
Timeout or cancellation does not guarantee a refund or upstream cancellation.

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
retries. Consistency checks cannot establish semantic entailment.
Relevance, source authority and the applicability of general notices still
require review.
