# 实验索引

这里记录每次验证使用的样本、当时的环境、观察结果和未验证事项。记录里的入口、工具版本、样本量和试验预算只适用于相应试验。当前操作见[使用指南](../guide.md)，运行环境见[运维索引](../operations/README.md)。

| 要核查的问题 | 原始记录 |
| --- | --- |
| 学生能否完成一次研究并继续追问 | [首次走查与通用研读](student-journey.md) · [持续研究](continuous-research.md) · [调研方案与补查](guided-research.md) |
| 界面评审发现了什么 | [Gemini 浏览器反馈](gemini-ux-feedback-2026-12-18.md) |
| 校内资料来自哪里 | [公开子集与原文定位](campus-local.md) |
| 校外资料如何获得 | [小规模公开快照采集与回放](../../experiments/public-sources/README.md) · [个人渠道可行性](personal-discovery.md) · [站点读取实测](source-lookup.md) |
| 搜索和阅读服务如何验证 | [搜索与正文获取](search-provider.md) · [查询扩展对照](search-planning-benchmark.md) · [模型运行时](model-runtime.md) · [端到端实测](live-vertical-slice.md) |
| 机会识别、评估和证据如何核查 | [识别与归组](opportunity-resolution.md) · [逐项评估](opportunity-assessment.md) · [综合验收](opportunity-acceptance.md) · [语义评估](semantic-assessment.md) |

## 验证约定

- 从[确定性检查](../operations/development.md#验证)开始。产品行为变化需选用真实的跨领域问题。界面改动还要在真实浏览器核对操作与截图。
- 标清合成样本、历史录制、离线回放和实时调用。复现时使用指定输入版本，保留原始失败和未覆盖项。实时命令可能外发资料并产生费用，先核对授权与预算。
- 单独报告引用位置、语义正确性和学生实际收益。浏览器自动化与操作者走查不能代替独立评测或学生无指导试用。记录首次有用结果的等待时间和最终成果的可用性。
- 遇到失败，先排查输入质量、证据范围、模型、提示词、上下文、契约和程序逻辑。用新样本评估前固定提示词和行为，保持样本独立，禁止把评测答案写入生产逻辑或提示词。
- 答辩按完整体验验收，从首次提问、需求澄清、检索、研读、比较、核查，到带引用的可保存成果和后续追问。保留带日期案例、截图、耗时、局限与明确标注的离线回放，在断网环境演练备用视频。原始材料和私有产物留在仓库外。

实验程序见 [experiments](../../experiments/) 和[脚本索引](../../scripts/README.md)。
