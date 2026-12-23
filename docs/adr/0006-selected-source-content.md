# 0006 — 按选择获取正文并保留版本

已采纳。最初针对用户勾选网页的流程，实时验证见下方实测记录。

## 决策

搜索摘要不足以支持正文抽取和原文定位。获取每条结果的全文会增加费用和不必要的数据处理。常规搜索只展示线索，由用户勾选公开网址。深度研究可在用户核准的范围内选读，不能借此扩展外发授权。

使用独立的[正文服务契约](../../src/search/content-types.ts)，首个适配器复用 [Exa Contents](../../src/search/exa-content-provider.ts)。保留请求标识、费用、网址、标题、作者、提供方报告的发布日期、读取范围和未返回项。不能把报告日期直接当成已验证的发布时间。

[快照构建](../../src/domain/acquisition.ts)记录获取方式和正文摘要值。原文位置相对于该不可变版本。提供方提取的文本可能遗漏网页内容。只有核对出处、版本与原文范围后，才可把摘录作为证据。

## 失败与恢复

[批量获取](../../src/server/services/source-analysis-batch.ts)在调用模型前逐份保存版本。缺失和失败单独显示，抽取失败时保留已取得的快照供复查和重试。请求范围、字符预算和超时以对应契约及适配器为准。

初期用固定样例验证，后续证据见[服务实测](../experiments/search-planning-benchmark.md)和[端到端验证](../experiments/live-vertical-slice.md)。[回归测试](../../tests/server/server-source-analysis-batch.test.ts)覆盖重复网址、失败隔离、持久化与并发。
