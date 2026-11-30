---
name: native-verification
description: Verify a mobile change natively on the iOS 26 simulator and the Android emulator with screenshots. Use before reporting any UI, map, reporting or device behavior as verified, or when a ticket's acceptance criteria ask for iOS/Android evidence.
---

# Native verification (iOS 26 + Android)

Native evidence is separate from JavaScript checks. Lint, typecheck, Jest,
`bundle:check` and a successful native build each prove only themselves; report
which ones you ran (see `AGENTS.md` → Testing & Verification).

Runbooks hold the detail; this checklist links them:
[macOS iOS + Android](../../../docs/development/macos-android.md),
[mobile README](../../../mobile/README.md),
[user flows and acceptance](../../../docs/design/user-flows.md).

## 1. Prepare

1. Run checks from the worktree that holds the change, with the Node version in
   `.nvmrc`: `pnpm format:check`, `pnpm --dir mobile lint`,
   `pnpm --dir mobile typecheck`, `pnpm --dir mobile exec jest --ci`.
2. Set the worktree's ignored `mobile/.env.local` `EXPO_PUBLIC_API_URL`: the local
   Worker (`http://localhost:8787/api/v1`) or the hosted API. Do not submit test
   data to the hosted API unless the user asked for it.
3. Confirm each installed development client matches the checkout's native
   dependencies (`mobile/package.json`, `app.json`, config plugins). A client
   built before a native module was added fails at launch, for example
   `Cannot find native module 'ExpoNetwork'`. Compare the build's commit from
   `pnpm --dir mobile exec eas build:list --json` and get a matching client with
   the `eas-dev-build` skill.

## 2. Run both platforms

- Devices: `Cascade iOS 26` (iOS 26.3) and the `Cascade_API_36` AVD (Android 16).
  iOS 26 is the primary target; older runtimes are supplemental and must be named.
- Start Metro with `node scripts/macos/mobile-simulators.mjs start`, then
  `node scripts/macos/mobile-simulators.mjs open both` (set `ANDROID_SERIAL` and
  `IOS_SIMULATOR_UDID` when several devices are attached).
- Never start a second copy of the AVD. `expo run:android --device Cascade_API_36`
  can boot a duplicate; check `adb devices` afterwards, stop the extra instance
  (`adb -s <serial> emu kill`) and install the APK on the original with
  `adb -s <serial> install -r mobile/android/app/build/outputs/apk/debug/app-debug.apk`.
- If an edit does not show up, Metro may be serving a cached lazy route bundle:
  restart it with `--clear` and relaunch the client.

## 3. Check the acceptance path

Walk the ticket's acceptance criteria on each platform, plus the relevant
cross-cutting paths in `user-flows.md`: permission denial, offline restart and
retry, duplicate prevention and access restrictions. To exercise a failure
state, a temporary local edit is fine if you revert it and say so.

## 4. Record evidence

- Save screenshots under `docs/images/` with a platform prefix
  (`ios-…`, `android-…`), and reference them from the relevant doc and the PR.
- State the runtime, device, build ID or local build, API used, date, and every
  check that was not done (for example physical-device compass, offline,
  screen reader).
