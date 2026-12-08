# My Reports — installation-scoped guest history

Submitted reports opens from its bottom tab or Report’s header/acceptance screen. It follows the
[Figma personal-report surface](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=51-101)
and addresses the read-only portion of J6-41/J6-42. The bottom navigation contains
Map, Report and Submitted reports. Staff follow-up messages and cross-device recovery are deferred.

## Ownership and interfaces

Each report keeps its existing randomly generated 32-byte secret in SecureStore.
The device sends it as `Authorization: Bearer <64 hexadecimal characters>`.
The server stores only SHA-256 of the decoded bytes, never the secret. Matching
an observation ID alone, a null account field or an administrator-role header
cannot authorize access. The existing optional account reference needs no migration.

- `GET /api/v1/observations/:id` returns the owner's receipt, submitted content,
  recipient notification state and photo positions. No digest or object keys.
- `GET /api/v1/observations/:id/photos/:position` reauthorizes the report and S3
  object before returning a 60-second presigned URL and `expires_at`.
- Missing/malformed bearer credentials return 401 before database/S3 access.
  Valid credentials for another report, unknown IDs and missing photos return
  the same 404. Unexpected storage failures are redacted 503 responses.
- Both responses are no-store, with no-referrer policy. URLs stay in memory,
  expire explicitly, and use `expo-image` with `cachePolicy="none"`. Blur or
  background clears live details and unmounts photo grants.

These routes use the existing explicitly enabled reporting configuration; they
introduce no new production catalog or deployment. The owner-read repository
contains SQL authorization; private storage/presigning remain in the S3 adapter.

## Device persistence and offline behavior

A separate AES-GCM encrypted index retains receipts and submitted metadata after
Back to Map clears the active draft. Its encryption key is SecureStore-only with
`WHEN_UNLOCKED_THIS_DEVICE_ONLY`. Per-report ownership secrets remain in their
existing separate keys. The index never contains presigned URLs or photo bytes.
Two authenticated snapshots protect the preceding version during replacement.
A history write failure retains the accepted receipt and offers save retry,
without resubmitting to create another observation.

The index is scoped to the exact API URL and submission ID. The list pages locally
in groups of 20; individual details/photos use their own report's credential.
There is no server guest-list endpoint or shared installation bearer identity.
The 4 MiB/10,000-entry bound fails explicitly rather than silently discarding old
reports. Retention/deletion UX beyond the existing active-draft controls remains
an open product decision.

The list and submitted metadata are available offline. Live email state and photos
require connectivity. Acceptance means server persistence; email-provider acceptance
does not prove inbox arrival. Pending drafts appear separately from accepted reports.
An old accepted receipt still in the active draft can be archived on save. Receipts
that previous versions already discarded cannot be reconstructed automatically.
Losing device data or keys can permanently lose access; this release has no recovery
or transfer mechanism.

## Verification

Automated regression coverage includes bearer validation before storage, generic
wrong-owner/not-found responses, staff-claim denial, SQL ownership checks against
PostGIS, allowlisted DTOs, bounded photo grants, encrypted index recovery,
idempotent retention, acceptance save failure without resubmission, local-only
pagination/navigation, offline details and explicit photo expiry/reload.

Run from the workspace root with the pinned Node/pnpm versions:

```bash
pnpm verify
DATABASE_URL=postgres://cascade:cascade_local_only@127.0.0.1:55434/cascade_springs pnpm --dir backend test:integration owner-reports-database.test.ts
pnpm --dir backend build:worker
```

December 7, 2026 native evidence uses **Cascade Offline Acceptance**, iPhone 16e,
**iOS 26.3**, EAS development client `3e079f0e-8fc4-4059-beb5-e5927c9bd266`,
Metro on 8082 and local Worker on 8787. No native dependencies/configuration changed.
The original iPhone 16e simulator and its user draft were preserved. A synthetic
green-checkerboard report used only `synthetic-ios@example.test`; local sending
was disabled. Verified empty history, submission, leaving acceptance via Back to
Map, retained history/detail/private S3 photo and history after force quit/reopen. With the local API stopped (Metro still
reachable), cached submitted details remained visible with a refresh error and
no live notification state or photo. The Worker was restored afterwards. The
fixture helper confirmed exactly one observation, one accepted upload and one
private JPEG, with one pending notification and zero send attempts; synthetic
database/S3 records were then cleaned up. The isolated simulator retains only
its encrypted synthetic receipt, which correctly becomes unavailable on refresh
after server cleanup.

- [Owned detail and private photo](../images/my-reports/ios-26-owned-report.png)
- [History after restart](../images/my-reports/ios-26-history-after-restart.png)
- [Cached details with API unavailable](../images/my-reports/ios-26-api-unavailable.png)

Native Android, physical-device secure storage/accessibility, fully disconnected
cold launch, and on-device grant expiry/background behavior remain unverified;
unit tests cover offline response and grant lifecycle behavior. A native build
was not run: successful JavaScript exports are separate evidence from native
compilation. No client email was sent.

`pnpm verify` passed: formatting, lint, mobile/backend type checks, 11 simulator
helper tests, 373 mobile tests, 235 backend tests, and iOS/Android JavaScript
exports. The default backend suite skips 75 integration cases; the two new
owner-report PostGIS integration tests were run separately and passed. The local database readiness check, Worker production dry-run, Worker HTTP/Hyperdrive
smoke, database-failure smoke and photo/Queue smoke also passed. These checks do not deploy changes.

The owner subsequently requested the dedicated Submitted reports tab. Its root
uses the same history screen without stack-style back navigation; the legacy
`/my-reports` index redirects there. Details remain under `/my-reports/:id`.

The tab update was verified on the same iOS 26.3 simulator: Map → Submitted
reports opens retained history, and an unsent synthetic draft survives switching
tabs and resumes through Continue report with its note intact. No report was
submitted for this navigation check. Mobile lint/typecheck, 26 reporting/history
tests and both platform JavaScript exports passed after the navigation change.
Native Android remains unverified.

- [Submitted reports bottom tab](../images/my-reports/ios-26-submitted-reports-tab.png)
