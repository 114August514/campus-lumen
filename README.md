# Campus Lumen v2

Campus Lumen 是面向大学生的通用智能信息工作台，帮助用户获取、整理、筛选、研究和比较资料，核对证据并自主决策。中科大学生是最初的服务对象。暑研、实习、竞赛、交流和政策查询均是验证场景。项目独立开发，与学校官方服务无隶属关系。

Campus Lumen is an independent local-development workspace. Its [interaction and brand contract](docs/design/student-journey/design-contract.md) covers the question surface, source selection and cited reader. The local server is single-user. The separate invited trial uses the same workspace with its own authentication boundary.

## Invited trial build

`bun run build:trial` creates the application entry and browser assets under
`data/private/trial-build`. The supervised trial also needs the approved campus
catalog, its existing reader dependencies and scripts/trial-mail.py in the release
scripts directory. Keep the registration and quota databases in the separate
private state directory. Never serve the build directory as a static root.
The reverse proxy must enforce the approved host and HTTPS, replace forwarded
headers, and allow up to 256 KiB for research checkpoints. The application binds
to loopback only. Configure TRIAL_STOP_FILE, CAMPUS_LUMEN_CAMPUS_STORE and
service-managed credentials (members, search, optional trial-model and outbound).
LUMEN_RENDER_SOCKET optionally enables two fixed public Vlab pages. Personal
channels, local documents and local account tools stay off the public server.
Each account has its own public captures and browser namespace. Browser storage
is not a secure vault on shared devices. Use a private window and download important
results before leaving. Search, question and analysis actions share 10 daily and
70 trial units. Research consumes the approved remaining rounds, minimum one.
Basic campus searches and local excerpts do not use the external budget.

## 校外公开网址索引

