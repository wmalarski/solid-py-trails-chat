# Deploy

```bash
pnpm deploy
```

Order matters: the Python service is deployed before the entry Worker so the
`CHAT` binding target already exists. Under the hood this runs:

1. `pnpm --filter @app/web build` (runs `tsc --noEmit` and `vp build`)
2. `uv run --project services/chat-python pywrangler deploy`
3. `wrangler deploy` in `apps/web`

`@cloudflare/vite-plugin` is pinned to the stable v1 line. v2 is still beta and
replaces `wrangler.jsonc` with `cloudflare.config.ts` plus the `cf deploy` CLI;
revisit when it reaches general availability.

The gateway's `wrangler deploy` automatically uses the build output configuration
that `vite build` writes, so do not deploy the source config directly.

Access is an account-level Cloudflare resource, so `pnpm deploy` does not create
or update it. Configure the Worker-level Access application once in the
dashboard (or with the Access API) before pointing users at the deployment.

## Configure Cloudflare Access

1. Enable Zero Trust and note the team domain
   (`https://<team>.cloudflareaccess.com`).
2. In **Workers & Pages → trails-web → Access**, choose **Protect this Worker
   behind Access** and **All traffic**.
3. Create an Allow policy with **Include → Emails → your address**. Do not use
   `Everyone` or a login-method-only policy. Choose email one-time PIN or an SSO
   provider such as Google/GitHub, and set the session duration.
4. Copy the application's **AUD tag** from the Access application under
   **Zero Trust → Access → Applications → Additional settings**, fill in
   `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, and `OWNER_EMAIL` in
   `apps/web/wrangler.jsonc`, then run
   `pnpm --filter @app/web cf-typegen`.
5. Deploy. Confirm in a private window that the site redirects to the Access
   login and that `/api/health` is gated too.

See [Architecture → Authentication](architecture.md#authentication-with-cloudflare-access)
for how the Worker verifies the token.

## Secrets and configuration

Secrets belong to the Worker that uses them:

```bash
# LLM keys, once the Python service calls a provider
pnpm exec wrangler secret put MODEL_API_KEY -c services/chat-python/wrangler.jsonc
```

The public gateway has no session secret to manage: Cloudflare Access issues and
signs the identity token. Its non-secret configuration values
(`CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, and `OWNER_EMAIL`) live in
`apps/web/wrangler.jsonc`. Local Vite development bypasses the guard
automatically; production builds always enforce it.

For local development, put secrets in `.dev.vars` beside the relevant
`wrangler.jsonc`. Only declare a binding or secret on the service that needs it.

Workers AI needs no key: declare the `AI` binding on `services/chat-python` when
you implement the model call.
