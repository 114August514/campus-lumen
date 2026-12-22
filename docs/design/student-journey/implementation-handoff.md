# 前端实现与验收入口

先看[协作约定](../../../AGENTS.md)和[产品概念](../../../CONTEXT.md)。[设计规范](DESIGN.md)定义视觉语言，[设计契约](design-contract.md)记录参考与取舍。样式以[主题](../../../src/theme.ts)和[现有样式表](../../../src/styles.css)为准。

| 要改的界面 | 从哪里读代码 | 优先验证 |
| --- | --- | --- |
| 首页、项目与历史 | [ResearchHome](../../../src/ResearchHome.tsx) · [App](../../../src/App.tsx) | [项目切换与续研](../../../e2e/continuity.spec.ts) |
| 工作区与需求 | [ContextPanel](../../../src/ContextPanel.tsx) | [长文本、键盘、恢复任务](../../../e2e/workspace.spec.ts) |
| 校内资料、查找来源 | [CampusDialog](../../../src/CampusDialog.tsx) · [SourceLookup](../../../src/SourceLookup.tsx) | [跨页勾选](../../../e2e/campus.spec.ts) · [登录与公开网址边界](../../../e2e/link-access.spec.ts) |
| 调研方案、工作流 | [DeepResearch](../../../src/DeepResearch.tsx) · [WorkflowDialog](../../../src/WorkflowDialog.tsx) | [审批范围和工作流复用](../../../e2e/workflows.spec.ts) |
| 原文、简报与对照表 | [BriefReader](../../../src/BriefReader.tsx) · [DecisionTable](../../../src/DecisionTable.tsx) | [引用、保存、窄屏和多对象](../../../e2e/reading.spec.ts) · [机会简报](../../../e2e/opportunities.spec.ts) |
| 试用登录与额度 | [Login](../../../src/Login.tsx) · [TrialControls](../../../src/TrialControls.tsx) | [账号隔离](../../../tests/trial.test.ts) · [额度和外发提示](../../../e2e/trial-quota.spec.ts) |

在 Chromium 中核对桌面、平板和手机，包含 1440、1015、390 和 320 px。改变正文区宽度再测一次。窄屏可用 localStorage 与 sessionStorage 验证双列对齐，另测四个长标题、缺失项和展开后返回。点开引文后应能定位对应版本，关闭后焦点回到原位置。

[运行测试](../../operations/development.md#验证)时使用隔离身份，私有场景用合成文件。区分实时调用、历史回放和合成样本。截图保留在仓库外，已有观察见[浏览器验证记录](../../experiments/student-journey.md)。
