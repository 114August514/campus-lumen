# 本机 Qoder 备用网关

以下为 2026-12-17 验证过的备用路径。优先检查现有的 [Magpie 网关](magpie-gateway.md)。使用备用方式前，确认实际服务、端口和凭据匹配。

## 环境

当时独立的 `qoder2api` 工程使用提交 `6f7ecb5`、Python 3.12 虚拟环境以及用户服务 `~/.config/systemd/user/qoder2api-local.service`。只在回环地址 `http://127.0.0.1:18964/v1` 提供兼容接口。服务将消息转交 Qoder，不启动 CLI 代理、规划或工具循环。上游使用非公开协议，服务变化可能影响兼容性。

该网关使用 Qoder 个人访问令牌（PAT）做 Bearer 认证。只在本机受限配置中保存，不得提交或记录。切换端点时同步更换凭据，禁止混用 Magpie 的密钥。

## 检查和管理

按需选用，重启或停止会中断调用。

```bash
systemctl --user status qoder2api-local.service
systemctl --user restart qoder2api-local.service
systemctl --user stop qoder2api-local.service
systemctl --user start qoder2api-local.service
journalctl --user -u qoder2api-local.service -f
```

从仓库根目录核对模型目录。仅在已配置该桥接端点时使用以下命令。命令检查端点后才发送认证请求。

```sh
node --input-type=module <<'JS'
import process from 'node:process';
process.loadEnvFile('.env');
const base = process.env.CAMPUS_LUMEN_LLM_BASE_URL;
const key = process.env.CAMPUS_LUMEN_LLM_API_KEY;
if (base !== 'http://127.0.0.1:18964/v1' || !key) throw Error('请先检查备用网关配置');
const response = await fetch(base + '/models', {
  redirect: 'error',
  headers: { Authorization: 'Bearer ' + key },
});
console.log({ status: response.status });
JS
```

应看到 HTTP 200。若服务地址不同，请先独立核实服务归属。历史数据见[本机网关实测](../experiments/model-runtime.md#本机-qoder-网关)。

## 回退

若已获准使用并验证 [Vlab 转发](../experiments/model-runtime.md#接入范围)，将模型地址切回对应回环地址，同时恢复该网关的凭据和目录中的模型标识。重启应用后再检查，备用服务可停用。
