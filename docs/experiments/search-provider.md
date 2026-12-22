# Phase 0 — search provider evaluation

## Candidate comparison (checked 2026-12-17)

| Provider | Relevant capability | Initial assessment |
|---|---|---|
| Exa | Semantic/auto search, domain and publication-date filters, result highlights, typed official JS SDK | First adapter candidate. Integrated highlights help avoid a custom search-to-snippet pipeline. |
| Tavily | LLM-oriented search, extract/crawl APIs, free monthly credits and student offer | Strong low-cost alternative; compare on Chinese official-source recall. |
| Brave Search API | Independent index, locale/language filters, LLM Context endpoint | Useful coverage baseline/fallback; API billing requires account setup. |
| Firecrawl | Search, scrape, crawl and map APIs | More relevant as a content acquisition/crawling option than the first discovery index. |

Official references:
- Exa [Search API](https://docs.exa.ai/reference/search), [JavaScript SDK](https://github.com/exa-labs/exa-js), [pricing](https://exa.ai/pricing), [education grants](https://exa.ai/education).
- Tavily [Search API](https://docs.tavily.com/documentation/api-reference/endpoint/search), [pricing](https://www.tavily.com/pricing).
- Brave [Search API](https://brave.com/search/api/).
- Firecrawl [pricing](https://www.firecrawl.dev/pricing).

The candidate table reflects the dated review. Check the provider's current terms before budgeting.

The [search decision](../adr/0004-search-provider.md) explains the adapter choice. The [implementation](../../src/search/exa-provider.ts) owns request options and response mapping.

## Local use

Check the [local search configuration](../operations/development.md#按需启用服务) and authorization, then run the [search probe](../../experiments/search-provider/exa-smoke.ts).

```sh
bun run experiment:exa-search
```

The probe prints provider metadata and source highlights for the specified fixtures.

## Evidence at the initial evaluation

- The ChatGPT-connected Exa search integration found official USTC 2027 research/training pages with Chinese queries. This is a useful index-quality signal, not a local project API test.
- The first local adapter checks used deterministic fixtures. See the [subsequent live benchmark](search-planning-benchmark.md) for the authorized search and content probes.
- The [adapter tests](../../tests/search-provider.test.ts) validate mapping, filtering, cancellation and metadata. They do not measure recall, ranking quality, freshness or primary-source coverage.

## Evaluation before production selection

Run identical frozen queries across providers and domains. Record Recall@k, primary-source rate, source diversity, duplicate rate, freshness, useful highlight rate, latency and actual cost. Adjudicate relevant sources independently. Keep at least one held-out task set. Do not block the vertical slice if no provider is clearly superior; use the best available one behind the interface and expose uncertainty.


## Privacy boundary

Send only the minimum non-sensitive query needed for public-web discovery. Do not send names, email addresses, account identifiers, private source text or login-state content to a search API. User constraints that are sensitive should be applied locally after retrieval where possible. Provider API keys remain server-side. The adapter does not send Exa user identifiers or store user queries.


## Selected-source content retrieval

The [content probe](../../experiments/search-provider/exa-content-smoke.ts) calls the configured provider for selected public pages.

```sh
bun run experiment:exa-content
```

The first test used deterministic fixtures. The provider returned extracted
text, which can omit content from the original page. The [capture builder](../../src/acquisition.ts)
distinguishes provider extraction from direct HTTP retrieval. The [batch handler](../../src/server/source-analysis-batch.ts)
persists each version before model extraction, so an extraction failure
leaves the saved version available for review. See [ADR 0006](../adr/0006-selected-source-content.md)
for the scope decision and the [live verification](live-vertical-slice.md) for later results.

## Semantic query planning (Phase 1)

The initial model probe returned HTTP 401 with a placeholder credential.
The [paired benchmark](search-planning-benchmark.md) records the later live
run and manual evaluation criteria. See [query planning and merging](../../src/server/search-discovery.ts)
for the current implementation and [local setup](../operations/development.md)
for the service configuration.
