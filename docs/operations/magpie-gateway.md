# Magpie gateway

[ADR 0002](../adr/0002-ai-runtime.md) explains the gateway choice.
Use this page to configure the development gateway. For the application
itself, see [local development](development.md).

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

The [recorded gateway checks](../experiments/model-runtime.md#magpie)
describe the tested environment. The model experiment uses the configured
provider and can incur charges.

## Rollback

The local bridge and VLab were tested as separate endpoints. Verify the
chosen endpoint before switching. Restore the authorized credential and matching model ID for that
endpoint as well as the URL. Magpie client keys cannot authenticate a
different provider. See [local Qoder gateway](local-qoder-gateway.md).
