# 数据目录

| 要维护的内容 | 唯一数据源 |
| --- | --- |
| 普通公开网址、分类、主题和出处 | [public-sources.json](public-sources.json) |
| 跨机构聚合入口、优先级和核查备注 | [public-aggregators.json](public-aggregators.json) |
| 按固定清单读取的网页 | [静态页面](static-pages.json) · [需要渲染的页面](rendered-pages.json) |
| 本机个人检索渠道及适配方式 | [personal-platforms.json](personal-platforms.json) |

[合并目录](../src/search/research-catalog.ts)按完整网址去重。不要为显示分组重排原始数据，调研方案用目录顺序解析来源编号。阅读方式和实测标记不授予访问、外发或发布权限。

[目录查询](../docs/public-sources.md) · [聚合入口筛选记录](../docs/public-aggregators.md) · [资料授权](../docs/adr/0010-research-scope.md#资料授权)

本机采集结果与私有构建目录由 [Git 忽略规则](../.gitignore)排除。不要把原文、账号或浏览器状态写入上述清单。
