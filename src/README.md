# 源码导航

从 [main.tsx](main.tsx) 进入应用，从 [App.tsx](app/App.tsx) 看工作区装配，从 [server/app.ts](server/app.ts) 看服务路由。产品用语见[领域定义](../CONTEXT.md)。启动和检查见[本机开发](../docs/operations/development.md)。

[features](features/) 按学生任务组织界面，[components](components/) 提供共享组件，[domain](domain/) 维护数据与证据约束。服务端按[请求路由](server/routes/)和[业务逻辑](server/services/)分工。

| 要追踪的行为 | 从哪里读 | 相关测试 |
| --- | --- | --- |
| 本机与试用版的装配 | [本机](server/index.ts) · [试用](server/trial.ts) · [共享服务](server/runtime.ts) | [试用隔离](../tests/server/trial.test.ts) |
| 登录、身份和额度 | [注册](server/registration.ts) · [会话](session.ts) · [用量](server/web-trial.ts) | [注册顺序](../tests/server/registration.test.ts) · [额度提示](../e2e/workspace/trial-quota.spec.ts) |
| 项目与任务恢复 | [项目](domain/projects.ts) · [工作区副本](domain/workspace-checkpoint.ts) · [恢复与写回](app/useTaskHistory.ts) | [恢复](../tests/projects/workspace-checkpoint.test.ts) |
| 需求、澄清和工作流 | [需求](domain/requirements.ts) · [引导](ai/guide.ts) · [工作流](domain/workflows.ts) | [需求](../tests/domain/requirements.test.ts) · [复用](../e2e/research/workflows.spec.ts) |
| 发现、获取与版本 | [检索交互](features/discovery/useDiscovery.ts) · [搜索](server/services/search-discovery.ts) · [获取](domain/acquisition.ts) · [存储](server/source-store.ts) | [抓取与定位](../tests/sources/acquisition.test.ts) |
| 校内、网址和项目文件 | [校内](server/campus.ts) · [渠道](server/channels.ts) · [文件](server/project-files.ts) | [校内](../tests/sources/campus.test.ts) · [渠道](../tests/sources/channels.test.ts) · [文件](../tests/projects/project-files.test.ts) |
| 深度研究和研读 | [调研方案](domain/investigation.ts) · [执行](server/services/investigation.ts) · [研读](server/services/research.ts) | [调研](../tests/research/guided-research.test.ts) · [研读](../tests/research/research.test.ts) |
| 证据、比较与成果 | [领域结构](domain/evidence.ts) · [比较](domain/comparison.ts) · [简报](domain/brief.ts) · [导出](domain/brief-file.ts) | [比较](../tests/research/comparison.test.ts) · [引用](../tests/research/brief.test.ts) |
| 机会专用流程 | [识别](domain/opportunities.ts) · [证据](domain/opportunity-evidence.ts) · [评估](domain/opportunity-assessment.ts) | [机会流程](../e2e/research/opportunities.spec.ts) |

[模型调用](ai/) · [提示词](ai/prompts/) · [搜索适配器](search/) · [界面组件与浏览器验收](../docs/design/student-journey/implementation-handoff.md) · [架构决策](../docs/adr/README.md)
