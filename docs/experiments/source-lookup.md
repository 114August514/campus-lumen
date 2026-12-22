# 本机查找来源

2026-12-21 · [#54](https://github.com/114August514/campus-lumen/issues/54) · 本机开发版

这是固定目录版本的验证记录。[如何查找和授权](../guide.md#个人渠道)、[本机工具配置](../operations/development.md#查找来源)和[匿名阅读器](../operations/public-reader.md)分别说明现行操作。平台接入范围见[数据目录](../../data/README.md)。

## 首轮实测情况（固定目录版本）

共 150 个普通入口、25 个聚合入口，按完整网址去重后为 172 个。当时只开放了其中 30 个静态入口与 2 个匿名渲染入口。其他目录地址当时仅用于经确认的网页研究。

从 50 个公开候选中首次核对了 28 个可直接提取正文的入口。另找到了[中科院研究单位名录](https://www.cas.cn/zz/jg/ys/yj/)和[软件所人才招聘](https://www.iscas.ac.cn/rcdw/rczp/)的有效地址。[清华自然语言处理实验室](https://nlp.csai.tsinghua.edu.cn/jobs)及其[科研团队职位页](https://nlp.csai.tsinghua.edu.cn/jobs/category/research_team)改用独立、无登录、启用沙箱的无头 Chromium。仅加载同源只读资源，不点击、不滚动翻页、不运行账号浏览器。页面结构不符时不保存。拒绝访问、证书失败、验证码和登录墙不会触发渲染重试。个别页面只能看到加载提示，未收录。当时的目录按页指定读取方式，未开放自填网址。自填网址的后续实测限制见 [#72](https://github.com/114August514/campus-lumen/issues/72)。

已通过真实浏览器保存中科院心理研究所招聘栏目和清华科研团队职位页，刷新后在资料库重新找到对应版本。个人渠道用同一公开示例词，在另开的临时浏览器里各查询小红书和 B 站一次。两站均返回三个标题，分别取得首条笔记文字和首条视频简介。没有读取字幕、视频画面或图片。关闭后本次测试浏览器的本地存储与会话存储均为空。这些实测只覆盖当时的样本，不代表当前登录状态。后续分页、任意选读和长文使用隔离数据验证，没有再次访问个人账号。

其余平台在该轮均未做真实账号验证。需要复查当时的接入方式和读取范围，可查看[该轮的配置与测试矩阵](https://github.com/114August514/campus-lumen/blob/17a8d7e6866e8c94c5e82f2fba4eb0b2eced97fb/docs/experiments/source-lookup.md#首轮实测情况固定目录版本)。

[Agent Reach](https://github.com/Panniantong/Agent-Reach) 在该轮测试中固定选择站点后端，禁用公共检索回退。其余渠道复用 Agent Reach 专有浏览器和 [OpenCLI 适配器](https://github.com/jackwener/opencli/blob/main/docs/adapters/index.md) 的搜索命令。平台接口、登录与工具版本可能变化。公众号渠道仅查询搜狗微信公开文章，非微信聊天。QQ 群消息、历史群文件、邮箱、网盘、教务系统和未确认授权范围的服务未接入。[个人渠道可行性调查](personal-discovery.md)另列。
