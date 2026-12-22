# 模型运行时与网关验证

2026-12-17 · 初期工程实验。[ADR 0002](../adr/0002-ai-runtime.md) 记录职责边界。现在的配置请看[本机开发](../operations/development.md)和 [Magpie 运维](../operations/magpie-gateway.md)。下文的端点、模型、耗时和服务条款均为试验时的记录。

## 接入范围

- 当时的 Qoder CN CLI 提供代理运行环境。官方 Agent SDK 经本地 JSONL 进程协议调用它，支持规划、工具、权限、会话和事件。它不能直接替代 Vercel AI SDK 的 `LanguageModel`。实验通过兼容端点访问模型，没有嵌入编码代理。
- Qoder CLI 的 Exa MCP 工具与项目的 `exa-js` 搜索和正文接口各自配置。后者需要独立凭据。见[查询扩展对照](search-planning-benchmark.md)。
- 试验读取[服务端模型配置](../../src/ai/provider.ts)。严格结构化输出须按供应商能力验证。当时采用 SSH 本地转发，将本机 `127.0.0.1:18963/v1` 的请求送到 Vlab 上的 `127.0.0.1:8963`。仅在已有授权别名并确认端口时复用该方式。

```sh
ssh -N -L 127.0.0.1:18963:127.0.0.1:8963 "$AUTHORIZED_VLAB_HOST"
```

工作站直连 `vlab.ustc.edu.cn:8963` 时 TCP 可达，但对端关闭了 HTTP 连接。同样的认证请求经转发访问 `/v1/models` 返回 HTTP 200。当时沿用已有转发，没有再叠加一层本地反向代理。

## 接口与工具调用

- Vlab 端点返回 13 个模型标识。Qwen3.8-Flash 完成普通对话和 JSON 模式调用。
- AI SDK 的 `generateText` 完成两步工具调用，类型化函数执行一次，结果传回模型。`Output.json()` 在固定的中文公开竞赛通知上返回了可解析 JSON，产生 10 条主张草稿，耗时 19.1 秒。
- OMP 19.0.1 使用 `/tmp` 中的独立配置调用 Qwen3.8-Flash 并读取固定本机样例，耗时 3.75 秒。Codex CLI 版本为 0.178.0-alpha.5，未验证供应商兼容性或产品接入。当时未安装 Pi。

## 合成样本对照

`bun run benchmark:models` 对每个模型使用同一提示词与六类中文样例，分别涉及暑研、实习、竞赛、课程、住房和奖学金。该命令会调用真实服务。模型、样本、输出位置和配置项以[对照程序](../../experiments/model-runtime/compare-models.ts)为准。

| 模型 | 成功样例 | 成功样例的预标注引文片段匹配 | 成功样例平均耗时 | 观察 |
| --- | ---: | ---: | ---: | --- |
| Qwen4-Max | 6/6 | 44/46（95.7%） | 11.0 秒 | 52 条主张均有准确位置，无重复或未定位项 |
| DeepSeek-V4-Pro | 2/6 | 14/14（100%） | 21.3 秒 | 4/6 在 30 秒时超时 |
| Qwen3.8-Flash | 2/6 | 10/11（90.9%） | 19.8 秒 | 4/6 在 30 秒时超时 |

竞赛样本复测时，Qwen3.8-Flash 和 Qwen4-Max 都命中 9/9 个片段，分别耗时 23.5 和 9.6 秒。DeepSeek-V4-Pro 再次在 30 秒时超时。成功输出均能定位原文。Qwen4-Max 的实习样例把两处复合短语拆成三条岗位和两条日程主张，人工检查发现事实仍在，因此该样例的精确片段指标偏保守。

当时优先考虑 Qwen4-Max 做抽取，保留 Qwen3.8-Flash 作为轻量备选。试验按顺序执行，后续模型可能受服务负载影响。Vlab 网关没有报告费用。片段命中率不代表语义支持、时效、权威性或学生收益。长文曾超时，不能由单次结果推断服务水平。变更默认模型还需要相同输入的重复实验、独立复核的真实公告与成本数据。

## 网关观察

### Magpie

当时容器健康，认证目录返回 14 项。Qwen3.8-Flash（`qoder-cn/qfmodel`）的流式结果符合预期，以 `stop` 和 SSE 的 `DONE` 结束。三条合成输入上的抽取结果均能定位，工具调用两步完成一次执行和最终回复。试验关闭了自动续用 Credits，社区插件未固定版本。没有验证自动回退、长期凭据续期、上游取消、远程部署或多人访问。

### 本机 Qoder 网关

`qoder2api` 的 25 项单元测试通过。`GET /v1/models` 返回 HTTP 200 和 13 个模型，`POST /v1/chat/completions` 通过 Qwen3.8-Flash 流式返回 `LOCAL_PROXY_OK`。当时服务由用户级 systemd 管理，仅监听回环地址。Campus Lumen 的 `bun run check` 通过 94 项测试和 335 个断言，`bun run build` 通过。

## 企业接入的未决条件

当时查阅的文档给出了服务账号认证和 `models.read chat.completions` 权限示例，未列出独立的 OpenAI 兼容推理地址。文档所列按量价格为 0.046 元/Credit。使用前需向组织管理员核实当期权限和计费。

[Qoder SDK authentication](https://docs.qoder.cn/en/cli/sdk/authentication), [Qoder Service Account APIs](https://docs.qoder.cn/en/enterprise/service-account-api), [Qoder Service Account billing](https://docs.qoder.cn/enterprise/service-account), [Qoder custom models](https://docs.qoder.cn/en/qoder/custom-models).
