# 匿名网页读取

[本机版](development.md#查找来源)和[试用版](trial.md)共用[匿名阅读器](../../scripts/anonymous-page.ts)。部署前先确认访问授权，备份要替换的程序。按[资料授权边界](../adr/0010-research-scope.md#资料授权)只传递经校验的公开网址。

## 生成阅读器

在仓库根目录构建，产物保留在 Git 忽略的目录中。

```sh
mkdir -p data/private
bun build scripts/anonymous-page.ts --target=node --format=cjs --external playwright --outfile=data/private/reader.cjs
```

目标环境需要 Node.js、Playwright 和启用沙箱的 Chromium。按调用端约定将产物安装到现有 Vlab 渲染目录，注意两种入口使用的文件名不同。

| 使用方 | Vlab 文件名 | 传输和启用方式 |
| --- | --- | --- |
| [本机直连](../../src/server/services/link-reader.ts) | `reader-56.cjs` | 使用已核验主机密钥的 SSH 别名 `vlab`，通过标准输入传递网址。配置本机访问来源后，设置 `CAMPUS_LUMEN_VLAB_READER=1` 并重启本机后端。 |
| [受邀试用版](../../scripts/render-worker.mjs) | `reader.cjs` | 独立工作进程经受限 SSH 命令连接私有套接字，按下节配置。 |

## 试用版私有中继

1. 用 Bun 运行现有 SSH 强制命令指向的[中继脚本](../../scripts/render-relay.mjs)。保留服务器端 SSH 限制。套接字默认位置见该脚本，也可指定 `LUMEN_RENDER_SOCKET`。不给中继开放公网端口。
2. 使用不同账号运行试用服务和中继。只给试用服务连接套接字的组权限，不允许它修改渲染目录和套接字权限。
3. 将阅读器、[工作进程](../../scripts/render-worker.mjs)和原固定页面的配置与脚本放在 Vlab 工作目录。替换工作进程时，等空闲后再重连。
4. 在私有套接字上检查 `GET /health` 的 `ready` 与 `public` 均为真，并验证非公开目标无法返回正文。再向试用服务提供 `LUMEN_RENDER_SOCKET` 并设置 `LUMEN_PUBLIC_READER=1`，重启服务。只有套接字且未开启此选项时，保留原固定页面模式。
5. 在隔离试用身份下核对用户明确选定的公开页面只进入当前账号。该操作可能消耗试用次数。深度研究中，[试用版](../../src/server/trial.ts)只把指定起始页交给匿名阅读器，搜索结果仍由 Exa 获取。本机直连启用后，[研究流程](../../src/server/services/investigation.ts)也可用该阅读器读取检索发现的网页。

## 失败与回退

[读取实现](../../src/server/public-fetch.ts)检查解析结果并固定连接地址。浏览器只允许通过检查的同源子请求。跳转、跨域脚本、登录限制、证书异常及非网页附件都可能导致未取得正文。网络失败本身不能作为需要登录的依据。排查样本见 [#72](https://github.com/114August514/campus-lumen/issues/72)。

出现异常时关闭对应入口的启用选项，重启应用，恢复此前备份的阅读器及本次改动过的中继脚本。若替换过工作进程或中继，重连并复查固定页面和套接字状态。
