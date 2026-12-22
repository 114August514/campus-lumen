# Magpie 网关

[ADR 0002](../adr/0002-ai-runtime.md) 记录选型与职责。[本机开发](development.md)说明应用端如何配置。

## 启动和核对

在仓库外准备私有环境文件，用至少 16 个字符的随机值设置 `MAGPIE_WEB_KEY`，替换以下示例路径。镜像、端口、持久卷和健康检查以 [Compose 文件](../../compose.magpie.yaml) 为准。

```sh
docker compose --env-file /path/to/private/magpie.env -f compose.magpie.yaml up -d
docker compose -f compose.magpie.yaml --env-file /path/to/private/magpie.env ps
```

确认容器健康。管理界面的登录密钥和应用调用凭据分开使用。两个端口默认只监听回环地址，配置和登录状态保存在命名卷中。跨主机部署应使用经过认证的加密通道，禁止直接公开管理端口。

在管理界面的 Providers 页面登记已授权服务。为 Campus Lumen 创建独立的客户端凭据，按[配置示例](../../.env.example)设置本机应用。经认证查询 `/v1/models`，使用返回的模型标识。

## Qoder CN 接入

开发实验使用社区适配器，由操作者完成设备授权。适配器并非官方公开推理接口，个人订阅不能自动视为共享部署许可。初次核对时，陈旧的模型名曾导致 HTTP 400，刷新供应商目录后恢复。

以下第一条命令查看对应服务的模型，第二条会使用已配置的模型并可能计费，须先核对授权与预算。

```sh
docker exec magpie-gateway magpie provider models qoder-cn
bun run experiment:model-runtime
```

[历史验证记录](../experiments/model-runtime.md#magpie)仅描述当时的环境。

## 回退

先验证[本机备用网关](local-qoder-gateway.md)或已授权的 Vlab 端点，再一并恢复目标地址、该服务的凭据和匹配的模型标识，重启本机应用。