[分组目录](docs/public-sources.md) · [结构化数据](data/public-sources.json) · [任务 #50](https://github.com/114August514/campus-lumen/issues/50)

跨机构发现可先看[聚合信源筛选表](docs/public-aggregators.md)。用 `bun run sources --aggregators 优先`
查看首选入口，用 `bun run sources --aggregators --json 科研 暑研` 获取线索及核查提示。
聚合视图与原目录可能指向同一平台，两者分别查询，数量不叠加。

运行 `bun run sources` 浏览全部入口，`bun run sources 暑研 瑞士` 用多个关键词缩小范围，
`bun run sources --json 竞赛 建模` 输出供工具读取的结果。查询只读本地目录，无需账号。
主题是查找线索。项目是否开放、申请资格和日期应在获得检索授权后阅读原文核实。
目录不会自动访问站点、进入研究证据库或改变线上检索范围。

## 本机查找来源

开启 Vlab 匿名读取后，「查找来源」和深度研究的首轮入口支持粘贴公开 HTTPS 网址。Exa 仍负责搜索。自填和检索发现的网页共用匿名读取路径，账号资料单独授权。

本机「个人渠道」可使用 Agent Reach 逐次授权查询，也可在平台菜单选择「添加网站」，自行登录后读取指定页面。结果只在当前窗口显示。来源允许外发时，可单独确认分析所选摘录。[配置、渠道、试验范围与限制](docs/experiments/source-lookup.md)。

## 工作流与引导追问

普通聊天按需提出一个关键问题。「直接回答」在当前任务内跳过后续追问，联网检索和资料外发仍需确认。

「研究工作流」按当前账号、浏览器和项目保存方法、来源偏好、轮次和成果形式。可以直接写方法，或在已有成果底部选择「保存为工作流」。从成果提炼时仅在确认后发送编辑框中的示例，请先删除不需要的个人信息。复用会打开空白对话，不继承旧对话、结论或上一次的外发授权。确认研究前仍可调整计划。

输入问题后选「明确需求」→「引导追问」。可逐轮回答、跳过或结束。核对摘要后点「填入对话框」，确认输入框中的文字再发送。每次请求模型都消耗试用额度，直接输入问题仍可跳过追问。

## Continuing a research task

Use the project selector in the rail to create a project, choose local
history settings, confirm reusable context or save local interest topics.
The recent list reopens a task without reissuing external calls. Enter
continues the conversation. Use 深度研究 to review the model context, optional
catalog starting point, one to three public queries and the reading budget.
A reviewed starting point uses one of the first two slots. The third query
can instead request publication metadata from Crossref. Only the research
brief can span six documents. Ordinary comparison stays limited to four.
The resulting brief reuses the original reader and export. 项目文件 is
available when the local USTC-Know parser environment is configured.

[Research examples and limitations](docs/experiments/guided-research.md) ·
[Personal retrieval feasibility](docs/experiments/personal-discovery.md) ·
[Continuity checks](docs/experiments/continuous-research.md).

## Development

```sh
bun install --frozen-lockfile
bun run server:dev  # terminal 1: local API
bun run dev         # terminal 2: Vite frontend
```

Checks:

```sh
bun run check
bun run build
bun run test:e2e
```

Optional live search/content experiments: configure `EXA_API_KEY` in your untracked `.env`, then run `bun run experiment:exa-search` or `bun run experiment:exa-content`.

The local API binds to 127.0.0.1:3001 and the Vite dev server proxies /api. The workspace has an explicit **搜索公开来源** action that calls /api/search. Without a provider key, /api/health reports `searchProvider: null` and /api/search returns 503 rather than fake results. Returned highlights are discovery snippets, not verified evidence.

## Project references

- [Domain language and product invariants](CONTEXT.md)
- [Contributor and agent rules](AGENTS.md)
- [Architecture decisions](docs/adr/)
- [Model runtime experiment](docs/experiments/model-runtime.md)
- [Magpie gateway setup and operations](docs/operations/magpie-gateway.md)
- [Search provider evaluation](docs/experiments/search-provider.md)
- [Live vertical-slice verification](docs/experiments/live-vertical-slice.md)
- [Gemini browser-test feedback and remediation](docs/experiments/gemini-ux-feedback-2026-12-18.md)

Work and acceptance are tracked in GitHub Issues and PRs. Apache-2.0. The original campus-lumen repository remains independent.

## Analyze existing public snapshots without a search key

Run `bun run pilot:public` to capture the operator-selected public catalog.
Set `CAMPUS_LUMEN_PUBLIC_SNAPSHOTS` to its printed directory in the local environment.
Start the API and frontend as above. Use 问已有资料 for a question or open 工作区 → 来源 → 浏览本地公开资料 to inspect the originals.
The saved text can be inspected without any model or search key. Configure an
authorized model endpoint to extract candidate statements from a selected snapshot.
The UI displays the exact quote offsets and version ID, not verified semantic facts.
No automatic eligibility decision is made. Model failures leave snapshots intact.

The local API is not a multi-user deployment. Only configure a directory of
trusted public captures; do not point it at private or login-state documents.

## Requirement clarification (Phase 1)

The requirement tab accepts a goal description, optionally sends it to the configured
model for unconfirmed suggestions and clarification questions, and allows manual
conditions without a model. User confirmation is required before a suggestion becomes
a hard condition or soft preference. Use 保存工作区 to preserve this state across reloads. Confirmed requirements can now drive candidate comparison.

The search and content adapters both accept optional `EXA_BASE_URL` for a trusted
Exa-compatible endpoint; it must implement both search and contents. Model endpoints
use the existing OpenAI-compatible `CAMPUS_LUMEN_LLM_BASE_URL` configuration, including
compatible AI gateways. Configure only authorized endpoints in the server environment.

## Candidate comparison (Phase 1)

In the Requirements tab, explicitly confirm or manually add conditions, then open
Comparison and load the public snapshots. Select up to four stored source versions
and start comparison. The optional operator public-snapshot directory and selected
public-source store are both available; this is not a new live search.

The current slice evaluates a source document directly against confirmed requirements
through the existing AI SDK. Each non-unknown match proposal must include exact
quotes in the evaluated text window. It does not promote match proposals into
verified Claims, infer missing user constraints, or automatically exclude candidates.
This original comparison still treats one document as one candidate.
Use the separate opportunity workflow below for multi-position sources. The UI keeps failures visible, streams completed
candidate results into the comparison table (at most two concurrent requests),
and can export the results and evaluated requirements as JSON. Cancellation aborts
the browser request; upstream cancellation and cost recovery are not guaranteed.
The export is a local file, not a persisted or resumable in-app artifact.

Comparison is local-development only. Configure an authorized model endpoint
before invoking it. No search API key is needed for existing public snapshots.

## Resumable local information task (Phase 1)

Enter a goal and press Enter or choose 开始研究 to start model-based requirement proposals
and local public snapshot listing concurrently. Confirm or manually add the
conditions; choose candidates and compare. The task does not send the goal
automatically to an external search provider. Review the proposed wording before
approving search. Select the pages to capture from the central list.

Use 保存工作区 in the context panel to explicitly save a versioned checkpoint
in this browser's localStorage. It contains the requirement draft, confirmations,
clarification answers, selected source references and comparison results, not
provider credentials or full source snapshots. It replaces the previous single
checkpoint; 恢复工作区 restores it, and 删除保存副本 clears the stored copy.
Do not save sensitive information on shared devices. Browser data deletion also
deletes the checkpoint. No sync, server-side task queue or multi-user support.

On restoration, in-flight comparison rows become interrupted; no request
automatically resumes. 继续未完成评估 retries failed/interrupted candidates
only if the confirmed requirements are unchanged. Completed results are reused.
Changing conditions requires a new comparison. The browser-level abort signal
does not establish cancellation of upstream model work or billing.

## Selected-source batch acquisition (Phase 1)

After an explicit public-source search, select up to five result URLs and choose
获取全文并分析. The server calls the configured ContentProvider once for the
selected URLs, persists each returned text as an immutable public SourceVersion,
then runs extraction with at most two model requests concurrently. Each item
reports its own retrieval, persistence or extraction status. If model extraction
fails after a successful capture, the saved snapshot remains available for a
later retry; successful sources are not discarded because another source failed.
The comparison source list refreshes after the batch completes.

Only user-selected HTTPS search results are submitted to the content provider.
The UI explains that selected full text is sent to the configured model. Search
highlights and provider scores remain discovery metadata, not evidence. Provider
publication dates remain unverified. The batch endpoint is a local-development
boundary, not an authenticated multi-user service. No Exa key is configured on
the development machine, so live provider behavior remains unverified; tests use
deterministic provider and model fixtures.

## Semantic multi-query discovery (Phase 1)

Query expansion defaults to off. Historical evaluation did not show a consistent benefit. See [the benchmark](docs/experiments/search-planning-benchmark.md).
The explicit 搜索网页 action calls the provider-neutral discovery endpoint.
When a model endpoint is configured and CAMPUS_LUMEN_SEARCH_PLANNER=1, the planner may add up to two complementary
natural-language queries; the user's original wording is always searched too.
Only confirmed hard conditions and soft preferences are sent to the planner.
Unresolved conditions are excluded and never silently become search filters.
If planning is unavailable or fails, search falls back to the original query.
Provider calls are limited to two concurrent requests; duplicate URLs are
merged while preserving the queries and provider ranks that surfaced them.
No synthetic cross-query relevance score is produced.

The UI shows the actual queries, purposes, query-match count and external search
cost (excluding model-planning cost). Search remains an explicit user action.
The local VLab tunnel exposes Qoder models through an OpenAI-compatible endpoint.
On the current development machine, `/v1/models` and `/v1/chat/completions` both
returned HTTP 200 for `Qwen3.8-Flash`; `bun run experiment:model-runtime` also
passed against that gateway (three quote-attached proposals with exact offsets
and one completed tool call). The model endpoint is configured in the local,
git-ignored `.env`. Keep `CAMPUS_LUMEN_SEARCH_PLANNER=0` until the paired USTC
search benchmark is manually adjudicated and original-query coverage is protected. The Qoder CLI's keyless Exa MCP integration is separate
from this app's `exa-js` adapter, which still requires `EXA_API_KEY`.

## Search planning benchmark

Before enabling model-assisted query expansion, run the paired direct-vs-expanded
benchmark described in docs/experiments/search-planning-benchmark.md. The runner
compares public USTC/campus scenarios, records query sets, URLs, provider ranks,
matched queries, domains, latency and external provider cost, and leaves
relevance/primary-source/freshness fields for manual adjudication. It does not
invent a relevance score. The application feature flag stays off until this
small acceptance set shows a useful improvement.


## Opportunity evidence (Sprint 2)

In 比较 load saved public sources, select up to four versions and choose
识别实际机会. Recognized position tables are read by row locally. Other
documents use the configured model. 查看岗位证据 opens the exact excerpts and
unknown fields. 定位原文 jumps into the saved text. Review prose attribution
before assessment. 确认同一机会 and 选择别名 support reversible identity
decisions across sources.

继续提取 reads another page of the same version, up to 12 rows or proposals
per request and 16,000 UTF-16 code units per model input. A completed scan
does not imply that the capture includes the full upstream document. Use
保存工作区 and 恢复工作区 for explicit local checkpointing. The checkpoint
includes selected evidence excerpts and can grow with long listings.

See [evidence scope](docs/adr/0007-opportunity-evidence.md) and
[resolution experiments](docs/experiments/opportunity-resolution.md).

## Opportunity assessment (Sprint 2)

In 需求 confirm hard conditions or preferences. In the opportunity dialog,
select up to four individual or explicitly grouped opportunities. For prose,
first expand the evidence and confirm the attribution of the quotations.
Choose 评估所选机会 to send the selected excerpts and confirmed conditions to
the configured model. Unknown questions remain local. Each reason links back
to its own saved version. Conflicts and missing information remain visible.
This is a provisional comparison with no automatic exclusion.

Use 取消机会评估 to stop and 继续未完成的机会评估 to retry interrupted,
failed or model-unavailable members. Save and restore the workspace explicitly.
Changed inputs require a fresh assessment. Missing snapshots remain visible
alongside readable versions. If the proposal limit is reached without a
unique title, the UI reports the unresolved prefix and offers another
window. No automatic retry is triggered.

A configured model interprets each confirmed condition for the relevant
scope. The app validates applicability and relation fields, checks citations,
and preserves unknowns. Without a model, new natural-language judgments
are unavailable. See [ADR 0009](docs/adr/0009-semantic-assessment.md).

## Sprint 2 acceptance

[Public opportunity acceptance](docs/experiments/opportunity-acceptance.md)
documents pinned inputs, offline checks, recorded replay and opt-in configured
model and browser runs. `bun run experiment:opportunities` performs local
table checks only. It requires the two pinned snapshots and never fetches
missing documents automatically.

[Semantic assessment](docs/experiments/semantic-assessment.md) documents the
contract, limits and opt-in Bun tests for known and independent synthetic
cases. Normal test runs do not contact the live provider.


## Local campus material

[The campus adapter](docs/experiments/campus-local.md) uses an independently
prepared selection of public pages and the installed USTC-Know V2 retrieval
tools. When configured on loopback, use 校内资料 for on-device, cited
excerpts. 搜索网页 is the separate Internet search with explicit review.
Campus browsing and pagination never call a model. With an approved public snapshot, selected documents can be analyzed after per-request confirmation. See [campus access](docs/experiments/campus-local.md). Web search uses a reviewed first query and lets the student request wider results (16, then 32) or change the query. Each trial search uses one unit.

## Questions about saved sources

Choose 问已有资料, select up to four public versions, review the question and
choose an answer, digest or checklist. Generation sends that question and
format together with the selected titles, acquisition dates and up to 16,000
characters per document to the configured model. No discovery request,
requirement or opportunity is necessary. Click a reference to check the
original passage. Follow-up questions use only the selected excerpts.
Notes stay in this browser and are included in the Markdown download.
Use 修改问题和来源 to change the reading scope.

Starting a research task can also propose a focus, output format and public
query. Edit the query and decide whether to include confirmed criteria before
searching. A proposal never runs a search on its own.

## Student brief

After a comparison, choose 生成研究简报. Review the evidence, record your
next step, select a subset of sources for a question, then save in this
browser or download Markdown. A saved brief is a dated snapshot, distinct
from the editable workspace and its saved discoveries. Neither opening a
quote nor restoring a workspace starts a paid search. See the
[observed student journey](docs/experiments/student-journey.md).
