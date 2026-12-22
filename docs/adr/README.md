# 架构决策记录

架构决策记录（ADR）解释在当时的条件下为何做出某项选择。按主题阅读即可，不必从第一篇开始。运行命令见[本机开发](../operations/development.md)，服务边界见[试用版运维](../operations/trial.md)。当时的配置和试验状态不代表当前部署。

| 主题 | 决策 |
| --- | --- |
| 项目边界与运行方式 | [0001 基础架构与验证](0001-foundation.md) · [0002 模型与任务编排](0002-ai-runtime.md) |
| 界面 | [0003 前端与品牌](0003-frontend-shell.md) · [后续设计契约](../design/student-journey/design-contract.md) |
| 搜索和取证 | [0004 搜索服务](0004-search-provider.md) · [0005 本机服务边界](0005-local-api-boundary.md) · [0006 所选来源正文](0006-selected-source-content.md) |
| 机会与通用评估 | [0007 证据范围](0007-opportunity-evidence.md) · [0008 逐项评估](0008-scoped-assessment.md) · [0009 语义判断与引用校验](0009-semantic-assessment.md) |

阅读 0007、0008 时，请同时查看 0009 对语义解释和证据选择的修订。搜索服务的后续实测见[查询扩展对照](../experiments/search-planning-benchmark.md)。
