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

## Integration First — 集成优先

Campus Lumen is a product delivery project. We are in **phase 1, integration
and delivery**. The milestone is students completing the core end-to-end
workflow smoothly and reliably. During this phase, default to integration.
Use the following order of preference.

1. Reuse what is already in the product.
2. Use proven standard libraries, official SDKs, open-source projects, models
   and external services directly.
3. Compose these with thin adapters.
4. Own product-specific business logic, data contracts, interactions and UX.

Check how mature solutions handle a problem first. A focused check is enough.
Defer custom general-purpose parsers, natural-language or matching engines,
agent runtimes, search ranking algorithms, evaluation frameworks and similar
infrastructure. This applies to acquisition, document processing, reasoning,
orchestration, evaluation and UI components.

Consider an exception only if **all four** conditions hold.

- A concrete gap blocks the core user journey.
- Existing mature options have been checked and cannot cover that gap.
- Reasonable composition or a thin adapter cannot resolve it.
- The user has confirmed the scope, cost, benefit and maintenance burden.

**Phase 2, measurement and optimization**, follows a working core journey.
Use real feedback and measured performance, cost and quality to locate
bottlenecks. **Phase 3, selective custom development**, invests only where
there is demonstrated value.

## Semantic judgments

**Use deterministic code to enforce invariants, and use models to interpret semantics. Never turn an evaluation dataset into a hand-written language engine.**

用确定性代码维护系统不变量，用模型理解语义，避免把评测数据集逐渐变成手写的语言理解引擎。

Models interpret meaning, attribution, modality, applicability, negation,
exceptions and entailment across languages. Code enforces provenance, scope,
exact citations, schemas, authorization, task state, recovery and arithmetic
on already structured values. An exact quote never proves a conclusion.
When a case fails, distinguish source quality, scope, model, prompt, context,
contract and program errors before changing the product. Keep evaluation
labels outside production logic and prompts. Report citation integrity,
semantic quality and student benefit separately. Freeze prompts and behavior
before evaluating fresh cross-domain cases.
