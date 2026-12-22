# 公开来源采集与回放

[采集程序](run.ts)只使用[实验清单](catalog.ts)中事先选定的公开页面。它用于验证正文提取和精确定位，不会抓取[产品目录](../../data/README.md)中的所有站点。

先完成[本机准备](../../docs/operations/development.md#第一次运行)。在仓库根目录按需要选择以下一种方式。

## 回放已有快照

```sh
bun run pilot:public -- --replay public-ABC123 本科生 报名
```

将 `public-ABC123` 换成已有采集目录的名称。回放只读取本机文件，不联网。缺少快照时不能把新抓取的内容当作原版本。

## 采集新的公开样本

确认允许访问实验清单中的公开网址后执行。可在命令后加 `-- 本科生 报名` 等字面查询词。

```sh
bun run pilot:public
```

程序输出目录保存在被 Git 忽略的 `data/captures/` 下。摘要值和偏移量对应规范化正文。动态页面、特殊编码、附件和未提取的内容可能缺失。字面命中仅用于诊断，不能证明适用性、时效或召回率。

[把可信快照接入本机服务](../../docs/operations/development.md#按需启用服务) · [其他实验](../../docs/experiments/README.md)
