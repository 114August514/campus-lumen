# Working rules

Read CONTEXT.md for business semantics. Do not infer product scope from a single validation scenario.

- Reuse before reinventing; compare realistic alternatives and maintenance cost. Prefer standard APIs, established SDKs and tools. No new runtime/service without a demonstrated need.
- TypeScript-first, other languages only for demonstrated benefit. Keep core business state independent of models, transport, storage and Agent harnesses.
- Work by vertical slices with an issue and reviewable PR. Do not modify v1 or inherit its compatibility burden.
- Code/schema/tests own API and implementation facts; CONTEXT.md owns domain terminology; ADRs record durable choices and reasons; Issues own tasks; Git/PRs own history. No duplicate status logs or growing done.md.
- Preserve uncertainty, evidence versions and access scope; no fabricated citations or pretend live data. Do not send credentials or private data to unauthorized services. Never commit secrets, personal data, machine-specific paths or private source captures.
- Verify changes with relevant deterministic tests, real cross-domain cases, and browser E2E/visual checks for UI changes. Separate synthetic fixtures from independently verified benchmarks. AI Computer Use is complementary, not a ground-truth oracle.
- Prefer incremental delivery, concurrent independent work, observable cancellation and recovery. Measure first useful result and user benefit, not only throughput.
- Frontend: use actual Gemini/NotebookLM/Drive/Material references, consistent tokens and accessibility; browser screenshots before claiming visual acceptance. Independent brand. Use the unchanged `public/campus-lumen-mark.svg` open compass on the home, navigation, favicon and future presentation materials. No university marks or V1 implementation. See `docs/design/student-journey/design-contract.md`.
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


## End-to-End First

A student should be able to express a need, clarify it, discover and read
real sources, compare options, verify claims, make a decision, save a usable
brief and ask follow-up questions or change direction without developer
guidance. Start with a USTC student looking for research opportunities.
Sprints 3, 4 and 5 organize capabilities. They do not constrain delivery
order. Prefer the next vertical slice that removes a journey blocker.
Track non-blocking refinements in GitHub Issues. Verify the journey in a real
browser and distinguish operator testing from real student trials.

## Reference-First frontend workflow

Simple connections to existing components can proceed directly. Before
new layouts, interactions, information architecture or significant visual
changes, collect real product references, prioritizing NotebookLM, Gemini,
Google Drive and Material. Then follow this sequence.

1. Establish the reference contract with `reference-design-contract`.
2. Use `frontend-scaffold` with Reference-Clone First. Verify the reference
   structure before adapting it to the Campus Lumen brand.
3. Apply `frontend-design`, then `frontend-engineering`, then Impeccable.
4. Verify actual interactions and inspect desktop and mobile screenshots
   in a real browser.

Keep the evidence and implementation constraints reusable. Never substitute
memory for observed references or copy another product's branding.


## Defense First — 答辩交付优先

Defense priority changes what to deliver first, never what Campus Lumen is. Keep open information questions, research, organization and comparison first-class. An opportunity is an optional specialization.

For the competition, prioritize one complete, credible student demonstration
over isolated capability improvements. The first screen, the steps a judge
can observe and the final cited, actionable brief are the acceptance surface.
Protect privacy, evidence integrity and user control throughout.

Keep a dated case, captured browser results, timings, known failures and an
explicitly labelled offline replay. Distinguish new service calls, historical
recordings and simulated inputs on screen and in the presentation. Rehearse
the video fallback without network access. Record non-blocking refinements
as issues so the demo is not held up by edge-case optimization.


## AI-Native First

For high-value comparison, personalized reasoning and research briefs,
use the configured model and the complete user-authorized context.
Prioritize student value and decision quality before optimizing call count.
No cost trade-off overrides consent, privacy, evidence integrity or truthful
status. A fallback comparison must be labelled and cannot stand in for a
generated analysis. Make missing evidence actionable by proposing targeted
searches. Wait for user confirmation before external retrieval.

## Local data and personal retrieval

- For campus research, reuse the authorized USTC-Know artifacts and
  upstream modules read-only. Exclude restricted records before retrieval.
  The local grant does not authorize publication, authentication proxies,
  model processing of the historical corpus or edits to upstream data.
- Treat account-based platforms as personal, explicit, on-demand retrieval
  channels. No proactive collection, batching, shared corpus or preloaded
  posts. Login stays in the operator's local tool. Keep these sites out
  of automatic web research. Platform integration is deferred.
- Limit automatic discovery to confirmed project interests in the local
  campus index. A change in external research scope needs user approval.
  The external model must never receive project-file text, private notes or
  the campus corpus through automatic context selection.
