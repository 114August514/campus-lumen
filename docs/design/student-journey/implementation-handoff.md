# 前端实现与验收入口

先看[协作约定](../../../AGENTS.md)和[产品概念](../../../CONTEXT.md)。[设计规范](DESIGN.md)定义视觉语言，[设计契约](design-contract.md)记录参考与取舍。样式以[主题](../../../src/styles/theme.ts)和[现有样式表](../../../src/styles/styles.css)为准。

## Reference-First

适用于工作区、试用和登录。已有组件的简单功能接线可直接进行。新增布局、交互、信息架构或显著视觉变化时，依次完成以下步骤。

1. 实际采集相近的产品界面，记录来源、视口和观察到的行为。登录优先看 Google Account，工作区优先看 NotebookLM、Gemini 和 Drive，细节参照 Material Design 3。已有明确主参考的控件遵守[设计契约](design-contract.md)，包括项目切换和窄屏比较。缺少实现细节时再查成熟开源实现。
2. 用 `reference-design-contract` 写明保留、调整和不沿用的部分。区分真实界面、公开教程和推断，不用记忆代替采集。
3. 用 `frontend-scaffold` 执行 Reference-Clone First。隔离验证选定的参考结构，再用已有 Material UI 主题和组件适配 Campus Lumen，遵守[独立品牌约定](DESIGN.md#8-voice--brand)。
4. 依次执行 `frontend-design`、`frontend-engineering` 和 Impeccable，检查内容层级、术语、统一控件、键盘焦点和无障碍行为。
5. 在真实浏览器中走完受影响的交互，查看桌面和手机截图后再判断视觉验收结果。

## 代码与验收入口

| 要改的界面 | 从哪里读代码 | 优先验证 |
| --- | --- | --- |
| 首页、项目与历史 | [ResearchHome](../../../src/features/conversation/ResearchHome.tsx) · [Sidebar](../../../src/app/Sidebar.tsx) · [App](../../../src/app/App.tsx) | [项目切换与续研](../../../e2e/workspace/continuity.spec.ts) |
| 工作区与需求 | [ContextPanel](../../../src/app/ContextPanel.tsx) | [工作区](../../../e2e/workspace/workspace.spec.ts) · [长文本与键盘](../../../e2e/workspace/requirements.spec.ts) · [恢复任务](../../../e2e/workspace/workspace-history.spec.ts) |
| 校内资料、查找来源 | [CampusDialog](../../../src/features/sources/CampusDialog.tsx) · [SourceLookup](../../../src/features/sources/SourceLookup.tsx) | [跨页勾选](../../../e2e/sources/campus.spec.ts) · [登录与公开网址边界](../../../e2e/sources/link-access.spec.ts) |
| 调研方案、工作流 | [DeepResearch](../../../src/features/research/DeepResearch.tsx) · [WorkflowDialog](../../../src/features/research/WorkflowDialog.tsx) | [审批范围和工作流复用](../../../e2e/research/workflows.spec.ts) |
| 原文、简报与对照表 | [BriefReader](../../../src/features/briefs/BriefReader.tsx) · [DecisionTable](../../../src/features/comparison/DecisionTable.tsx) | [引用、保存、窄屏和多对象](../../../e2e/research/reading.spec.ts) · [机会简报](../../../e2e/research/opportunities.spec.ts) |
| 试用登录与额度 | [Login](../../../src/features/account/Login.tsx) · [TrialControls](../../../src/features/account/TrialControls.tsx) | [账号隔离](../../../tests/server/trial.test.ts) · [额度和外发提示](../../../e2e/workspace/trial-quota.spec.ts) |

## 浏览器检查

在 Chromium 中核对桌面、平板和手机，包含 1440、1015、390 和 320 px。改变正文区宽度再测一次。窄屏可用 localStorage 与 sessionStorage 验证双列对齐，另测四个长标题、缺失项和展开后返回。点开引文后应能定位对应版本，关闭后焦点回到原位置。

[运行测试](../../operations/development.md#验证)时使用隔离身份，私有场景用合成文件。证据按[验证约定](../../operations/development.md#验证约定)记录，已有观察见[浏览器验证记录](../../experiments/student-journey.md)。
