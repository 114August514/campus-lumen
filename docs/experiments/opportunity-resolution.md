# Opportunity resolution — Sprint 2.1

## Contract

A saved SourceVersion may mention zero, one or several opportunities. The
identity extractor returns provisional mentions with exact offsets into the
selected public snapshots. It does not assess current availability or user
eligibility. Its output must not be treated as a verified inventory.

The current bounded slice accepts one to four explicit version IDs and
analyzes up to 16,000 UTF-16 code units and 12 mentions per source using
two concurrent model requests. Source failures, missing evidence and
truncation are visible. It never fetches new sources or sends credentials
or other workspace state to the model.

Grouping suggestions require exact normalized name, organizer and an
explicit matching period containing a year, as well as matching kind.
Different years and organizers remain separate; unknown cycles and
standing opportunities are not automatically grouped. Matching fields
are evidence of the proposed identity, not a proof that the sources
describe the same opportunity. Only a user-confirmed relation groups
members for the downstream candidate partition; unreviewed or rejected
suggestions remain separate. The browser checkpoint records both the
original proposal and review decision. No global entity registry, semantic
alias resolution, or server-side task persistence is introduced.

## Live saved-snapshot verification

Qwen4-Max through the existing Magpie gateway, four saved public sources
from the Gemini UX scenario, 29.667 seconds total; zero additional Exa
search/content calls.

| Snapshot | Anchored mentions |
| --- | ---: |
| USTC undergraduate research guide | 4 |
| Westlake 2026 summer internship positions | 12 |
| FuSEP 2027 | 1 |
| USTC 2026 summer research notice | 4 |

All four requests completed and 21 candidate mentions had exact anchors;
no unanchored drafts were reported. All were single-source candidates,
so real cross-source identity recall is **not** demonstrated by this run.
The Westlake output reached the mention cap and contains topic bundles,
not a complete independently verified inventory of its positions.
The research guide and USTC notice also yielded generic participation
channels; historical notices and general mechanisms are not current
openings. No semantic correctness score or model-credit cost is claimed.

Synthetic tests independently demonstrate exact identity grouping, year
and organizer separation, rejection of invented quotes, preservation of
source failures, and the distinction between proposed and user-reviewed
groups. Browser tests cover evidence navigation and restoration of a
review from a local checkpoint.

## Next slice

- Opportunity-scoped evidence retrieval from long/multi-position documents
  (including explicit coverage and continuation).
- User-directed cross-source grouping and alias review where exact matching
  has low recall. Keep individual positions and different editions separate.
- Evaluate requirements against the selected opportunity's scoped evidence,
  rather than indiscriminately against whole documents; preserve conflict and
  unknowns. Do not reuse source-level judgments as opportunity-level facts.
- Frontend redesign remains a later sprint, using the existing local
  reference-first design contract and scaffold workflow.
