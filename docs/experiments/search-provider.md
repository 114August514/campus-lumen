# 搜索与正文服务选型实验

2026-12-17 · 初步评估。以下为当时核查的公开信息。预算评估须重新核对服务商条款。

| 服务 | 当时关注的能力 | 初步判断 |
| --- | --- | --- |
| Exa | 语义及自动搜索、域名与日期筛选、摘要、官方 JavaScript SDK | 首选适配器，可复用摘要生成能力 |
| Tavily | 面向模型的检索、抽取和抓取接口，月度免费额度与学生方案 | 低成本备选，需比较中文官方来源召回率 |
| Brave Search API | 独立索引、区域和语言筛选、面向模型的上下文接口 | 可用作覆盖率基线或备选，计费需要账户配置 |
| Firecrawl | 检索、网页抽取、抓取和网站地图 | 更适合正文获取 |

- Exa [Search API](https://docs.exa.ai/reference/search), [JavaScript SDK](https://github.com/exa-labs/exa-js), [pricing](https://exa.ai/pricing), [education grants](https://exa.ai/education).
- Tavily [Search API](https://docs.tavily.com/documentation/api-reference/endpoint/search), [pricing](https://www.tavily.com/pricing).
- Brave [Search API](https://brave.com/search/api/).
- Firecrawl [pricing](https://www.firecrawl.dev/pricing).

## 复现

[搜索决策](../adr/0004-search-provider.md)记录适配器取舍。先核对[服务配置](../operations/development.md#按需启用服务)及外发授权。两条命令都访问真实服务，按需选择。

```sh
bun run experiment:exa-search
bun run experiment:exa-content
```

[搜索探针](../../experiments/search-provider/exa-smoke.ts)输出指定样本的元数据和摘要。[正文探针](../../experiments/search-provider/exa-content-smoke.ts)获取所选公开页面。请求选项和映射见[适配器](../../src/search/exa-provider.ts)。

## 试验结果与边界

- 最初用 ChatGPT 连接的 Exa 中文检索找到了中科大 2027 年科研和培训页面。该次仅观察索引覆盖，没有测试本机接口。
- 本机最初采用确定性样例。[适配器测试](../../tests/search/search-provider.test.ts)验证了映射、过滤、取消和元数据。用占位凭据访问模型时曾返回 HTTP 401。[查询扩展对照](search-planning-benchmark.md)另录后来的真实请求和人工评定方法。
- 正文服务返回的是抽取文本，可能遗漏原页内容。[快照构建](../../src/domain/acquisition.ts)区分直接读取和服务商抽取。[批量处理](../../src/server/services/source-analysis-batch.ts)先保存版本再抽取，失败后仍能查证。见 [ADR 0006](../adr/0006-selected-source-content.md) 和[后续实测](live-vertical-slice.md)。

## 评测方法

用相同的固定查询比较各服务和领域，记录前若干条的召回率（Recall@k）、一手来源比例、多样性、重复率、时效、摘要可用率、延迟与实际成本。独立标注相关性，至少保留一组未参与开发的样本。若没有明显更优方案，保持适配器可替换，明确说明不确定性。

查询只含必要的非敏感公开信息，不能含姓名、邮箱、账号标识、私人原文或登录后内容。敏感限制尽量在本地筛选。凭据留在服务端。该轮适配器未发送 Exa 用户标识，也未存储用户查询。

## 公开快照采集与回放

[采集程序](../../experiments/public-sources/run.ts)只使用[实验清单](../../experiments/public-sources/catalog.ts)中事先选定的公开页面。它用于验证正文提取和精确定位，不会抓取[产品目录](../../data/README.md)中的所有站点。

先完成[本机准备](../operations/development.md#第一次运行)。在仓库根目录按需要选择以下一种方式。

### 回放已有快照

```sh
bun run pilot:public -- --replay public-ABC123 本科生 报名
```

将 `public-ABC123` 换成已有采集目录的名称。回放只读取本机文件，不联网。缺少快照时不能把新抓取的内容当作原版本。

### 采集新的公开样本

确认允许访问实验清单中的公开网址后执行。可在命令后加 `-- 本科生 报名` 等字面查询词。

```sh
bun run pilot:public
```

程序输出目录保存在被 Git 忽略的 `data/captures/` 下。摘要值和偏移量对应规范化正文。动态页面、特殊编码、附件和未提取的内容可能缺失。字面命中仅用于诊断，不能证明适用性、时效或召回率。

[把可信快照接入本机服务](../operations/development.md#按需启用服务) · [其他实验](README.md)
