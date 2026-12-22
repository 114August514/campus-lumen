# 校外公开信源

在「查找来源 → 公开资料」中按分类浏览，或按站点名、域名、主题查找。目录是发现线索的入口，引用需要另行取得并核对具体页面的正文。

[数据目录](../data/README.md)维护各类入口与读取清单。[聚合信源筛选记录](public-aggregators.md)解释收录理由和抽查范围。

## 在仓库中查询

在仓库根目录执行以下命令。首行列出普通入口，后面分别演示多词筛选、结构化输出和聚合目录查询。

```sh
bun run sources
bun run sources 暑研 瑞士
bun run sources --json 竞赛 建模
bun run sources --aggregators 优先
bun run sources --aggregators --json 科研 暑研
```

[查询命令](../src/search/public-directory.ts)只读本地数据，多个关键词须全部命中。两份目录分别查询，结果数不能直接相加。目录收录和历史可达性不保证今天能读到正文，具体限制见[匿名阅读器](operations/public-reader.md)。

## 来源沿革

2026-12-21 首批入口复用了 [早期公开链接](https://github.com/114August514/campus-lumen/tree/fc9cd33)和既有实验资料，补充了新的校外站点。原网址、同域栏目和更新地址的区别保留在普通入口的 `origin` 字段。USTC-Know 的校内站点另走[校内资料](operations/development.md#校内资料与项目文件)路径。后续补充的院系主页、静态页和渲染入口也按相同数据源维护。
