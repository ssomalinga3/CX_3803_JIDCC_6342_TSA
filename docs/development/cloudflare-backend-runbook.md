# Cloudflare backend and Neon operations

Deployment configured and verified November 12, 2026, from the isolated checkout
`/Users/theohalpern/Documents/GitHub/CX_3803_JIDCC_6342_TSA-cloudflare`, branch
`infra/cloudflare-backend`. The implementation agent's checkout is untouched.

## Hosted reporting (November 19, 2026)

Deployed commit: `2cfc074`; Worker: `0c7417b5-4596-49de-b1ac-af9d75d74bbd`.
All four migrations are applied. Custom-recipient submissions use the existing
labeled development categories. Notifications are sent by the scheduled Worker
(see [hosted email delivery](#hosted-email-delivery-november-30-2026)).

Cloudflare secrets: `REPORTING_MODE=custom-development`, `AWS_REGION`,
`S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`; add `AWS_SESSION_TOKEN`
for temporary credentials. Storing the mode as a secret retains it across deployments.

Apply these runtime grants after migrations; GIS access remains read-only:

```sql
GRANT SELECT, INSERT ON public.observation, public.observation_image,
  public.report_submission, public.report_upload_attempt,
  public.report_notification TO "cascade-springs-api";
GRANT UPDATE ON public.report_upload_attempt TO "cascade-springs-api";
```

Verified: hosted acceptance/replay/privacy and unchanged GIS (10 layers, 808 features).
Local tests: 243 mobile passed; 244/245 backend passed (GIS import-lock timeout).
Main CI passed. Native/device checks were not rerun.

## Report email queue rollout

1. Create `cascade-report-email` and `cascade-report-email-dlq` in the production
   Cloudflare account with `pnpm --dir backend exec wrangler queues create <name> --env production`.
   The deployment credential must be able to configure the queue consumer.
   The Worker uses the existing SES, S3 and database permissions.
2. Deploy with `pnpm backend:deploy`, then confirm Cloudflare lists the producer
   and consumer on the same Worker and the live cron list is empty.
3. Once old Worker requests have drained, check for reports accepted before the
   cutover that still have pending or sending rows. This read-only query returns
   the accepted attempt IDs to publish to the new queue. Including a report
   already queued by the new Worker is safe because outbox claims are idempotent.

   ```sql
   SELECT DISTINCT a.attempt_id
   FROM report_notification n
   JOIN observation o ON o.observation_id = n.observation_id
   JOIN report_upload_attempt a
     ON a.client_submission_id = o.client_submission_id AND a.state = 'accepted'
   WHERE n.state IN ('pending', 'sending')
     AND o.delivery_mode = 'custom'
     AND n.recipient = ANY(o.recipients);
   ```

   Publish each outstanding ID once with the authenticated
   [Cloudflare queue push API](https://developers.cloudflare.com/api/resources/queues/subresources/messages/methods/push/)
   using JSON body `{"body":{"uploadAttemptId":"<attempt_id>"},"content_type":"json"}`.
   Use the same recovery path for dead-lettered jobs after resolving the cause.
   If an older row has no upload journal, use the operator's manual
   `reports:deliver --send` command for due work. Investigate `uncertain` rows
   against SES before any manual resend.

4. Use an owner-approved synthetic report to verify its receipt, SES acceptance,
   and that replay sends no second email. After queues drain, leave the API idle
   past Neon's suspend timeout and check the compute state with
   `neon postgres computes list` for the production branch. The management query
   does not wake the database. Use `/health` for uptime checks because `/ready`
   queries Postgres. After confirming the idle state, call `/ready` to verify
   the first request can wake the database.

If rollback is needed, restore the prior Worker and its cron configuration
together. Keep queued jobs and outbox rows for recovery.

## Hosted email delivery (November 30, 2026, historical)

The previous Worker implementation used a cron trigger to sweep pending work.
The dispatcher and `reports:deliver --send` shared the same claim, lease and
outcome rules. Email used the existing private `S3_BUCKET` and AWS credentials. The IAM user needs SES
send and `s3:GetObject` on `report-photos/`. The runtime role uses its existing
`SELECT` grant on `observation_image` to find the report's photos.

Delivery stays off until the sender is set, which is also the switch to turn it
off again without a redeploy:

```bash
pnpm --dir backend exec wrangler secret put REPORT_EMAIL_FROM --env production
pnpm --dir backend exec wrangler secret delete REPORT_EMAIL_FROM --env production
```

Before the first run, apply migration `0004_notification-delivery` with
`pnpm backend:hosted:migrate` and grant the runtime role update access to the
outbox. Claiming uses `SELECT … FOR UPDATE`, which also requires it:

```sql
GRANT UPDATE ON public.report_notification TO "cascade-springs-api";
```

Review pending rows before enabling. Each active run logs one line of outcome
counts. View it with `pnpm --dir backend exec wrangler tail --env production`.

Deployed November 30, 2026 from branch `feat/hosted-report-email-cron` (`3a24acd`,
stacked on PRs #69 and #70, not yet on `main`). Continuous deployment is off,
so a later manual deploy from `main` must include this stack or it removes the
schedule. Steps, in order:

1. Two queued notifications to mistyped addresses (`gmial.com`, `gms.com`) from
   November 19 were marked failed at the owner's direction so they never send.
2. `pnpm backend:hosted:migrate` applied `0004_notification-delivery`.
3. The `UPDATE` grant above was applied; the runtime role now has
   `INSERT, SELECT, UPDATE` on `report_notification`.
4. `wrangler deploy --env production` uploaded version `ec86a596` with the
   `*/5 * * * *` trigger, with delivery still off; `pnpm backend:hosted:smoke` passed
   (health, PostGIS readiness, 10 layers, 808 features, cache headers, invalid input).
5. Setting `REPORT_EMAIL_FROM` created version `2fbde8de`. The first cron run fired
   about nine minutes after deploy: the 21:50 UTC run logged
   `Report email dispatch: delivered=1 (stopped: empty)`, and the owner's queued
   November 19 notification was stored as delivered after one attempt.

Rollback: `wrangler rollback 0c7417b5-4596-49de-b1ac-af9d75d74bbd --env production`
restores the November 19 Worker without the schedule; the additive migration and
grant can stay.

## Production inline email verification (December 4, 2026)

Worker version `34f12123-765f-4a82-8032-b45ace604127` was built from the live
`b7fd8660c9fc` base plus the immediate-delivery and inline-photo patch. Its
one-minute sweep was registered without a database migration or credential
change. Before and after deployment, the hosted smoke check passed with 23
public GIS layers and 1,532 features.

One synthetic custom report contained a PNG and targeted one owner-approved
address. The API returned HTTP 201, and the Worker logged `delivered=1` on the
submission request. The outbox recorded one notification, one attempt and SES
acceptance 1.14 seconds after report acceptance. Inbox rendering was not checked.

Version `daa4f1d6-2c02-48c1-84e5-c59dbe10f8f0` is the rollback target for this
deployment. Its five-minute cron can be restored from the base configuration.

## Hosted resources

| Resource                   | Value                                                               |
| -------------------------- | ------------------------------------------------------------------- |
| API                        | <https://cascade-springs-api.dcc-6342-tsaa.workers.dev>             |
| Cloudflare account         | `DCC-6342-TSAA`, `9b52bc25ebc019f660636e493cc8ad51`                 |
| Worker                     | `cascade-springs-api`                                               |
| Hyperdrive                 | `cascade-springs-db-production`, `463ed66cfeaa43179f85b9bb0d3eecbd` |
| Neon organization          | `org-snowy-boat-51273621`                                           |
| Neon project               | `cascade-springs`, `super-violet-75535709`                          |
| Neon branch                | `production`, `br-noisy-mode-bd3x836q`                              |
| Database                   | `cascade-springs`                                                   |
| Database versions observed | PostgreSQL `18.6`, PostGIS `3.6.4`                                  |
| Region                     | AWS US East (Ohio), `aws-us-east-2`                                 |
| Runtime role               | `cascade-springs-api`, GIS reads plus scoped report acceptance      |

```text
Mobile → HTTPS Worker → Hyperdrive → Neon PostgreSQL/PostGIS
Main push → successful CI → migrations → Worker deployment → HTTP verification
```

The initial setup uses one hosted database, as directed by the project owner.
Local development and CI retain their existing Docker PostGIS databases. Their
PostgreSQL 16 image/volume was not upgraded during this task; PostgreSQL 18 was
verified separately through the actual hosted database and local/deployed Workers.

No custom domain or Cloudflare Git connection is required. The repository can
remain under `ssomalinga3`. The separate GitHub Actions workflow deploys using a
scoped Cloudflare token. The previous personal Cloudflare account is unused by
this production binding.

## Configuration and secrets

The root `.env.local` is gitignored and has owner-only file
permissions. Neon CLI writes `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, branch
identifiers and `NEON_FUNCTION_HOST_SUFFIX` there; the latter does not enable a
Functions service. The existing generated `neon.ts` policy was preserved with
Postgres as the only utilized service. Auth, Functions, storage, Data API and AI
Gateway were not provisioned.

[`.env.example`](../../.env.example) lists the hosted values. `CASCADE_RUNTIME_DB_URL`
contains the separate direct runtime login, stored privately after provisioning.
The public account ID and `API_ORIGIN` are also set in `.env.local`.

Ordinary commands continue to load `backend/.env` and use local Docker. Explicit
`backend:hosted:*` commands load root `.env` when present, otherwise `.env.local`;
shell variables take precedence. They require a direct PostgreSQL URL with TLS,
prefer `DATABASE_URL_UNPOOLED`, and enforce certificate/hostname verification.
They do not silently fall back to the local database. For local Worker testing
against Neon, they use the runtime login when available.

Production Workers read `HYPERDRIVE.connectionString`; database credentials are
held by Hyperdrive rather than committed in Wrangler configuration or included
in mobile bundles. The existing `pg` + Drizzle connection-per-request architecture
is retained. See [the backend guide](../../backend/README.md) and
[security requirements](../security.md).

Hyperdrive query caching is disabled and its origin connection limit is five.
Hyperdrive uses its default `require` TLS mode, which Cloudflare documents as
validating public certificates using WebPKI. Its explicit `verify-full` mode
requires an uploaded CA certificate and was rejected without one. Direct Node
connections use `sslmode=verify-full`. See
[Hyperdrive TLS support](https://developers.cloudflare.com/hyperdrive/reference/supported-databases-and-features/#supported-tls-ssl-modes).

Stored Worker observability and preview URLs are disabled. Review independent
logging/tail/export settings before collecting visitor location data. Never log
connection URLs, passwords, request bodies or visitor coordinates.

## Day-to-day commands

Run from the persistent deployment checkout using the pinned Node and pnpm:

```bash
nvm use
pnpm install --frozen-lockfile
neon deploy
pnpm backend:hosted:check
npm run build
pnpm --dir backend lint
pnpm --dir backend typecheck
pnpm --dir backend test:ci
```

`neon deploy` applies `neon.ts` and refreshes the Neon-managed variables in the
root private env file. It preserves custom Cloudflare/runtime settings. It does
not deploy the Worker or apply Drizzle migrations. A browser sign-in requires
the user to finish authorization; on a failed/timed-out Neon login, run
`neon login` and retry. Wrangler login is separate: use
`pnpm --dir backend exec wrangler login` when necessary.

To apply reviewed, backward-compatible schema changes and deploy:

```bash
pnpm backend:hosted:migrate
pnpm backend:deploy
pnpm backend:hosted:smoke
```

Stop on any failure. Migrations run before the new Worker, so they must remain
compatible with the currently deployed version. Worker rollback does not undo
schema changes. Use a planned maintenance or expand/contract rollout for
destructive changes.

To run the real local Worker against Neon on an unused port:

```bash
pnpm backend:hosted:dev --port 18879 --ip 127.0.0.1
```

The standard `pnpm backend:dev` remains a local Docker workflow. Do not run
`test:integration` or `test:fresh` against production; those tests create and
mutate test fixtures. Hosted verification uses actual API reads and
a separate runtime-permission check.

## GIS data publication

The deployed snapshot is the committed main-branch code at `45a4ccd` plus these
hosting changes: two public layers and 18 features. The implementation agent is
working on further GIS imports in a separate checkout. No uncommitted data or
code from that checkout was deployed.

After reviewing and merging a dataset change, publish its selected layers with:

```bash
pnpm backend:hosted:import
pnpm backend:hosted:smoke
```

The import is transactional and repeatable but replaces selected public layers;
CD deliberately does not import data on every merge. Use the updated importer
and expected counts from the reviewed commit. Do not publish demo or private
report data as GIS. The smoke test requires a nonempty, non-demo public catalog
and nonempty GeoJSON for each published layer.

## Enable continuous deployment

The [deployment workflow](../../.github/workflows/deploy-backend.yml) is prepared.
It is **not enabled yet**: it must be reviewed/merged to `main`, receive the two
secrets below, and have the enable variable set. No GitHub settings or secrets
were changed during this setup.

In [repository Actions settings](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/settings/secrets/actions),
add repository secrets:

| Name                    | Value                                                    |
| ----------------------- | -------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`  | Deployment token scoped to the shared Cloudflare account |
| `DATABASE_URL_UNPOOLED` | Direct owner/migration URL from root `.env.local`        |

Use **Edit Cloudflare Workers**, scope it to account
`9b52bc25ebc019f660636e493cc8ad51`, and include Hyperdrive binding access if
needed. Do not use a global API key or put tokens into tracked files. See
[Cloudflare CI authentication](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/).

Then add repository variable **`BACKEND_CD_ENABLED=true`**. Collaborators can
create repository secrets in a personal-account repository; environment secrets
require its owner. If access is denied, ask the owner to perform the setup once.
[GitHub permissions](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets).

The workflow waits for the existing `CI` workflow to succeed on a main-branch
push, checks out that exact SHA, skips superseded runs, migrates, deploys and
checks the hosted API. PR runs cannot deploy. It uses repository secrets and
requires no owner-managed GitHub environment. Disable Cloudflare Workers Builds
Git auto-deployment so another pipeline cannot bypass CI. Do not enable CD until
the migration account and Cloudflare token are correctly scoped.

## Rollback and recovery

Disable the deployment workflow and wait for running deployments to finish.
Select a known-good version from deployment history:

```bash
pnpm --dir backend exec wrangler deployments list --env production
pnpm --dir backend exec wrangler rollback REPLACE_KNOWN_GOOD_VERSION_ID --env production
pnpm backend:hosted:smoke
```

Initial verified Worker version: `8bfad9c4-4601-4b1d-9e35-46b6bbba6e8b`.
Fix/revert main before re-enabling CD. Database schema/data recovery uses Neon's
restore process, independently of Worker rollback. The project reported a
six-hour restore history at setup; no restore exercise was performed. Assign a
recovery owner and verify the retained history against the team's needs under
[D-10](../decisions.md).

## Verification recorded

- `neon deploy`: production policy matched; five Neon variables pulled privately.
- Committed Drizzle migrations applied; PostGIS readiness passed on PostgreSQL 18.
- Committed GIS import: two layers, ten trail sections and eight landmarks.
- Read-only runtime role: SELECT allowed, INSERT denied on GIS tables.
- `npm run build`: TypeScript and Worker bundle passed, gzip approximately 380 KiB.
- Backend lint/typecheck passed; nine Jest suites passed (65 tests, 16 DB integration tests skipped).
- Started a local Worker and verified readiness, two layers, 18 features and 404s through Neon.
- Deployed Worker and verified HTTPS health/readiness, public GeoJSON, cache headers, invalid bbox and unknown-layer 404s through Hyperdrive.
- Native mobile builds/device flows, a database restore exercise and a GitHub CD run remain unverified.

## Agent tooling audit and setup changes

Fetched and followed the exact requested
[Neon skill](https://neon.com/.well-known/agent-skills/neon/SKILL.md); its bytes
matched the installed skill. The Postgres skill recommends `pg` with Hyperdrive
for Cloudflare, matching this app.

The requested `npm i -g neon@latest` installed CLI **9.4.0**. `neon init` installed
the user-level `neon-postgres` plugin for Codex, Claude Code and VS Code; that
plugin includes Neon MCP at `https://mcp.neon.tech/mcp` and seven Neon skills.
For detected Copilot/Kiro integrations, it installed the user-level skills and
MCP URL configuration. Copilot's executable was unavailable, so its plugin
installation used that skills/MCP fallback. The initialization was rerun after
pnpm required explicit workspace-root dependency installation; final installed
states were confirmed. All seven skills report up to date. Existing project
configuration was preserved, and no duplicate project MCP config was added.

Repository changes: ignored `.neon` project selection, generated `neon.ts`, root
`@neon/config`/`@neon/env` dependencies and lockfile; hosted commands/configuration,
regression checks, env templates, CD workflow and this runbook. Private env files
contain credentials and are excluded from Git. Worker type generation now excludes
Node-only `.env` entries to keep types reproducible without publishing secret
names as required Worker bindings. No schema or mobile runtime code was replaced.
