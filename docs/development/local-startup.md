# Run the complete local stack

This runbook grew out of [PR #6](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/6).
Run commands from the repository root in macOS Terminal with zsh or bash.
Update the verification record below when the commands or dependencies change.

The local map path is **iOS Simulator → Expo/Metro → local Wrangler Worker →
Docker PostGIS**. The online basemap requires internet access. See the
[backend guide](../../backend/README.md) and [mobile guide](../../mobile/README.md)
for component details.

## 1. Prerequisites and checkout

Install Git, GitHub CLI (`gh`), nvm, Docker Desktop, and Xcode with a compatible
iOS Simulator runtime. Open Xcode once to finish setup and accept its license.
An Expo account with access to `cx3803jidcc6342tsa` is needed only to obtain/build
the native development client. Expo Go cannot load MapLibre.

Use the checkout you want to test. Check `git status --short --branch` before
switching branches, and use the same checkout for the Worker, Metro, and GIS imports.

Load nvm if your shell has not loaded it, then install the pinned tools and workspace:

```sh
source "$HOME/.nvm/nvm.sh"
nvm install
nvm use
corepack enable
pnpm install --frozen-lockfile
node --version
pnpm --version
```

Expected: Node `v24.21.0`, pnpm `10.26.2`. On subsequent days, `nvm use` is enough.
Install dependencies once at the root; keep the root lockfile. In noninteractive
automation use `CI=true pnpm install --frozen-lockfile` to avoid pnpm's reinstall prompt.

Start Docker Desktop and wait until its engine is ready:

```sh
open -a Docker
docker info
```

Check for occupied ports before starting servers:

```sh
lsof -nP -iTCP:55434 -iTCP:8787 -iTCP:8082 -iTCP:18787 -iTCP:18788 -sTCP:LISTEN
```

No output (exit code 1) means no listeners. Confirm ownership before reusing any
existing service. This guide uses a dedicated Compose project/database on 55434;
other worktrees may use 55432/55433. If ports conflict, choose free ports and update
every corresponding command, API URL, and simulator link below. Worker checks
use fixed ports 18787/18788.

## 2. Terminal A: database and API

Use the same exports in every terminal that runs backend setup, tests, or shutdown:

Before setup, review any existing `backend/.env` and shell overrides locally.
Normally no backend environment file is needed. `DATABASE_URL` overrides the
port-derived development URL. `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE`
overrides only the Worker's connection. Leave both unset to use the same local
database for import and API requests. Keep credentials out of shared logs.

```sh
nvm use
export COMPOSE_PROJECT_NAME=cascade-springs-local
export CASCADE_DB_PORT=55434
pnpm backend:setup && pnpm --dir backend db:import:source
```

Setup generates Worker types, starts PostGIS, applies migrations, and checks a
query through Drizzle. `db:import:source` publishes the core Cascade Springs GIS.
For the full simulator catalog, also load the tracked
[field snapshots](field-gis/README.md). The City park boundary is already part
of the core import and uses the `cascade-map-boundary` layer ID.

```sh
(
  set -e
  for snapshot in data/field-gis/*.geojson; do
    slug=${snapshot##*/}
    slug=${slug%.geojson}
    [ "$slug" = atlanta-park-boundary ] && continue
    pnpm --dir backend db:import:field "$slug"
  done
)
```

Both imports are repeatable. After pulling a data change, rerun them against the
same database the Worker reads (match `CASCADE_DB_PORT`) and reload the app.
Once both imports succeed, start the Worker and leave it running.

```sh
pnpm backend:dev --ip 127.0.0.1 --port 8787
```

## 3. Terminal B: verify the live API

```sh
curl --fail --silent --show-error http://127.0.0.1:8787/health
curl --fail --silent --show-error http://127.0.0.1:8787/ready
curl --fail --silent --show-error http://127.0.0.1:8787/api/v1/layers
```

Expect health `status: ok` and readiness `status: ok` with `database: ok`. Run this
check from the repository root to verify the Worker serves the City boundary
and all field layers in the current checkout. Set `PREVIEW_API_ORIGIN` if the
Worker uses a different loopback port.

```sh
nvm use
node --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
const base = process.env.PREVIEW_API_ORIGIN ?? 'http://127.0.0.1:8787';
const get = async (path) => {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(10000) });
  assert.equal(response.status, 200, path);
  return response.json();
};
assert.deepEqual(await get('/ready'), { status: 'ok', database: 'ok' });
const { layers } = await get('/api/v1/layers');
assert.ok(layers.every((layer) => layer.isDemo === false));
const snapshots = (await readdir('data/field-gis')).filter((name) => name.endsWith('.geojson'));
assert.ok(snapshots.length, 'No field snapshots found');
const expected = snapshots.map((name) =>
  name === 'atlanta-park-boundary.geojson'
    ? 'cascade-map-boundary'
    : `cascade-field-${name.slice(0, -'.geojson'.length)}`,
);
const published = new Set(layers.map((layer) => layer.layerId));
const missing = expected.filter((id) => !published.has(id));
assert.equal(missing.length, 0, `Missing GIS layers: ${missing.join(', ')}`);
const boundary = await get('/api/v1/layers/cascade-map-boundary/features');
assert.equal(boundary.type, 'FeatureCollection');
assert.equal(boundary.features.length, 1);
assert.equal(boundary.features[0].geometry.type, 'MultiPolygon');
console.log(`Verified all ${expected.length} field snapshots in the public catalog (${layers.length} total layers).`);
NODE
```

## 4. Native iOS client: first time only

Use **iOS 26 as the primary simulator runtime** for development and acceptance.
The existing `Cascade iOS 26` simulator is an iPhone 17 on iOS 26.3. Choose its
UDID from the device list below; when several simulators are booted, pass the
specific iOS 26 UDID instead of `booted` to install/open/screenshot commands.
Older runtime checks supplement this target. Historical results in this runbook
retain their original device/runtime labels.

Skip cloud compilation if a development client matching this checkout's native
dependencies/configuration is already installed. Inspect available simulators:

```sh
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
xcrun simctl list devices available
open -a Simulator
```

Select an iPhone in Simulator's File → Open Simulator menu. For shell-only boot,
use `xcrun simctl boot <device-UDID>` with an actual ID from the list; skip this if
already booted. Wait for startup with:

```sh
xcrun simctl bootstatus booted -b
```

If you need a development client, use the lockfile-pinned EAS CLI:

```sh
nvm use
pnpm --dir mobile exec eas login
pnpm --dir mobile exec eas whoami
pnpm --dir mobile exec eas build --platform ios --profile development
pnpm --dir mobile exec eas build:run --platform ios --profile development --latest
```

Wait for a successful build before installing. Cloud builds consume organization
quota; reuse a compatible build when available. Do not create/relink an EAS
project. The `development` profile targets the simulator; physical-device signing
is separate. Rebuild after native dependency or Expo configuration changes.
JavaScript edits use Metro/Fast Refresh. Local `pnpm ios` compilation requires a
compatible newer Xcode; the established workflow uses cloud compilation.

## 5. Terminal B: configure and start Metro

Create the ignored local configuration only if it does not already exist:

```sh
test -f mobile/.env.local || cp mobile/.env.example mobile/.env.local
```

Edit `mobile/.env.local`, preserving any other settings, so it contains:

```dotenv
EXPO_PUBLIC_API_URL=http://localhost:8787/api/v1
```

This is a public URL embedded in the bundle. It must end at `/api/v1`, not
`/layers`. Restart this checkout's Metro and fully reload the app after changing
it. Without this value, the app runs a basemap-only preview.

```sh
nvm use
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
pnpm mobile --port 8082
```

Keep Metro running. In Terminal C, connect the installed development client:

```sh
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
xcrun simctl openurl booted 'cascade-springs://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8082'
```

Expect the map to frame the preserve boundary, source trails, and landmarks.
Open **Choose GIS Layers → More layers** in 2D to find the field overlays.
Their visibility follows the active preset and the layer switches. Check
pan/pinch, zoom, and Return to preserve manually.

For failure/retry verification, stop **only Terminal A's Worker** with Ctrl+C.
Reload the app and look for recovery controls in the map or layer picker. A
previously loaded GIS snapshot can remain visible. Restart Terminal A's dev
command, retry the GIS load, and confirm the field overlays are available again.

## 6. Automated verification (Terminal C)

Run after setup and seeding, using the same database. Run database suites serially:

```sh
nvm use
export COMPOSE_PROJECT_NAME=cascade-springs-local
export CASCADE_DB_PORT=55434
pnpm verify
pnpm --dir backend test:integration
pnpm backend:check
git diff --check
```

`verify` runs formatting, lint, type checks, Jest, and iOS/Android JavaScript bundle
exports. The explicit integration suite exercises real PostGIS; `backend:check`
builds the Worker without deploying and checks real HTTP/database behavior,
private/unknown-layer restrictions, invalid bbox input, and database failure.
JavaScript exports, native compilation, and simulator interaction are separate
evidence. Formatting failures in untouched files should be reported separately.

## 7. Shutdown and restart

Ctrl+C in the Worker and Metro terminals. Stop this guide's database without
removing its volume:

```sh
export COMPOSE_PROJECT_NAME=cascade-springs-local
export CASCADE_DB_PORT=55434
pnpm --dir backend db:down
```

Next time, repeat sections 2 and 5, then open the client from Terminal C.
Keep `.env.local`; rebuild the native client only when needed. Do not use
`docker compose down -v` if you want to retain local data.

## Other targets and troubleshooting

- **Android Emulator:** use `http://10.0.2.2:8787/api/v1`. A compatible Android
  development build/toolchain is needed; this runbook's native verification is iOS.
- **Physical phone:** bind the Worker with `--ip 0.0.0.0` on a trusted network and
  use the laptop's LAN address in the API URL. The phone must also reach Metro.
  Simulator localhost addressing will not work on a phone. Development HTTP
  transport depends on the installed native build; production requires HTTPS.
- **Docker not ready:** wait for `docker info` to succeed, then rerun setup.
- **Database unavailable / too many open files in system:** inspect the database
  container's logs and health with `docker logs --tail 35 <db-container>` and
  `docker inspect --format '{{json .State.Health}}' <db-container>`. Docker's
  Linux VM shares its file-handle limit across containers. A leaking process in
  another project's container can prevent PostgreSQL from accepting connections
  and make `/ready` and GIS endpoints return 503. Read `/proc/sys/fs/file-nr`
  inside an accessible Linux container: the first number is allocated handles,
  the third is the global limit ([kernel reference](https://docs.kernel.org/admin-guide/sysctl/fs.html#file-max-file-nr)).
  Identify the leaking process/container and coordinate its restart with its
  owner; retain database volumes. Raising PostgreSQL's per-process `nofile`
  limit does not release handles held by another process. After recovery,
  confirm the database is healthy, `/ready` returns `database: ok`, and
  `/api/v1/layers` returns the expected catalog before reloading the app.
- **Missing Worker types:** rerun `pnpm backend:setup` before type checks.
- **Empty GIS:** confirm you seeded the same database the Worker uses.
- **Missing field overlays:** run the catalog check in section 3. Import the
  missing snapshots into the same database the Worker uses, then reload the app.
- **Stale API URL:** restart this checkout's Metro and reload the app. Check for
  another server on 8082 before clearing caches or stopping processes.
- **No installed client / simctl unavailable:** follow section 4 and check
  `DEVELOPER_DIR`; Metro does not build a native app.
- **Web:** `pnpm web` shows the native-map requirement; it does not verify MapLibre.

## Verification record

Update this section after rerunning the commands. Record the date, commit,
environment, passed checks, blockers, and native/device limitations separately.

### Full field catalog

Verified December 7, 2026 on macOS against `d6d887d` using Node 24.21.0, pnpm
10.26.2, zsh, and PowerShell 7.5.4. Both catalog checks reported all 12 missing
overlays after loading only the core GIS into a fresh Docker PostGIS database.
The zsh import and PowerShell repeat import both passed, and the Worker served
23 public layers covering all 13 field snapshots, including the City boundary.
This walkthrough exercised the backend commands. PowerShell ran on macOS.

### Original PR #6 setup

Verified November 1, 2026 (America/New_York), against PR #6 commit `fa350c5`
plus these documentation changes, on branch `docs/pr-6-local-startup`:

| Check                   | Result                                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Environment             | macOS 15.7.9, Xcode 16.4, iPhone 16 / iOS 18.6; Node 24.21.0, pnpm 10.26.2, Docker 28.3.2                                                              |
| Dependency installation | `CI=true pnpm install --frozen-lockfile` passed; lockfile unchanged                                                                                    |
| Fresh local database    | `backend:setup` and `db:seed` passed with a newly created `cascade-springs-local` volume on 55434                                                      |
| Live API                | Worker on 8787; health and the original PR #6 smoke check passed: three layers / five features                                                         |
| Native rendering        | Existing EAS development client connected to this checkout's Metro on 8082; screenshot inspected, all five features and synthetic-data warning visible |
| Workspace verification  | `pnpm verify` passed: formatting, lint, type checks, 24 backend unit tests (9 DB tests skipped here), 32 mobile tests, iOS/Android JavaScript exports  |
| Database integration    | `pnpm --dir backend test:integration`: all 33 backend tests passed, including the 9 DB cases                                                           |
| Worker verification     | `pnpm backend:check` passed: PostGIS readiness, Worker dry-run build, HTTP/GIS/access checks, database-unavailable response and liveness               |
| Restart                 | `db:down`, `backend:setup`, and `db:seed` passed again using the retained database volume                                                              |
| Documentation           | Prettier, relative file-link checks, and `git diff --check` passed                                                                                     |

Sandboxed installation/HTTP tests initially failed because registry/local socket
access was restricted; rerunning with the required host permissions passed.
The existing simulator client was reused; no new EAS cloud build or installation
was performed. Build/install flags were checked against the pinned EAS CLI help.
Node and pnpm were already installed, so first-time `nvm install` / `corepack enable`
were not rerun. Manual pan/pinch, Retry layers tapping, dynamic text sizes, Android
native execution, and physical-device transport were not rerun in this verification.
GPS, report queues, permission-denial flows, and offline restart/sync are not
implemented by this PR and cannot be claimed as passing acceptance paths.

After verification, the database (55434), Worker (8787), and Metro (8082) were left
running for local use. Use section 7 to stop them without deleting database data.
