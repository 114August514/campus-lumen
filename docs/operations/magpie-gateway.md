# Magpie gateway

Campus Lumen uses Magpie as a development deployment dependency, via the
existing Vercel AI SDK OpenAI-compatible client. Keep deployment configuration
in this repository for now; do not fork Magpie, embed a coding-agent runtime,
or introduce a second provider abstraction.

## Deploy

Use the pinned image in the [Compose file](../../compose.magpie.yaml). Create
a private environment file outside Git with a randomly generated
`MAGPIE_WEB_KEY` (at least 16 characters), then run:

```sh
docker compose --env-file /path/to/private/magpie.env -f compose.magpie.yaml up -d
docker compose -f compose.magpie.yaml --env-file /path/to/private/magpie.env ps
```

API: `http://127.0.0.1:3425/v1`. Admin UI: `http://127.0.0.1:3430`.
The UI requires its web key, distinct from API client keys. Both ports are
loopback-bound; the named volume persists configuration and sign-ins.
For deployment across hosts, use an authenticated TLS/VPN path and restrict
admin access. Do not publish the management port directly.

Register an authorized upstream API provider using Magpie's Providers UI.
For the development Qoder CN experiment, the community Qoder provider
was installed and authenticated by the operator through device OAuth.
The community adapter is not an official public Qoder inference API.
Do not assume personal subscription entitlements cover shared deployments.

Create a dedicated client gateway key in Magpie and set the untracked
Campus Lumen environment (see the [configuration example](../../.env.example)). Fetch /v1/models after sign-in
and use the returned provider/model ID, not a guessed display name.
For Qoder CN, the initial catalog contained stale tier names and requests
failed with HTTP 400 until the provider model list was refreshed.

```sh
docker exec magpie-gateway magpie provider models qoder-cn
bun run experiment:model-runtime
```

## Verified 2026-12-17

- Magpie container healthy; authenticated model catalog returned 14 entries.
- Qwen3.8-Flash (`qoder-cn/qfmodel`) streaming chat returned the exact
  smoke-test text with finish reason stop and SSE DONE.
- Application extraction: 3/3 quote-attached proposals, exact offsets,
  zero unanchored; tool loop: two steps, one executed tool, final response.
- The smoke test uses synthetic public evidence, not an accuracy benchmark.
- The Qoder plugin's automatic continuation with Credits remains off.
- Automatic provider fallback, long-running credential renewal, upstream
  cancellation, remote deployment and multi-user access are not yet validated.
- The installed community plugin is not pinned; review its version and
  updates before shared deployment.

## Rollback

The local bridge and VLab were tested as separate endpoints. Verify the
chosen endpoint before switching. Restore the authorized credential and matching model ID for that
endpoint as well as the URL. Magpie client keys cannot authenticate a
different provider. See [local Qoder gateway](local-qoder-gateway.md).
