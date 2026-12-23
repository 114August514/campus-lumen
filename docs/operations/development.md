# 本机开发

这是单人开发环境。前后端都应绑定回环地址，切勿把本机接口反向代理给其他人。多人试用请用[独立试用版](trial.md)。

## 第一次运行

在仓库根目录操作。Bun 版本和可用命令以 [package.json](../../package.json) 为准。仅启动页面和本地接口无需模型或搜索密钥。

```sh
bun install --frozen-lockfile
bun run server:dev
```

在另一个终端的同一目录启动前端。

```sh
bun run dev
```

打开 Vite 输出的本机网址，默认是 [127.0.0.1:5173](http://127.0.0.1:5173)。应能看到提问框。访问同一地址下的 [`/api/health`](http://127.0.0.1:5173/api/health)，检查 `status` 为 `ok`。未配置搜索时 `searchProvider` 为 `null`。配置标志只说明启用了相应功能，不能证明上游可用。

前端能打开但请求失败时，先检查[本机服务](../../src/server/index.ts)和 [Vite 代理](../../vite.config.ts)的端口是否一致。如果修改后端 `PORT`，请在启动前端的终端把 `CAMPUS_LUMEN_API_PORT` 设为同一个端口。

## 按需启用服务

将需要的配置写入仓库根目录下未跟踪的 `.env`，修改后重启后端。参考[配置示例](../../.env.example)，勿覆盖已有文件。服务密钥仅供后端使用，不放进浏览器、命令行参数或 Git。

| 需要的能力 | 配置方式 |
| --- | --- |
| 对话和研读 | 设置模型服务地址、模型标识及服务要求的凭据。参见 [Magpie](magpie-gateway.md)、[备用 Qoder 网关](local-qoder-gateway.md)和[模型配置读取](../../src/ai/provider.ts)。 |
| 互联网检索和正文获取 | 提供 Exa 服务凭据。自定义 `EXA_BASE_URL` 时，确认兼容[搜索](../../src/search/exa-provider.ts)与[正文获取](../../src/search/exa-content-provider.ts)。[查询扩展](../experiments/search-planning-benchmark.md)默认关闭。 |
| 只读浏览已有公开快照 | 将 `CAMPUS_LUMEN_PUBLIC_SNAPSHOTS` 指向可信的公开快照目录。已有文件可离线查看。新建样本和回放见[公开快照实验](../experiments/search-provider.md#公开快照采集与回放)。 |
| 隔离新增网页快照 | 用 `CAMPUS_LUMEN_SOURCE_STORE` 指定独立可写目录。默认路径见[快照存储](../../src/server/source-store.ts)。公开资料库不得混入校内受限资料或个人账号内容。 |

## 校内资料与项目文件

复用已安装依赖的独立 USTC-Know 项目和 uv。设置 `CAMPUS_LUMEN_KNOW_PROJECT` 指向该项目根目录，即可接入[本机文件解析](../../scripts/read-file.py)。校内检索还需将 `CAMPUS_LUMEN_CAMPUS_STORE` 指向已授权的独立资料目录。

已有合格子集时直接使用。需要从获准的原快照生成本机子集时，先设置 `KNOW` 为 USTC-Know 项目根目录、`ID` 为原快照完整标识、`DEST` 为原数据目录之外尚不存在的私有目录。不要修改上游索引。

```sh
uv run --offline --no-sync --project "$KNOW" python -B scripts/prepare-campus.py "$KNOW/data" "$ID" "$DEST"
```

[准备脚本](../../scripts/prepare-campus.py)核验上游快照、索引和知识层，在建索引前排除受限或不完整记录。检查输出的 `snapshot` 和 `eligible`，确认目标目录包含 `lumen.json`。将服务指向该目标目录后重启，搜索一项已知公开资料并打开原文。版本不符时应先检查[读取契约](../../scripts/know-local.py)，不要跳过校验。

按[资料授权边界](../adr/0010-research-scope.md#资料授权)使用新子集。默认仅限本机。获准处理所选公开资料时，可将 `CAMPUS_LUMEN_PUBLIC_MODEL_SNAPSHOT` 固定为**输出子集**的完整标识，不自动跟随新版本。读取时[服务端](../../src/server/campus.ts)再次检查所选范围，整批都允许外发且用户本次确认后才可分析。[历史取样与实测](../experiments/campus-local.md)只描述当时的输入。

## 查找来源

`CAMPUS_LUMEN_LOCAL_ORIGIN` 必须与浏览器中的本机来源完全一致，包括协议和端口，例如 `http://127.0.0.1:5173`。未配置时不启用本机查找入口。其余选项由[渠道适配器](../../src/server/channels.ts)读取。

- 公开网址使用[匿名阅读器](public-reader.md)。不连接外部阅读器时，固定入口取决于[静态清单](../../data/static-pages.json)和[渲染清单](../../data/rendered-pages.json)。
- 本机浏览器需要可见桌面、支持 TypeScript 类型擦除的 Node.js、Playwright 和可用沙箱的 Chromium。将 `CAMPUS_LUMEN_CHROMIUM` 指向可执行文件。[本机浏览器](../../scripts/site-browser.mjs)为每个网站保留独立的浏览器数据，保存在当前用户的 `~/.local/share/campus-lumen/sites/` 下。若系统解析结果不可用，用户可单独同意由 Cloudflare 解析域名。
- Agent Reach 使用专用环境。将 `CAMPUS_LUMEN_REACH_HOME` 指向包含 `.venv/bin/agent-reach` 的独立目录，准备同一环境的 Python、uv 和工具管理的 OpenCLI。登录由用户在专用工具中完成。[各平台的读取范围](../../data/personal-platforms.json)取决于适配器。不要把日常主目录或通用浏览器配置交给适配器。

[个人渠道的操作与授权](../guide.md#个人渠道)和[历史实测](../experiments/source-lookup.md)分别说明如何使用和验证过什么。

## 验证

运行 `bun run check` 依次检查 Prettier 格式、Oxlint 静态规则、TypeScript 类型和单元测试。需要自动排版时执行 `bun run format`。

```sh
bun run check
bun run build
bun run test:e2e
```

浏览器测试需要 Chromium。可用 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指向现有安装，或按[持续集成配置](../../.github/workflows/ci.yml)准备浏览器。执行前先停掉正在运行的开发服务。[Playwright 配置](../../playwright.config.ts)在本机可能复用已有服务。用干净副本和隔离配置运行测试，避免访问有个人数据的资料库。需联网或调用模型的验证见[实验索引](../experiments/README.md)。

## 验证约定

- 从上面的确定性检查开始。产品行为变化需选用真实的跨领域问题。界面改动还要在真实浏览器核对操作与截图。
- 标清合成样本、历史录制、离线回放和实时调用。复现时使用指定输入版本，保留原始失败和未覆盖项。实时命令可能外发资料并产生费用，先核对授权与预算。
- 单独报告引用位置、语义正确性和学生实际收益。浏览器自动化与操作者走查不能代替独立评测或学生无指导试用。记录首次有用结果的等待时间和最终成果的可用性。
- 遇到失败，先排查输入质量、证据范围、模型、提示词、上下文、契约和程序逻辑。用新样本评估前固定提示词和行为，保持样本独立，禁止把评测答案写入生产逻辑或提示词。
- 答辩按完整体验验收，从首次提问、需求澄清、检索、研读、比较、核查，到带引用的可保存成果和后续追问。保留带日期案例、截图、耗时、局限与明确标注的离线回放，在断网环境演练备用视频。原始材料和私有产物留在仓库外。
