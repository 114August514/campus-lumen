# 公开机会综合验收 · Sprint 2.4

2026-12-18 · #29、#7、#5。操作者选定案例、条件与预期结果。未进行学生试用或独立标注，不能据此估计检索召回率和服务质量。本文记录当时的结果，后续 [ADR 0009](../adr/0009-semantic-assessment.md) 已取代该次测试的自动文本扩展规则。

## 固定输入

[清单](../../experiments/opportunity-workflow/versions.ts)固定完整版本标识。标题相同不足以重放。原文、模型输出、回执和截图保存在 Git 忽略的采集目录。服务商摘录和从同一 PDF 独立解析的完整表格属于同一来源的两个不可变版本。

| 案例 | 公开来源 | 版本前缀 | 检查内容 |
| --- | --- | --- | --- |
| 岗位 | [Westlake 2026 PDF](https://en.westlake.edu.cn/PDF/2026Summer_Research_Internship_Opportunities.pdf) | `04577105`, `25b0d6bd` | 短版与完整版各提取 5 次 |
| 科研 | [FuSEP](https://fusep.ustc.edu.cn/fusep/) | `381dfb8c` | 费用与本地学生适用性 |
| 历史公告 | [USTC notice](https://www.teach.ustc.edu.cn/notice/notice-teaching/20163.html) | `d0ecb9e4` | 不同年份与大二资格 |
| 实习 | [Technical studentship](https://careers.cern/jobs/tsc-co/) | `c1a02b52` | 选拔时的在读年限 |
| 竞赛 | [Organizer](https://ipb.ustc.edu.cn/2026/1209/c27527a762133/page.htm) and [university](https://ustc.edu.cn/info/1360/26244.htm) | `fe4dc32f`, `6253d071` | 人工归组、个人报名与截止时间 |

## 准备

使用已有的公开资料库，将 `CAMPUS_LUMEN_PUBLIC_SNAPSHOTS` 指向含指定实习和主办方通知的公开试验目录。原有四份高校和实习快照、服务商的短版 PDF 摘录须事先备齐。不得使用私人语料。页面内容改变后须重新审核并更新清单。

以下可选步骤会联网，需事先确认范围。由于换行单元格在纯文本里丢失了边界，测试用 pdfplumber 核对原始 PDF 摘要和完整行序，生成规范化表格。准备程序校验并保存该版本，仅在缺少校方公告时补取公告。

```sh
curl -fsS https://en.westlake.edu.cn/PDF/2026Summer_Research_Internship_Opportunities.pdf -o /tmp/westlake.pdf
uv run --no-project --with pdfplumber==0.11.9 experiments/opportunity-workflow/pdf-table.py /tmp/westlake.pdf > /tmp/westlake-table.md
bun experiments/opportunity-workflow/prepare.ts /tmp/westlake-table.md
```

## 运行方式

按目的选择一条命令。实时调用会发送资料并可能计费。回放时把 `opportunity-run-XXXXXX` 换成实测输出的目录名。

```sh
# 本机表格检查，不联网
bun run experiment:opportunities
# 使用固定公开版本调用模型
bun run experiment:opportunities --live
# 回放已有录制，不调用模型或搜索
bun run experiment:opportunities --replay opportunity-run-XXXXXX
# 仅为缺失输入调用模型，保留原录制
bun run experiment:opportunities --live-missing opportunity-run-XXXXXX
# 独立的真实浏览器测试，会调用已配置的模型
CAMPUS_LUMEN_LIVE_OPPORTUNITIES=1 bun run test:e2e --workers=1 e2e/research/opportunities.live.spec.ts
```

先停止其他开发服务，避免测试复用错误的资料库。现有 Chromium 和默认目录见[本机开发](../operations/development.md)。普通测试不主动启用实测。

离线回放按完整请求匹配，输入变化时拒绝沿用旧结论。`--live-missing` 单独写入新记录并区分复用和新增调用，本组输入全部变化时最多需要 13 次。修改提示词或服务商后，使用 `--live` 进行全新验证。

Sprint 2.5 起记录提示词契约摘要、模型名和生成参数。缺少契约或契约不同的录制会被拒绝。复现本轮历史结果用提交 `6120750`，后续实验见[语义评估](semantic-assessment.md)。

## 结果与局限

### 原文与岗位

- 服务商的 16,000 单位摘录截断于第 50 行，得到 49 个候选，跳过一个残行，25 个资格单元格为空。核对 PDF 后发现第 46 行的名额列混入标题片段。[早期识别](opportunity-resolution.md)的 318 处匹配没有发现错列。修正后暂不使用该名额，保留 317 处引文和 48 个可评估岗位。
- 完整 PDF 共 6 页、55 个编号行，27 个要求单元格为空。五批分别读取 12、12、12、12 和 7 行，保留 358 处标题、组织和字段原文。另对照第 5、6 页版面。位置指向规范化文本，不表示 PDF 像素。
- 三个抽查岗位的导师各自独立。第 1 行说明了背景偏好，第 3 行没有要求，第 55 行要求物理科学或工程背景。三行均缺少参与日期，2027 年可否参加仍未知。2026 年旧公告与 2027 年要求冲突，FuSEP 对本地学生是否适用仍未解决。实习在读年限按选拔时点核对。

### 模型运行

初次正文抽取有三份单独公告因标题重复而遗漏。改用唯一标题行定位后，五份公告均识别成功。完整运行包括 5 次识别和 8 次评估。以下为当时的单次测量，没有新增 Exa 调用，模型额度成本未知。

| 运行 | 首份评估 | 耗时 | 结果 |
| --- | --- | --- | --- |
| 首轮整合 | 43.761 秒 | 63.221 秒 | 17 项状态通过，离线回放通过。耗时从表格检查后算起，含两批串行识别。 |
| 同范围复测 | 56.143 秒 | 82.497 秒 | 17 项通过。新增导师、背景、费用、在读年限和截止时间的字段与原文检查，首轮录制在材料列表修正前也通过了这些检查。 |
| 首次列表修正后全新运行 | 34.845 秒 | 42.260 秒 | 17 项通过。 |
| 最终全新运行 | 48.184 秒 | 56.887 秒 | 13 次新调用，8 条记录、17 项检查通过。最终 5 份本机录制均可离线通过，包括 3 份全新和 2 份混合运行。 |

另一次 13 次调用的运行中，FuSEP 本地资格仍为未知，但 17 项证据检查有一项失败。引文止于推荐信，遗漏了下一项护照要求。当时的列表扩展补回了该提示，后来由 [ADR 0007](../adr/0007-opportunity-evidence.md) 所指的语义判断方案替代。输入改变后原回放失配，混合运行复用 12 份答复、新增 1 次评估，随后离线通过全部检查。

合成的多角色和豁免样例又暴露出自动延长列表可能串用条件。当时改为只延续相邻且没有新限定语的材料名称，两份受影响的录制各需更新一次评估，最初两份录制仍可直接复用。以上重复试验使用同一组案例，不能作为独立样本。

### 浏览器核查

竞赛两份公告都支持个人报名及相同截止时间。操作者人工归组，分别保留引用，恢复时两份结果都在。早期断言要求恰好两处引用，但一次运行给出了第三处有效的提交说明。随后逐一打开每条引用、核对版本、范围和高亮，并要求两个来源都支持个人报名。未证明自动归组召回率。

另一次真实浏览器检查发现模型把第 55 行未提及的偏好判成违反，当时增加了缺失保护并保留回归样例。真实检查还覆盖人工复核、末行定位、桌面与手机、保存与恢复。中断、重试和冲突由独立的确定性测试覆盖。
