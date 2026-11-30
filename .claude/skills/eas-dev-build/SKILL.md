---
name: eas-dev-build
description: Build or install a Cascade Springs development client with EAS (iOS simulator or Android), or locally when EAS is unsuitable. Use when the installed client is missing a native module, after native dependency or config changes, or when a ticket needs a fresh client.
---

# EAS development builds

The project is `@cx3803jidcc6342tsa/cascade-springs`. Never create another EAS
project or change application identifiers. Builds use the organization's quota,
and artifacts are large; confirm with the user before starting a cloud build or
downloading an artifact. Details: [mobile README](../../../mobile/README.md) and
[macOS iOS + Android](../../../docs/development/macos-android.md).

## Is a new client needed?

Only after native changes: new or updated packages with native code, `app.json`
or config-plugin changes. JS/TS edits only need Metro. Find recent builds and
their commits:

```bash
pnpm --dir mobile exec eas build:list --platform ios --limit 5 --non-interactive --json
pnpm --dir mobile exec eas build:list --platform android --limit 5 --non-interactive --json
```

A build is usable when its commit has the same native dependencies and app
configuration as your checkout (`git diff <build-commit> -- mobile/package.json mobile/app.json`).

## iOS simulator client (`development` profile)

```bash
pnpm ios:build      # eas build --platform ios --profile development
pnpm ios:install    # eas build:run --platform ios --profile development --latest
pnpm --dir mobile exec eas build:run --platform ios --id <build-id>
```

To install an artifact you downloaded yourself, extract the `.tar.gz` into its
own empty directory and run `xcrun simctl install "Cascade iOS 26" <path>.app`.
Local `pnpm --dir mobile exec expo run:ios` failed with Xcode 26.3 on
November 30, 2026 (`expo-modules-jsi`: `SWIFT_RETURNS_RETAINED` on
`RuntimeScheduler`); use EAS until that is fixed upstream. CocoaPods needs a UTF-8
locale (`LANG=en_US.UTF-8`).

## Android client

```bash
pnpm --dir mobile exec eas build --platform android --profile development
pnpm --dir mobile exec eas build:run --platform android --id <build-id>
```

A local debug build is a quick alternative (about three minutes):
`JAVA_HOME=<JDK 17> pnpm --dir mobile exec expo run:android --no-bundler --device Cascade_API_36`.
It generates the ignored `mobile/android/`. Follow the duplicate-emulator advice
in the `native-verification` skill.

## Afterwards

Record the build ID (or "local debug build"), its commit and the device in the
PR or verification doc. Never commit credentials, keystores or artifacts.
