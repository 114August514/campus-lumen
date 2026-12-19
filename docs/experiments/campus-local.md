# 校内资料本机接入

2026-12-18。关联 #44，基于前端草稿 #43。Campus Lumen V2 与
[USTC-Know V2](https://github.com/114August514/ustc-know/tree/2f7b19e0c53a8a56716be81ec7185e8718fb0044)
分别维护。后者的 main 已合入 rewrite/v2，本轮没有修改它的代码或数据。

## 体验方式

在首页输入“转专业”，点「校内资料」。标题打开对应版本，右侧的「分析」提取与问题相关的原句。
勾选多份后点「对照原文」。点编号查看高亮位置。保存后可以在同一浏览器、同一端口打开，
也可以下载 Markdown。搜索结果的发布日期、采集时间、原始链接和版本各有不同含义。
旧规定不能代表现行规则。没有相关摘录时仍可查看原文。

## 授权的本机复用版本

#48 开始，项目负责人明确允许本机研究复用既有全量语料。使用 USTC-Know 自带工具对照快照、
SQLite 2 与知识层 8。运行 `uv run --offline --no-sync --project "$KNOW" python -B scripts/prepare-campus.py "$KNOW/data" "$ID" "$DEST"`。
选择原全量 ba39fd4d 的完整快照 ID 和独立、尚不存在的输出目录。原件和原索引保持只读。
本机子集在索引前剔除受限记录、标有访问说明的记录、未完成或空的解析、不符合当前来源链接约束的文档。
沿用原系统的语料转换、检索排序、去重、日期和原文定位。没有重新爬取这些网站。
来自校内库的资料受双门禁约束：必须同时满足语料授权记录 `allowExternalModel: true` 与用户显式授权，才允许发给外部模型。当前历史校内语料的授权记录为 `allowExternalModel: false`，即使客户端传入 `useModel: true` 也不会触发外部模型调用，检索与原文摘录全部在本机完成。设置服务端
CAMPUS_LUMEN_CAMPUS_STORE 指向这个子集。正文保留原有解析范围，不等于附件原件。

## 保底版本的实际范围

本次从校方公开页面重新采集，复用 USTC-Know 的站点配置、受限额约束的
collect_site、Article 正文提取、快照、SQLite、Knowledge 和 ask。
操作者限定了允许的 HTTPS 地址，未携带登录态，排除了动态页脚、无有效正文的
流程图页和不适合本次范围的页面。113 条新记录中，54 份 HTML 正文进入单独的本地索引。
教务处 34，图书馆 5，超级计算中心 7，网络信息中心 2，Vlab 6。
39 份有可识别的发布日期，从 2014-06-26 到 2026-11-25。其余未推定日期。
只读网页正文。没有接入附件原件、历史私库、校内认证内容或虚构课程演示数据。

## 本机契约与复现

1. 在独立的 USTC-Know 项目准备已安装依赖的 uv 环境。本轮使用的提交见上。
   保底版本只使用当时新选定的公开材料。网页可达性本身不授予再发布或模型权限。
2. 对选定材料使用 USTC-Know 的 snapshot-build、index-build 和 knowledge-build，
   保持各自的 full 快照目录布局。目录下分别为 snapshots、indexes、knowledge。
   仅使用专用本机目录。lumen.json 保存 version 字段 campus-public-local-v1、
   snapshot 字段的完整快照 ID、全量 document_id 列表 documents 和
   allowExternalModel 字段 false。它仅限定本次本机选择，不能用作发布审批回执。
   不得把历史材料、受限内容或虚构演示语料伪装成经审批的公开发布版本。
3. 在 Campus Lumen V2 设置 CAMPUS_LUMEN_KNOW_PROJECT 和
   CAMPUS_LUMEN_CAMPUS_STORE，分别指向上述项目和本机独立目录。
   使用回环地址运行 bun run server:start、bun run build 和 bun run preview。
   未配置时保留原有互联网检索路径。不要代理到公网。
4. 运行 bun run check 与 bun run test:e2e。自动测试使用合成资料。
   复测真实案例需要保留对应本机目录。Git 不包含语料、账户、机器配置或本机路径。

读取接口只通过标准输入传递查询与已选版本。受信任的本机进程在检索前核对
完整快照、文档集合、索引和来源类型。使用现有检索库处理查询，没有启动新的常驻服务。
USTC-Know 的正式 FastAPI 发布入口需要另外批准的投影和回执，本次没有接入该入口。
本机摘录按文档、正文摘要和原文位置校验，转换 Unicode 码点和 JavaScript UTF-16 偏移。
阅读版本单独保留，不进入外部模型的来源列表。校内请求不自动转给 Exa。
浏览器的联网检索和普通模型研读仍各自独立。用户主动另行输入的文字遵循相应发送界面的提示。

## 核查记录

固定快照 `3a9dd21f79170737bc51887504c033b4d60152ec957a5bb5f4e89bd2414ec461`。
实际 Chromium 操作检索“转专业”命中 4 份，选择
[教务处 2026 年秋季通知](https://www.teach.ustc.edu.cn/notice/notice-teaching/20700.html)
与[学籍异动说明](https://www.teach.ustc.edu.cn/service/svc-student/13804.html)，
5 条引文均能定位，保存、下载、刷新和手机宽度下重新打开成功。
该次浏览器操作只放行健康检查和本机校内接口。属于操作者验证，未开展学生独立试用。
本地检索依赖词面命中，摘录不能替代人工核对，也没有测量完整召回率。
