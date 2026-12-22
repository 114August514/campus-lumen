# Trial public page reader

The trial uses the existing private render socket. The worker connects to a
forced SSH command. There is no public listener. Keep the trial and renderer
as separate users. The render directory must be private and the trial may
connect to the group socket without changing its contents or permissions.

1. Back up both existing scripts. Run `scripts/render-relay.mjs` with Bun as
   the existing forced command. It defaults to `~/run/lookup.sock` or uses
   `LUMEN_RENDER_SOCKET`. Preserve the server-side SSH restrictions.
2. Build the isolated reader with
   `bun build scripts/anonymous-page.ts --target=node --format=cjs --external playwright --outfile=reader.cjs`.
   Place the result and `scripts/render-worker.mjs` in the existing worker
   directory with its Node runtime, sandboxed Chromium, Playwright, SSH
   configuration and fixed-ID render scripts. Restart the worker when idle.
3. On the private socket, verify that `GET /health` reports public support and
   that an invalid target cannot return content. Only then set
   `LUMEN_PUBLIC_READER=1` for the trial alongside `LUMEN_RENDER_SOCKET`.
   Confirm that a reviewed public page saves to the correct trial account.

Only a validated public URL goes to the worker. Each page gets a fresh process.
The worker checks resolved addresses and restricts browser subrequests.
Redirects, login requirements, non-HTML attachments and blocked sites may
prevent reading. The catalog lists discovery targets, not guaranteed content.
In the trial, explicit starting pages use the private reader. Exa still reads
its own search results under the confirmed scope.

To roll back, remove the opt-in flag and restart the trial. Restore the
backed-up relay and worker and reconnect. The fixed-ID routes remain usable
during a staged rollout.
