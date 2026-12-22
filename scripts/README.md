# 脚本导航

在仓库根目录按对应说明运行。应用内部调用的适配脚本按服务的授权范围工作。

| 用途 | 入口 | 配置或复现 |
| --- | --- | --- |
| 校内资料 | [生成独立子集](prepare-campus.py) · [只读查询](know-local.py) | [本机接入](../docs/operations/development.md#校内资料与项目文件) |
| 文件与原文 | [文件解析](read-file.py) · [共用摘录](local_excerpt.py) · [摘录测试](test_local_excerpt.py) | [文件使用范围](../docs/adr/0010-research-scope.md#资料授权) |
| 公开网页 | [匿名读取](anonymous-page.ts) · [固定页面渲染](render-public.mjs) · [中继](render-relay.mjs) · [工作进程](render-worker.mjs) | [匿名阅读器](../docs/operations/public-reader.md) |
| 个人渠道 | [按次查询](personal-query.py) · [本机浏览器](site-browser.mjs) | [本机配置](../docs/operations/development.md#查找来源) · [授权步骤](../docs/guide.md#个人渠道) |
| 试用邮件 | [验证码投递](trial-mail.py) | [试用版运维](../docs/operations/trial.md) |
| 研究验证 | [查询扩展](search-planning-benchmark.ts) · [端到端实测](live-vertical-slice.ts) | [实验索引](../docs/experiments/README.md) |

其他实验程序在 [experiments/](../experiments/) 下。可用的 Bun 命令以 [package.json](../package.json) 为准。
