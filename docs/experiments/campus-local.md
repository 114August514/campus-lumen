# 校内资料本机接入

2026-12-18 · [任务 #44](https://github.com/114August514/campus-lumen/issues/44) · [前端基线 #43](https://github.com/114August514/campus-lumen/pull/43)

本轮只读使用 [USTC-Know 的指定提交](https://github.com/114August514/ustc-know/tree/2f7b19e0c53a8a56716be81ec7185e8718fb0044)及获准的上游产物。两个项目独立维护，没有改写上游代码或数据。

[使用与核对原文](../guide.md#找到可核对的资料) · [本机接入与授权](../operations/development.md#校内资料与项目文件)

## 授权复用既有快照

[任务 #48](https://github.com/114August514/campus-lumen/issues/48) 获准在本机研究中复用既有语料。该轮使用原快照前缀 `ba39fd4d`、SQLite 索引版本 2 和知识层版本 8。通过 USTC-Know 核对原件后生成独立子集，未重新爬取站点。取样数和格式分布见[持续研究验证](continuous-research.md#复用及边界)。以下保底样本另行采集，不能与该子集相加。

## 保底版本的实际范围

本次从校方公开页面重新采集，复用 USTC-Know 的站点配置、受限额约束的
collect_site、Article 正文提取、快照、SQLite、Knowledge 和 ask。
操作者限定了允许的 HTTPS 地址，未携带登录态，排除了动态页脚、无有效正文的
流程图页和不适合本次范围的页面。113 条新记录中，54 份 HTML 正文进入单独的本地索引。
教务处 34，图书馆 5，超级计算中心 7，网络信息中心 2，Vlab 6。
39 份有可识别的发布日期，从 2014-06-26 到 2026-11-25。其余未推定日期。
只读网页正文。没有接入附件原件、历史私库、校内认证内容或虚构课程演示数据。

## 保底样本的复现条件

该轮用 USTC-Know 的 snapshot-build、index-build 和 knowledge-build 生成独立的 full 快照、索引与知识层。保留原 `lumen.json` 和完整文档集合，`allowExternalModel` 为 false。没有接入 USTC-Know 的 FastAPI 发布入口。

[读取工具](../../scripts/know-local.py)通过标准输入接收查询和所选版本。[服务端](../../src/server/campus.ts)按文档标识、正文摘要和原文范围校验摘录，将 Unicode 码点位置转换成 JavaScript 的 UTF-16 偏移。复测需要原资料目录，仓库只提供[合成回归测试](../../tests/campus.test.ts)。

## 核查记录

固定快照 `3a9dd21f79170737bc51887504c033b4d60152ec957a5bb5f4e89bd2414ec461`。
实际 Chromium 操作检索“转专业”命中 4 份，选择
[教务处 2026 年秋季通知](https://www.teach.ustc.edu.cn/notice/notice-teaching/20700.html)
与[学籍异动说明](https://www.teach.ustc.edu.cn/service/svc-student/13804.html)，
5 条引文均能定位，保存、下载、刷新和手机宽度下重新打开成功。
该次浏览器操作只放行健康检查和本机校内接口。属于操作者验证，未开展学生独立试用。
本地检索依赖词面命中，摘录不能替代人工核对，也没有测量完整召回率。
