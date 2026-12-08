# Backend: local Workers + PostGIS

For the custom-recipient reporting API with private S3 photos, use
`pnpm --dir backend reports:dev`. See [startup, verification and current limits](../docs/development/custom-reports.md).
It queues notification work; SMTP delivery and mobile capture remain pending.

For report-photo validation, sanitization and private local storage without S3,
see [local report-photo processing](../docs/development/report-photos.md).
Run `pnpm --dir backend photos:check /absolute/path/to/photo.jpg` from the root.
This development check does not submit a report or upload to the cloud.

The [S3 adapter guide](../docs/development/s3-report-photos.md) covers private AWS
SDK storage, server configuration and `photos:s3:check` (`--write` for a synthetic
cloud object check with cleanup). Email uses the same AWS credentials through the
SES API (`reports:deliver --send`); neither photo check sends a notification.

Current GIS selection: `pnpm --dir backend db:import:source` atomically imports
36 supplied trails, the City preserve boundary, 23 PDF context and landmark features,
62 terrain features, curated interpretive points and 677 approximate
signal samples across eleven layers. `db:import:trails`, `db:import:pdf`,
`db:import:terrain` and `db:import:signal` replace their own layers only; legacy
`db:import:boundary` selects the six PDF/context layers. All writers share the
selected-source advisory lock. See the [signal handoff](../data/cascade-springs-gis/SIGNAL.md)
for extraction, class limits, import commands and verification.

The API runs locally in Cloudflare Workers through Wrangler, using Express 5,
TypeScript, Drizzle, and PostgreSQL 16/PostGIS. No Cloudflare account, cloud
resources, or real credentials are needed for local development.

For the complete Windows PowerShell → Android Emulator → Worker/PostGIS path,
see the [Windows/Android runbook](../docs/development/windows-android.md).

## First run from a fresh clone

