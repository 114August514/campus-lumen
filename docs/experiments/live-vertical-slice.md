# 检索到比较的端到端实测

2026-12-17 · 操作者选样。该次检查验证流程是否能完成，未做人类相关性标注、模型排名或学生可用性评估。

## 复现

[运行程序](../../scripts/live-vertical-slice.ts)会使用获准的 Exa 和模型服务。先核对[本机配置](../operations/development.md#按需启用服务)和外发预算。

```sh
bun run experiment:vertical-slice
# 单场景可选 research、internship 或 competition
bun run experiment:vertical-slice research
```

程序启动隔离的本机 Hono 服务和临时公开快照库。由操作者明确确认预设条件，直接搜索，从预先声明的机构域名中选至多两条结果。随后获取正文、保存版本、抽取主张、重开资料、逐份比较，并核对抽取和比较中的原文位置。报告放在被忽略的 `data/captures/` 目录。当时未启用查询扩展，后续结果见[查询扩展对照](search-planning-benchmark.md)。

## 观察结果

| 模型 | 科研 | 实习 | 竞赛 |
| --- | --- | --- | --- |
| Qwen3.8-Flash | 部分完成，没有资料同时完成两个模型阶段 | 意图理解返回 HTTP 502 | 部分抽取失败 |
| Qwen4-Max | 2/2，42.3 秒 | 2/2，46.5 秒 | 2/2，38.7 秒 |

第二轮取得 15 条结果，选取并保存 6 份来源，完成 6 次抽取和 6 次比较。60 条候选主张都附上了能定位的原文。Exa 搜索和正文合计 0.027 美元，不含模型额度。两轮独立检索来源，无法当作同输入的受控模型对比。

- [USTC 2026 undergraduate research notice](https://www.teach.ustc.edu.cn/notice/notice-teaching/20163.html)
- [CERN technical studentship](https://careers.cern/programmes/technical-studentship/)
- [USTC 2025 mathematical modeling competition notice](https://math.ustc.edu.cn/_t1477/2025/0711/c18650a691013/page.htm)

该次允许使用历史公告，不据此断言仍在开放。来源权威性、时间适用性、语义支持和相关性仍需人工判断。当时每份资料作为一个候选，后续见[机会识别](opportunity-resolution.md)。

结合该次实测和先前合成结果，当时的开发配置改用 Qwen4-Max（`qoder-cn/qmodel_latest`），保留 Flash 失败记录，没有自动重试或暗中换模型。

## 浏览器验证

单独使用确定性接口样例验证了任务启动、条件确认、搜索、批量获取、失败后保留快照与重试、预选比较对象和保存进度。这些检查没有覆盖真实用户试用。
