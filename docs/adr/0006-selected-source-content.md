# 0006 — Retrieve full text only for selected sources

Status: accepted for the Phase 1 selected-source acquisition slice; live validation was pending at decision time.

## Context

Search highlights are useful for discovery but are not sufficient for claim extraction or exact evidence anchoring. Fetching full text for every search result is wasteful and may increase cost and unnecessary content processing.

## Decision

- Add a separate `ContentProvider` interface and Exa Contents API adapter using the official `exa-js` SDK.
- Retrieve content only for explicitly selected URLs, up to five per request.
- Require HTTPS URLs, bound content to 1,000–24,000 characters (default 16,000), and apply a 20-second request timeout.
- Request Exa text with `livecrawl: "preferred"` for selected sources.
- Preserve provider request ID, cost, URL, title, provider-reported publication date, author, text length and URLs not returned. A shared SourceVersion builder creates deterministic content hashes and records whether the text came from direct HTTP or provider extraction.
- Do not treat provider-reported publication dates as verified facts. Do not treat retrieved text as an Evidence record until it is versioned and exact offsets are checked.
- Keep search and content retrieval separate so the system does not fetch every candidate.

## Limitations at decision time

The first checks used deterministic fixtures. The provider returns extracted text, which may omit parts of the original page. See the [subsequent live probes](../experiments/search-planning-benchmark.md) for measured coverage.

## Phase 1 integration

- POST /api/sources/analyze-batch accepts one to five unique user-selected HTTPS
  URLs. It retrieves them in one provider call, preserves per-URL omissions and
  failures, persists each returned immutable SourceVersion before extraction,
  and runs at most two model extractions concurrently.
- A model extraction failure does not remove the saved snapshot. The source can
  be loaded from the local source store and analyzed again later.
- The Sources panel exposes explicit checkboxes and an explicit batch action;
  nothing is fetched merely because search results are displayed.
- Tests cover URL bounds, duplicate rejection, provider omissions/failures,
  persistence, partial extraction failures and concurrency limits.
- This decision initially covered the local flow. The [trial service](../operations/trial.md) has a separate authentication and quota boundary.
