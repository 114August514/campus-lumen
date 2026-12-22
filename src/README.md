# 源码导航

从 [App.tsx](App.tsx) 看浏览器工作区，从 [server/app.ts](server/app.ts) 看服务路由。产品用语见[领域定义](../CONTEXT.md)。启动和检查见[本机开发](../docs/operations/development.md)。

| 要追踪的行为 | 从哪里读 | 相关测试 |
| --- | --- | --- |
| 本机与试用版的装配 | [本机](server/index.ts) · [试用](server/trial.ts) · [共享服务](server/runtime.ts) | [试用隔离](../tests/trial.test.ts) |
| 登录、身份和额度 | [注册](server/registration.ts) · [会话](session.ts) · [用量](server/web-trial.ts) | [注册顺序](../tests/registration.test.ts) · [额度提示](../e2e/trial-quota.spec.ts) |
| 项目与任务恢复 | [项目](projects.ts) · [工作区副本](workspace-checkpoint.ts) | [恢复](../tests/workspace-checkpoint.test.ts) |
| 需求、澄清和工作流 | [需求](requirements.ts) · [引导](ai/guide.ts) · [工作流](workflows.ts) | [需求](../tests/requirements.test.ts) · [复用](../e2e/workflows.spec.ts) |
| 发现、获取与版本 | [搜索](server/search-discovery.ts) · [获取](acquisition.ts) · [存储](server/source-store.ts) | [抓取与定位](../tests/acquisition.test.ts) |
| 校内、网址和项目文件 | [校内](server/campus.ts) · [渠道](server/channels.ts) · [文件](server/project-files.ts) | [校内](../tests/campus.test.ts) · [渠道](../tests/channels.test.ts) · [文件](../tests/project-files.test.ts) |
| 深度研究和研读 | [调研方案](investigation.ts) · [执行](server/investigation.ts) · [研读](server/research.ts) | [调研](../tests/guided-research.test.ts) · [研读](../tests/research.test.ts) |
| 证据、比较与成果 | [领域结构](domain.ts) · [比较](comparison.ts) · [简报](brief.ts) · [导出](brief-file.ts) | [比较](../tests/comparison.test.ts) · [引用](../tests/brief.test.ts) |
| 机会专用流程 | [识别](opportunities.ts) · [证据](opportunity-evidence.ts) · [评估](opportunity-assessment.ts) | [机会流程](../e2e/opportunities.spec.ts) |

[模型调用与提示词](ai/) · [搜索适配器](search/) · [界面组件与浏览器验收](../docs/design/student-journey/implementation-handoff.md) · [架构决策](../docs/adr/README.md)
