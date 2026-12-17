# Working rules

Read CONTEXT.md for business semantics. Do not infer product scope from a single validation scenario.

- Reuse before reinventing; compare realistic alternatives and maintenance cost. Prefer standard APIs, established SDKs and tools. No new runtime/service without a demonstrated need.
- TypeScript-first, other languages only for demonstrated benefit. Keep core business state independent of models, transport, storage and Agent harnesses.
- Work by vertical slices with an issue and reviewable PR. Do not modify v1 or inherit its compatibility burden.
- Code/schema/tests own API and implementation facts; CONTEXT.md owns domain terminology; ADRs record durable choices and reasons; Issues own tasks; Git/PRs own history. No duplicate status logs or growing done.md.
- Preserve uncertainty, evidence versions and access scope; no fabricated citations or pretend live data. Do not send credentials or private data to unauthorized services. Never commit secrets, personal data, machine-specific paths or private source captures.
- Verify changes with relevant deterministic tests, real cross-domain cases, and browser E2E/visual checks for UI changes. Separate synthetic fixtures from independently verified benchmarks. AI Computer Use is complementary, not a ground-truth oracle.
- Prefer incremental delivery, concurrent independent work, observable cancellation and recovery. Measure first useful result and user benefit, not only throughput.
- Frontend: use actual Gemini/NotebookLM/Drive/Material references, consistent tokens and accessibility; browser screenshots before claiming visual acceptance. Independent brand, no school logos without permission.
- Report failures and unverified claims explicitly. Do not label prototypes as production-ready.
