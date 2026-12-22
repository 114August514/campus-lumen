# Local Qoder OpenAI-compatible Gateway

Updated: 2026-12-17

## Runtime

This previously verified bridge is retained as a fallback. The current development default is [Magpie](magpie-gateway.md).

- Base URL: `http://127.0.0.1:18964/v1`
- User service: `qoder2api-local.service`
- Unit: `~/.config/systemd/user/qoder2api-local.service`
- Source checkout: `~/Projects/qoder2api`
- Source revision: `6f7ecb5` (same revision deployed on VLab)
- Python: 3.12 virtual environment in the source checkout
- Bind address: loopback only (`127.0.0.1`)
- Authentication: the OpenAI-compatible client's Bearer key is the Qoder personal access token (PAT); Campus Lumen reads it from the ignored local `.env` file.

The bridge does not launch `qoderclicn`, the Qoder Agent SDK, or a local Agent Runtime. It accepts OpenAI-compatible `/v1/models` and `/v1/chat/completions` requests and translates them to Qoder's native chat service. Incoming OpenAI messages, including caller-supplied system/developer/user messages, are mapped by the bridge. No CLI Agent prompt, workspace instructions, CLI tool loop, or CLI session is inserted.

The upstream Qoder service may still apply service-side behavior that is not exposed as a raw base-model API contract. This bridge is based on the existing `qoder2api` private-protocol adapter deployed on VLab, not a documented official raw-inference HTTP API. It may need maintenance if Qoder changes its private protocol.

## Service operations

```bash
systemctl --user status qoder2api-local.service
systemctl --user restart qoder2api-local.service
systemctl --user stop qoder2api-local.service
systemctl --user start qoder2api-local.service
journalctl --user -u qoder2api-local.service -f
```

From the repository root, check the model catalog without printing the PAT. Use only a credential intended for this local bridge.

```bash
node --input-type=module <<'JS'
import process from 'node:process';
process.loadEnvFile('.env');
const key = process.env.CAMPUS_LUMEN_LLM_API_KEY ?? '';
const response = await fetch('http://127.0.0.1:18964/v1/models', {
  headers: { Authorization: 'Bearer ' + key },
});
const body = await response.json();
console.log({ status: response.status, models: body.data?.map((model) => model.id) });
JS
```

## Verification on 2026-12-17

- `qoder2api`: 25 unit tests passed.
- `GET /v1/models`: HTTP 200; 13 live Qoder models returned.
- `POST /v1/chat/completions`: streaming request through Qwen3.8-Flash returned the exact smoke-test response `LOCAL_PROXY_OK`.
- Campus Lumen: `bun run check` passed (94 tests, 335 assertions); `bun run build` passed.
- The tested service ran under the user systemd manager and listened only on loopback.

## Rollback to VLab

If your authorized VLab tunnel is running at `http://127.0.0.1:18963/v1`, set `CAMPUS_LUMEN_LLM_BASE_URL` to that URL, `CAMPUS_LUMEN_LLM_MODEL` to a model ID returned by that gateway (e.g. `Qwen3.8-Flash`), and supply its authorized API key rather than the Magpie gateway key in the ignored local `.env`. Restart the Campus Lumen process. The local bridge can remain installed but stopped.

## Credential handling

Do not add PATs to this document, source control, shell command arguments, or logs. Keep `.env` local with restrictive permissions; it is ignored by Git.