Install [nvm](https://github.com/nvm-sh/nvm) and Docker Desktop (Mac) or Docker
Engine with Compose v2 (Linux). Start Docker before setup. Windows can run the
backend commands in PowerShell with Docker Desktop's WSL2 engine; WSL2 remains
an alternative shell environment. The `nvm` commands below are for macOS/Linux;
on Windows, select the Node and pnpm versions pinned by the repository first.

From the **workspace root**:

```bash
nvm install
nvm use
corepack enable
pnpm install --frozen-lockfile
pnpm backend:setup
pnpm --dir backend db:import:source
pnpm backend:dev
```

`nvm install` installs the version in [`.nvmrc`](../.nvmrc); on later sessions,
`nvm use` selects it. Corepack uses the pnpm version pinned in root
[`package.json`](../package.json). Install dependencies at the workspace root;
keep the single root lockfile.

Jest, Drizzle, and the Wrangler launcher resolve their installed CLI through Node,
so both pnpm's default isolated layout and a hoisted layout work. Integration
tests set their environment inside Node rather than using a Unix shell assignment.
Keep using the package commands below, including `pnpm --dir backend test:fresh`;
the fresh-database runner uses the invoking pnpm CLI and cleans up its temporary
database. Worker checks terminate only their spawned process tree (Windows) or
process group (macOS/Linux). They use ports 18787/18788; do not run concurrent
copies. In PowerShell, set overrides before running commands, for example
`$env:CASCADE_DB_PORT = '55434'`. These process-scoped values do not alter system
environment variables.

`backend:setup` generates Worker types, starts a healthy PostGIS container,
applies committed Drizzle migrations, and checks a PostGIS query through Drizzle.
It is safe to rerun and preserves existing database contents. `backend:dev`
starts Wrangler with automatic reload, normally at `http://localhost:8787`.

For a simulator with the full GIS catalog, follow the field import and catalog
check in the [macOS runbook](../docs/development/local-startup.md#2-terminal-a-database-and-api)
or the [Windows runbook](../docs/development/windows-android.md#terminal-b-postgis-and-worker).

In another terminal:

```bash
curl http://localhost:8787/health
curl http://localhost:8787/ready
```

`/health` checks process liveness. `/ready` returns
`{"status":"ok","database":"ok"}` only after a successful Drizzle/PostGIS query.
It returns a generic `503` if the database is unavailable and never includes
connection strings, SQL errors, or coordinates. Readiness responses are not cached.

## Everyday workflow

```bash
nvm use
pnpm backend:setup    # start database, apply new migrations, regenerate types
pnpm backend:dev      # Ctrl+C stops the Worker; database remains available
```

The database persists in the Compose volume `cascade-springs-backend_postgres_data`.
Stop it without deleting data using:

```bash
pnpm --dir backend db:down
```

The upstream `postgis/postgis:16-3.5` image is amd64. Compose explicitly selects
that platform, so Apple Silicon uses Docker Desktop's amd64 emulation. First
startup pulls the image and can take longer. Linux ARM needs compatible amd64
emulation. The database binds only to loopback, on port **55432** to reduce
conflicts with an existing PostgreSQL installation.

## Configuration and port conflicts

The default local URL is:

```text
postgres://cascade:cascade_local_only@127.0.0.1:55432/cascade_springs
```

These are disposable development credentials for the loopback-only Compose
service, not production secrets. Defaults are confined to Node tooling in
[`scripts/local-config.mjs`](scripts/local-config.mjs), not the Worker bundle.

No `.env` is required. For overrides, copy [`.env.example`](.env.example) to
`backend/.env`. Node tooling and Compose read it. For example, set
`CASCADE_DB_PORT=55433` to change both the published database port and the default
connection URL, then rerun setup. This preserves the volume. `DATABASE_URL`
overrides the complete URL for migration/check/Studio commands and the default
local Worker connection. Keep overrides pointed at a development database.
Shell environment values take precedence over `.env`.

The dev launcher supplies
`CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` automatically.
An explicitly set value overrides the Worker's local connection only; migrations
still use `DATABASE_URL`/the local default. Normally leave this unset so both
use the same database. Local secret files and Wrangler state are gitignored.

Pass Wrangler options through the root dev command:

```bash
pnpm backend:dev --port 8788
pnpm backend:dev --ip 0.0.0.0
```

For a physical Expo device on a trusted development network, bind to `0.0.0.0`
and configure its API URL with your laptop's LAN address and Wrangler port.
`localhost` on the phone refers to the phone. Keep native transport exceptions
limited to development; simulator/emulator addressing depends on the target.

## Drizzle migrations and database tools

The first migration enables PostGIS; the second creates generic `gis_layer` /
`gis_feature` tables following the resolved D-12 decision. Run
`pnpm --dir backend db:import:source` to load the supplied Cascade Springs GIS
(repeatable). Synthetic demo fixtures were removed; migration
`0005_remove-demo-gis` deletes any that remain. See the [mobile GIS handoff](GIS-HANDOFF.md) for
layer IDs, map extent, requests/responses and laptop LAN addressing. There is no
destructive development reset command.

For subsequent schema changes:

1. Add tables to [`src/db/schema.ts`](src/db/schema.ts).
2. Run `pnpm --dir backend db:generate --name=describe-change`.
3. Review the generated SQL and commit the migration plus its `meta` files.
4. Run `pnpm --dir backend db:migrate` and `pnpm backend:check`.

For SQL that Drizzle cannot generate (such as extensions), use
`pnpm --dir backend db:generate --custom --name=describe-change` and fill in the
migration. Never modify a migration already applied by another developer.

Useful commands from the workspace root:

| Command                         | Purpose                                                                                         |
| ------------------------------- | ----------------------------------------------------------------------------------------------- |
| `pnpm --dir backend db:up`      | Start/wait for Docker PostGIS                                                                   |
| `pnpm --dir backend db:migrate` | Apply pending committed migrations                                                              |
| `pnpm --dir backend db:check`   | Verify Drizzle connection and PostGIS                                                           |
| `pnpm --dir backend db:studio`  | Open Drizzle Studio for the configured development database                                     |
| `pnpm --dir backend cf:typegen` | Regenerate ignored Worker types after Wrangler configuration changes                            |
| `pnpm --dir backend dev:node`   | Run the optional Node scaffold on port 3000; `/ready` is unavailable without a database checker |

Worker requests use their own `pg` client and close it after the operation;
Hyperdrive owns origin pooling when deployed. Inject database dependencies into
modules instead of sharing live clients across Worker requests. Migrations run
separately in Node, never inside API requests.

## Verification

After `backend:setup`, run:

```bash
pnpm --dir backend lint
pnpm --dir backend typecheck
pnpm --dir backend test:ci
pnpm --dir backend test:integration
pnpm --dir backend test:fresh
pnpm backend:build
pnpm backend:check
```

Jest verifies application behavior, including readiness failure redaction.
`backend:check` verifies database connectivity, creates a Workers bundle without
deploying, and starts real local Workers on ports **18787/18788** to check liveness,
readiness through the Hyperdrive local binding/Drizzle/PostGIS, public GIS
catalog/features, bbox, private/unknown layer 404s and structured 404 responses, then verifies a generic `503` with an unreachable database while
liveness stays available. Leave those test ports free. The test stops the Worker afterward;
it preserves the database. CI performs setup against a fresh Docker volume,
replays migrations, and runs the same integration check without cloud credentials.
The existing repository-wide `pnpm verify` remains available after setup.

## Local versus deployed behavior

```text
Local:    Expo/API client → Wrangler Worker → Docker PostGIS
Deployed: Expo/API client → Worker → Hyperdrive → managed PostgreSQL/PostGIS
```

Wrangler's standard local override connects directly to Docker PostgreSQL and
bypasses real Hyperdrive pooling/caching. The top-level zero binding ID is
local-only. The explicit `production` environment now binds the shared account's
Hyperdrive to Neon PostgreSQL 18/PostGIS, with query caching disabled and a
read-only runtime login. The owner selected one hosted database without a
persistent staging database. See the
[hosting runbook](../docs/development/cloudflare-backend-runbook.md) for the actual
resources, separate hosted commands, verification, CD enablement and recovery.

Do not rely on session settings surviving Hyperdrive transaction pooling.
Reporting/auth, S3/SES and proposed storage/queue/email replacements remain
separate work. [Architecture](../docs/architecture.md), [API](../docs/api.md),
[data model](../docs/data-model.md) and [security](../docs/security.md) remain the
domain references. Public GIS reads are described in the [handoff](GIS-HANDOFF.md).

References: [Express on Workers](https://developers.cloudflare.com/workers/tutorials/deploy-an-express-app/),
[Hyperdrive local development](https://developers.cloudflare.com/hyperdrive/configuration/local-development/),
[Drizzle integration](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-drivers-and-libraries/drizzle-orm/).

## Import the supplied Cascade Springs map

After migrations, run `pnpm --dir backend db:import:source` from the workspace
root. This repeatable transaction selects all eleven source layers;
demo seeding is separate. To include selected data in Worker checks, use
`GIS_SOURCE_MAP=1 pnpm backend:check`. See the
[PDF extraction and selected import guide](../data/cascade-springs-gis/PDF-MAP.md).
Python 3 is required for archived source-conversion fidelity tests. Regenerating
PDF/trail datasets requires the locked development-only GIS environment.

## Hosted Neon and Cloudflare deployment

The [hosting runbook](../docs/development/cloudflare-backend-runbook.md) documents
the deployed HTTPS API, root private env file, explicit `backend:hosted:*` commands,
read-only Hyperdrive connection, CI-gated deployment workflow and verification.
Local Docker commands remain separate from hosted operations.
