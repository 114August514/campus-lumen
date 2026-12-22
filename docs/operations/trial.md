# 受邀试用版

## 登录与额度

使用邀请账号登录。部署方启用邮件验证后，也可用符合[注册规则](../../src/server/registration.ts)的邮箱登录，首次验证成功时注册。试用截止时间由部署方设置。共享设备上建议使用隐私窗口，退出前先下载重要成果。

首批完成邮箱验证的账号按注册顺序取得不限次资格，重复登录不占新名额。普通邀请账号不参与。其余账号共用每日与累计两层限制，界面显示剩余可用次数。不限次数的账号仍受并发限制和外发授权约束。

| 要核对的行为 | 权威实现 |
| --- | --- |
| 邮箱范围、免限名额及注册顺序 | [注册与席位](../../src/server/registration.ts) · [注册测试](../../tests/registration.test.ts) |
| 每日和累计额度、同账号并发 | [用量计算](../../src/server/web-trial.ts) · [隔离测试](../../tests/trial.test.ts) |
| 每个操作是否计费、研究续跑如何计次 | [试用路由](../../src/server/trial.ts) |

校内检索和对照原文不扣联网次数。模型分析、网页读取和搜索等操作可能扣次，深度研究按确认执行的剩余轮次计算。失败请求也可能已计入用量。

## 发布前准备

1. 核对获准的目标提交及其[持续集成](../../.github/workflows/ci.yml)。从该提交的干净检出目录执行 `bun install --frozen-lockfile` 和 `bun run build:trial`。
2. 检查[构建脚本](../../package.json)输出目录 `data/private/trial-build/` 中的 `guest.js`、`public/index.html`、`public/login.html` 和对应静态资源。把版本标识与校验清单一起放入独立发布目录。
3. 对默认内嵌校内读取方式，在发布目录的 `scripts/` 下准备 [know-local.py](../../scripts/know-local.py)、[local_excerpt.py](../../scripts/local_excerpt.py) 和匹配的 USTC-Know 依赖。启用邮件验证时另带 [trial-mail.py](../../scripts/trial-mail.py)。服务环境需能离线运行 uv 和选定的 Python。
4. 以独立服务账号运行。工作目录用于持久化状态，与发布目录分开。保留 `trial-registrations.sqlite`、`trial-counts.sqlite`、`workspace/` 和 `versions/`。只允许服务读取已获发布授权的校内子集。试用版不开放项目文件和个人登录工具。核对[资料授权](../../CONTEXT.md#资料授权)后再启用对应服务。
5. 反向代理须限制受信任的主机名、终止 HTTPS 并重写转发头。仅代理到回环服务，让请求体限制与[服务入口](../../src/server/trial.ts)的 `maxRequestBodySize` 匹配，避免代理提前拒绝研究进度。不要将整个发布目录设为静态站点根目录。

| 服务配置 | 作用 |
| --- | --- |
| `CREDENTIALS_DIRECTORY` | 服务管理器提供的私有凭据目录。需要 `members`、`search`。可选 `trial-model` 和 `outbound` 分别启用[模型](../../src/server/trial-model.ts)和[邮件](../../src/server/deliver.ts)。 |
| `TRIAL_STOP_FILE` | 内容是试用截止时间的 Unix 秒数。文件缺失、值异常或已到期时先核对试用安排。 |
| `CAMPUS_LUMEN_CAMPUS_STORE` | 试用版允许使用的校内资料目录。发布前核对来源和投放范围。 |
| 匿名网页读取 | 按[私有中继说明](public-reader.md)核验后启用。 |

## 切换与回滚

- **先备份**。保留旧程序、版本、校验清单及服务配置。对注册和用量数据库做一致性备份并检查完整性。备份应仅管理员可读，留在受控环境中。
- **再切换**。通知在线用户重启后需要重新登录。停止服务，保存完整工作目录副本，包括数据库、工作区和引用版本。保留上一发布目录，切换到新目录后启动服务。服务入口为 `bun --no-env-file /path/to/release/guest.js`，运行时仍由服务管理器传入配置。
- **验收**。在试用有效期内，公开登录页与其静态资源应返回 200，未登录访问 `/api/health` 应返回 401。核对运行版本与清单。在隔离身份下确认工作区、额度显示和公开校内检索。涉及付费服务时另行确认预算。
- **失败回滚**。停止新实例，切回已核验的旧程序和匹配配置，启动并重复上述检查。匿名阅读器如有更改，按其独立步骤回退。先保留当前数据，避免用历史副本覆盖新注册和新成果。只有确认需要恢复数据时才使用对应的备份。
