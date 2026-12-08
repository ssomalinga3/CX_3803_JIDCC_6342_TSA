# Installation Guide — Cascade Springs Smart GIS 1.0

This guide explains how to obtain, build, install and run the Cascade Springs
Smart GIS mobile app and, optionally, its backend. For features and release
history, see the [README](README.md). For the system design, see the
[Detailed Design Document](docs/Detailed_Design_Document_V2.pdf).

## Contents

1. [Choose an installation path](#1-choose-an-installation-path)
2. [Prerequisites](#2-prerequisites)
3. [Dependent libraries](#3-dependent-libraries)
4. [Download the project](#4-download-the-project)
5. [Build the mobile app](#5-build-the-mobile-app)
6. [Install the app](#6-install-the-app)
7. [Run the app](#7-run-the-app)
8. [Optional: run the backend locally](#8-optional-run-the-backend-locally)
9. [Verify the installation](#9-verify-the-installation)
10. [Stop and restart](#10-stop-and-restart)
11. [Maintainers: deploy the hosted backend](#11-maintainers-deploy-the-hosted-backend)
12. [Troubleshooting](#12-troubleshooting)

## 1. Choose an installation path

The app has two parts: the **mobile app** (React Native/Expo) and the
**backend API** that supplies GIS layers and accepts reports. A production
backend is already running at
`https://cascade-springs-api.dcc-6342-tsaa.workers.dev`, so most users only need
the mobile app.

| Path                                      | Use it when                                                             | Sections |
| ----------------------------------------- | ----------------------------------------------------------------------- | -------- |
| **A. App + hosted backend** (recommended) | You want to run and demo the app.                                       | 2–7, 9   |
| **B. App + local backend**                | You want to change the backend or GIS data without touching production. | 2–9      |
| **C. Hosted backend operations**          | You maintain the production Cloudflare/Neon deployment.                 | 11       |

Run every command from the **repository root** (the folder that contains this
file) unless a step says otherwise.

## 2. Prerequisites

### Hardware

| Target                    | Required hardware                                                                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| iOS (primary platform)    | A Mac (Apple Silicon or Intel) able to run the current Xcode; at least 8 GB RAM and 40 GB free disk space for Xcode and simulators.                    |
| Android                   | A Mac, Windows or Linux computer with hardware virtualization enabled; at least 8 GB RAM and 20 GB free disk space for Android Studio and an emulator. |
| Local backend (path B)    | Any of the above with an additional 5 GB free for Docker images.                                                                                       |
| Physical phone (optional) | An iPhone running iOS 26 or a recent Android phone, on the same network as your computer when using a local backend.                                   |

An internet connection is required for installation, cloud builds and basemap
tiles.

### Software

| Software       | Version                                                | Needed for                                                 | Install from                                                                                                                                                                           |
| -------------- | ------------------------------------------------------ | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Git            | Any recent                                             | All paths                                                  | [git-scm.com/downloads](https://git-scm.com/downloads)                                                                                                                                 |
| Node.js        | **24.21.0** (pinned in [`.nvmrc`](.nvmrc))             | All paths                                                  | [nvm](https://github.com/nvm-sh/nvm#installing-and-updating) (macOS/Linux) or [nvm-windows](https://github.com/coreybutler/nvm-windows) / [nodejs.org](https://nodejs.org/en/download) |
| pnpm           | **10.26.2** (pinned in [`package.json`](package.json)) | All paths                                                  | Enabled through Node's built-in [Corepack](https://pnpm.io/installation#using-corepack) — see section 3                                                                                |
| Expo account   | —                                                      | Cloud builds                                               | [expo.dev/signup](https://expo.dev/signup); ask a project owner for access to the `cx3803jidcc6342tsa` organization                                                                    |
| Xcode          | 26 or newer, with an **iOS 26** simulator runtime      | iOS                                                        | [Mac App Store](https://apps.apple.com/us/app/xcode/id497799835) · [Xcode docs](https://developer.apple.com/documentation/xcode)                                                       |
| Android Studio | Latest, with Android SDK 36 and an emulator image      | Android                                                    | [developer.android.com/studio](https://developer.android.com/studio/install)                                                                                                           |
| Docker Desktop | Latest, with Docker Compose v2                         | Path B only                                                | [docs.docker.com/get-docker](https://docs.docker.com/get-started/get-docker/)                                                                                                          |
| Python 3       | Any 3.x                                                | Only for GIS source-conversion tests and data regeneration | [python.org/downloads](https://www.python.org/downloads/)                                                                                                                              |

After installing Xcode, open it once to accept its license and install the iOS
26 simulator runtime (**Xcode → Settings → Components**). Then select it for the
command-line tools:

```bash
sudo xcode-select --switch /Applications/Xcode.app/Contents/Developer
```

After installing Android Studio, open **SDK Manager** and install _Android SDK
Platform-Tools_, _Android Emulator_, _Android SDK Command-line Tools_ and the
_Android 36_ platform. In **Device Manager**, create a phone emulator that uses
an API 36 _Google APIs_ system image.

> **Expo Go is not supported.** The map library (MapLibre) needs native code, so
> the app runs in its own _development build_, which section 5 creates.

## 3. Dependent libraries

All third-party libraries are declared in the workspace's `package.json` files
and pinned by the single root lockfile, [`pnpm-lock.yaml`](pnpm-lock.yaml). One
command installs everything for the mobile app and the backend.

First select the pinned Node.js version and enable pnpm (macOS/Linux with nvm):

```bash
nvm install
```

```bash
nvm use
```

```bash
corepack enable
```

On Windows, install Node.js 24.21.0 with nvm-windows or the Node installer, then
run `corepack enable` in PowerShell.

Check the versions — expect `v24.21.0` and `10.26.2`:

```bash
node --version && pnpm --version
```

Install all dependencies:

```bash
pnpm install --frozen-lockfile
```

Main libraries installed by this command:

| Part       | Libraries                                                                                                                                                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile app | [Expo SDK 57](https://docs.expo.dev/), [React Native 0.86](https://reactnative.dev/), [MapLibre React Native](https://github.com/maplibre/maplibre-react-native), Expo Location, Expo Secure Store, Expo Image Picker, React Native WebView |
| Backend    | [Express 5](https://expressjs.com/), [Wrangler](https://developers.cloudflare.com/workers/wrangler/) (Cloudflare Workers), [Drizzle ORM](https://orm.drizzle.team/), `pg`, AWS SDK (S3 and SES)                                             |
| Tooling    | [EAS CLI](https://docs.expo.dev/eas/), Jest, ESLint, Prettier, TypeScript                                                                                                                                                                   |

Do not use `npm install` or `yarn`; they create conflicting lockfiles. Use
`pnpm --dir mobile exec eas …` to run the project's pinned EAS CLI rather than a
globally installed copy.

## 4. Download the project

Clone the repository with Git:

```bash
git clone https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA.git
```

```bash
cd CX_3803_JIDCC_6342_TSA
```

The `main` branch holds release 1.0. Without Git, you can also download a ZIP
from the repository page (**Code → Download ZIP**) and extract it, although you
will then need Git later to receive updates.

The source code is organized as follows:

| Directory  | Purpose                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------ |
| `mobile/`  | Mobile app source; `mobile/.env.local` holds its local configuration                       |
| `backend/` | API, database migrations and import scripts; `backend/.env` holds optional local overrides |
| `data/`    | GIS data imported into the database                                                        |
| `docs/`    | Specifications, design document and developer runbooks                                     |

## 5. Build the mobile app

The app is compiled into a **development build** — a native app that loads the
JavaScript code from a local development server (Metro). You build it once and
rebuild only when native dependencies or `mobile/app.json` change.

### Option 1: Cloud build with EAS (recommended)

Expo Application Services (EAS) compiles the app in the cloud, so you do not
need a local native toolchain. Sign in with an Expo account that belongs to the
`cx3803jidcc6342tsa` organization:

```bash
pnpm --dir mobile exec eas login
```

```bash
pnpm --dir mobile exec eas whoami
```

Build for the iOS Simulator (macOS):

```bash
pnpm ios:build
```

Build for Android (any operating system):

```bash
pnpm --dir mobile exec eas build --platform android --profile development
```

Each build takes about 10–30 minutes. Wait for EAS to print **Build finished**
and a build link. Do not create a new EAS project or change the app identifiers
(`com.cx3803team6342.cascadesprings`).

### Option 2: Local build

If you cannot use EAS, compile on your own computer. iOS local builds require
Xcode 26.4 or newer; Android local builds use Android Studio's SDK and JDK.

```bash
pnpm ios
```

```bash
pnpm android
```

These commands generate the native `mobile/ios/` or `mobile/android/` folders
(ignored by Git), compile the app, install it on a running simulator or
emulator and start Metro.

### Builds for physical phones

The `development` iOS profile targets the simulator only.

**Android phones:** build the `preview` profile. EAS prints an install link and
QR code; open it on the phone and allow installation from that source.

```bash
pnpm --dir mobile exec eas build --platform android --profile preview
```

**iPhones:** the project does not have a paid
[Apple Developer Program](https://developer.apple.com/programs/) account, so
EAS cannot sign iOS builds for devices. Instead, connect the iPhone by USB,
enable **Developer Mode** on it (**Settings → Privacy & Security**), sign in to
Xcode with a free Apple ID (**Xcode → Settings → Accounts**) and build locally:

```bash
pnpm --dir mobile exec expo run:ios --device --configuration Release
```

Choose your iPhone when prompted. If Xcode reports a signing error, open
`mobile/ios/*.xcworkspace`, select your Personal Team under **Signing &
Capabilities**, and run the command again. On the iPhone, trust the developer
certificate in **Settings → General → VPN & Device Management**. Apps signed
with a free Apple ID **stop opening after 7 days**; repeat this step to reinstall.
With a paid Apple Developer account, use
`pnpm --dir mobile exec eas build --platform ios --profile preview` instead.

Preview and Release builds contain their JavaScript bundle and need no Metro
server, so set the API URL (section 7.1) **before** starting the build. A
Release build is also compiled locally, so it needs Xcode 26.4 or newer.

## 6. Install the app

Start the simulator or emulator first:

- **iOS:** open the Simulator app (`open -a Simulator`) and choose an iPhone
  running iOS 26 from **File → Open Simulator**.
- **Android:** start your API 36 emulator from Android Studio's **Device Manager**.

Install the latest cloud build:

```bash
pnpm ios:install
```

```bash
pnpm --dir mobile exec eas build:run --platform android --profile development --latest
```

To install a specific build, replace `--profile development --latest` with
`--id <build-id>`, using the ID from the build link. A **Cascade Springs Smart
GIS** icon (a stone springhouse) appears on the device's home screen.

For an Android preview build, open its EAS install link on the phone (or scan
the QR code on the build page) and follow the prompts.

## 7. Run the app

### 7.1 Configure the API address

The app reads the backend address from `mobile/.env.local`. Create it from the
template:

```bash
cp mobile/.env.example mobile/.env.local
```

Open `mobile/.env.local` and set **one** `EXPO_PUBLIC_API_URL` line:

| Backend         | Device           | Value                                                          |
| --------------- | ---------------- | -------------------------------------------------------------- |
| Hosted (path A) | Any              | `https://cascade-springs-api.dcc-6342-tsaa.workers.dev/api/v1` |
| Local (path B)  | iOS Simulator    | `http://localhost:8787/api/v1`                                 |
| Local (path B)  | Android Emulator | `http://10.0.2.2:8787/api/v1`                                  |

For path A, the file contains:

```dotenv
EXPO_PUBLIC_API_URL=https://cascade-springs-api.dcc-6342-tsaa.workers.dev/api/v1
```

The value must end in `/api/v1`. It is public configuration compiled into the
app, so never put passwords or keys in this file. For path B, complete
[section 8](#8-optional-run-the-backend-locally) before continuing.

### 7.2 Start Metro and open the app

Start the development server and leave it running:

```bash
pnpm mobile
```

When Metro shows its QR code, press **`i`** to open the app on the iOS
Simulator or **`a`** for the Android Emulator. On a physical phone with a
development build, scan the QR code with the camera. The first load can take a
few minutes while Metro bundles the code.

The app opens on the **Map** tab. Use the **Layers** button in the map header to
choose layers, the location button to show your position, the **Report** tab
to submit an observation, and **Submitted reports** to revisit reports sent
from this device.

## 8. Optional: run the backend locally

Skip this section for path A. The local backend runs the same API on your
computer with a PostGIS database in Docker. It uses no cloud accounts and does
not send email.

1. Start Docker Desktop and wait until it reports that the engine is running.
   Check with `docker info`.
2. Create the database, apply migrations and import the Cascade Springs GIS data:

   ```bash
   pnpm backend:setup && pnpm --dir backend db:import:source
   ```

3. Import the public field-GIS overlays (macOS/Linux shell):

   ```bash
   for f in data/field-gis/*.geojson; do s=$(basename "$f" .geojson); [ "$s" = atlanta-park-boundary ] || pnpm --dir backend db:import:field "$s"; done
   ```

   On Windows, use the PowerShell import loop in the
   [Windows/Android runbook](docs/development/windows-android.md#terminal-b-postgis-and-worker).

4. Start the API and leave it running:

   ```bash
   pnpm backend:dev --ip 127.0.0.1 --port 8787
   ```

The database listens on `127.0.0.1:55432` and the API on
`http://127.0.0.1:8787`. Both imports can be repeated safely. Then set the local
API address in `mobile/.env.local` (section 7.1) and start Metro (section 7.2)
in a second terminal.

To test a physical phone against the local backend, start the API with
`--ip 0.0.0.0` on a trusted network and use your computer's LAN IP address in
the API URL.

## 9. Verify the installation

Check the backend you configured (use `http://127.0.0.1:8787` for a local
backend):

```bash
curl https://cascade-springs-api.dcc-6342-tsaa.workers.dev/health
```

```bash
curl https://cascade-springs-api.dcc-6342-tsaa.workers.dev/ready
```

Expect `"status":"ok"` from `/health` and `{"status":"ok","database":"ok"}`
from `/ready`. The first `/ready` call after a quiet period can take a few
seconds while the hosted database wakes up.

In the app, confirm that:

1. The map shows the preserve boundary, colored trails and landmarks.
2. **Layers** lists the GIS layers and presets, and toggling a layer changes the map.
3. Tapping a landmark opens its detail sheet.
4. The **Report** tab opens the report form, and **Submitted reports** opens
   the list of reports sent from this device.

Developers can also run the automated checks (formatting, lint, type checks,
unit tests and JavaScript bundle builds):

```bash
pnpm verify
```

## 10. Stop and restart

- Stop Metro or the local API with **Ctrl+C** in its terminal.
- Stop the local database without deleting its data:

  ```bash
  pnpm --dir backend db:down
  ```

- To run again later: `nvm use`, then `pnpm backend:setup` and
  `pnpm backend:dev` (path B only), then `pnpm mobile`. The installed app and
  `mobile/.env.local` are reused; rebuild only after native changes.
- To update: `git pull`, then `pnpm install --frozen-lockfile`. Rebuild the app
  (section 5) if `mobile/app.json` or native dependencies changed, and rerun the
  imports (section 8) if files in `data/` changed.

## 11. Maintainers: deploy the hosted backend

The production API runs on **Cloudflare Workers** with a **Neon** PostgreSQL/PostGIS
database, **Amazon S3** for report photos, **Amazon SES** for email and a
**Cloudflare Queue** for email delivery. Deploying requires access to those
accounts.

To create these accounts and resources from scratch, for example when the
Conservancy takes over production, follow the
[Production Configuration Guide](CONFIGURATION.md). The steps below assume they
already exist.

1. Copy [`.env.example`](.env.example) to `.env.local` at the repository root
   and fill in the Neon connection strings. This file is ignored by Git; never
   commit it.
2. Apply database migrations and import GIS data:

   ```bash
   pnpm backend:hosted:migrate && pnpm backend:hosted:import
   ```

3. Sign in to Cloudflare and deploy:

   ```bash
   pnpm --dir backend exec wrangler login && pnpm backend:deploy
   ```

4. Confirm the deployment:

   ```bash
   pnpm backend:hosted:smoke
   ```

Runtime secrets (AWS credentials, `S3_BUCKET`, `REPORT_EMAIL_FROM` and others)
are stored with `wrangler secret put … --env production`, not in files. The
[hosted backend runbook](docs/development/cloudflare-backend-runbook.md) lists
every resource, secret, database grant and rollback step, and explains how to
turn on automatic deployment from GitHub Actions.

## 12. Troubleshooting

| Problem                                                                                  | Cause and corrective action                                                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node --version` is not 24.21.0, or `pnpm: command not found`                            | Run `nvm use` and `corepack enable` in the current terminal (section 3). Open a new terminal after installing nvm.                                                                                                                                       |
| `ERR_PNPM_OUTDATED_LOCKFILE` or a prompt to reinstall                                    | Do not update the lockfile. Make sure you are on an unmodified checkout and run `pnpm install --frozen-lockfile`; in scripts use `CI=true pnpm install --frozen-lockfile`.                                                                               |
| App opens in Expo Go, or shows a MapLibre/native module error                            | Expo Go is not supported. Install the development build (sections 5–6) and open the app from its own icon.                                                                                                                                               |
| "No development build installed" or Metro's `i`/`a` does nothing                         | Install the build first (section 6). `pnpm mobile` only starts Metro; it does not install the app.                                                                                                                                                       |
| EAS login fails or "you don't have access to this project"                               | Check `pnpm --dir mobile exec eas whoami` and ask a project owner to invite you to the `cx3803jidcc6342tsa` Expo organization. Do not run `eas init` or relink the project. Alternatively, build locally (section 5, option 2).                          |
| `xcrun: error: unable to find utility "simctl"`                                          | Select full Xcode rather than the standalone Command Line Tools: `sudo xcode-select --switch /Applications/Xcode.app/Contents/Developer`.                                                                                                                |
| No iOS 26 simulator is listed                                                            | Install the iOS 26 runtime in **Xcode → Settings → Components**, then create an iPhone in **Window → Devices and Simulators**.                                                                                                                           |
| Local iOS build fails with an Xcode version error                                        | Expo SDK 57 needs Xcode 26.4 or newer to compile locally. Update Xcode or use an EAS cloud build.                                                                                                                                                        |
| The map loads but shows no trails or layers / "GIS API not configured"                   | `mobile/.env.local` is missing or wrong. Set `EXPO_PUBLIC_API_URL` (section 7.1), stop Metro and restart it with `pnpm mobile --clear`, then reload the app.                                                                                             |
| Android Emulator cannot reach a local API                                                | Use `http://10.0.2.2:8787/api/v1`; on Android, `localhost` refers to the emulator itself.                                                                                                                                                                |
| Physical phone cannot reach Metro or the local API                                       | Put the phone and computer on the same Wi-Fi, start the API with `--ip 0.0.0.0`, use the computer's LAN IP address, and allow Node through the firewall. Campus and guest networks often block device-to-device traffic; use the hosted backend instead. |
| Basemap tiles do not load on the Android Emulator (`Unable to resolve host`)             | The emulator's DNS is failing. Cold-boot it with explicit DNS servers, as described in the [Windows/Android runbook](docs/development/windows-android.md#5-verify-the-app-and-diagnose-connectivity).                                                    |
| `docker info` fails or `pnpm backend:setup` cannot connect to Docker                     | Start Docker Desktop and wait until the engine is running, then rerun setup. On Windows, make sure the WSL2 engine is enabled.                                                                                                                           |
| `pnpm backend:setup` reports port 55432 in use                                           | Another PostgreSQL is running. Set another port for this terminal, for example `export CASCADE_DB_PORT=55434`, and rerun setup and the imports in the same terminal.                                                                                     |
| `pnpm backend:dev` reports port 8787 in use                                              | Start the API on another port (`--port 8788`) and use that port in `EXPO_PUBLIC_API_URL`.                                                                                                                                                                |
| `/ready` returns 503                                                                     | The API cannot reach its database. Locally, confirm Docker is running and rerun `pnpm backend:setup`. For the hosted API, wait a few seconds and retry while the database wakes.                                                                         |
| The app shows only some field overlays                                                   | Run the field import in section 8 against the same database the API uses, then reload the app.                                                                                                                                                           |
| The location button does not show your position                                          | Allow location for **Cascade Springs Smart GIS** in the device's Settings. In the iOS Simulator, set a position with **Features → Location**.                                                                                                            |
| Camera is unavailable in the iOS Simulator                                               | Simulators have no camera. Choose photos from the library instead, or use a physical phone.                                                                                                                                                              |
| Changes to native configuration have no effect                                           | Rebuild and reinstall the app (sections 5–6). JavaScript changes reload automatically; native changes do not.                                                                                                                                            |
| The app on a physical iPhone stops opening ("no longer available" / untrusted developer) | Apps signed with a free Apple ID expire after 7 days. Reconnect the iPhone and rerun `pnpm --dir mobile exec expo run:ios --device --configuration Release` (section 5).                                                                                 |
| `git push` fails with a Git LFS message                                                  | A local Git hook expects Git LFS. Install it with `brew install git-lfs` (macOS) or from [git-lfs.com](https://git-lfs.com/), then run `git lfs install`.                                                                                                |

More detailed, platform-specific runbooks for developers:

- [Complete local stack on macOS (iOS)](docs/development/local-startup.md)
- [Windows and Android Emulator](docs/development/windows-android.md)
- [Shared iOS and Android simulators on macOS](docs/development/macos-android.md)
- [Mobile app development](mobile/README.md) and [backend development](backend/README.md)
