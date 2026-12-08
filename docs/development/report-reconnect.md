# Foreground report sync (J6-34)

The owner approved automatic retries only after the visitor explicitly submits
a reviewed report. Editable drafts never send merely because connectivity changes.
The existing single active draft flow uses the persisted submission UUID, guest
secret and exact reviewed payload across reconnect and restart.

Expo Network listens for connectivity changes. Pending retryable reports attempt
again while the app is active and a connection is available. Automatic backoff
starts at 30 seconds, doubles to a five-minute cap, and honors a longer server
Retry-After. Manual retry retains its existing server-specified waiting period.
Connectivity alone does not establish API availability or acceptance.

Transport loss, temporary service failure, an upload lease in progress and an
unconfirmed receipt are retryable. Ownership, payload conflict, validation and
storage failures require attention. Retry timing and eligibility persist with the
draft. Backgrounding aborts the active upload, retains the exact request, and
rechecks connectivity on foregrounding. The native OS can suspend the app, so
this implementation schedules no background execution task.

The draft provider's upload mutex prevents concurrent connectivity events and
button taps from creating parallel sends. Server-side submission identity and the
acceptance transaction remain authoritative for a lost response and notification
deduplication. Receipt confirmation releases durable pending photo content.
Custom recipients never acquire park fallback.

After a failed upload, the provider keeps the sending state until the updated
pending draft is saved. Only then does it expose manual and automatic retry
eligibility, with the upload mutex released before a retry can run. A slow disk
write cannot consume the reconnect attempt while the previous send is still
locked. A failed save disables automatic retry and retains the draft for attention.

Expo Network is a new native dependency. Rebuild Android and iOS development
clients with the existing EAS profiles before testing this branch on a device.
Expo configuration and project identifiers are preserved.

Verify with synthetic content on Android and iOS 26. Submit while offline,
force quit, reopen offline, then reconnect with the app active. Confirm one
observation and one notification per recipient after repeated network transitions,
foregrounding and manual retries. Interrupt a photo upload and lose a response
after server acceptance. Also verify permanent rejection and unavailable ownership
stop automatic retries while retaining the draft. These backend/device checks
are only partially covered by the acceptance run below; do not treat the entire
matrix as verified.

## iOS API-outage restart acceptance (December 7, 2026)

Passed on an isolated **Cascade Offline Acceptance** iPhone 16e simulator,
**iOS 26.3**, using the existing EAS development client
`3e079f0e-8fc4-4059-beb5-e5927c9bd266`, this checkout's Metro on 8082, the local
reporting Worker on 8787 and local PostGIS on 55434. Source: commit `4403381`
plus the local reporting launcher queue-binding correction described below.
The original simulator and its existing report draft were preserved.

1. Attach a generated green checkerboard JPEG, choose Environmental, leave
   location unshared, and enter a unique synthetic note and only
   `synthetic-ios@example.test`. Review without submitting.
2. Stop the local Worker. Submit once; observe **Waiting to send** and
   **Draft saved on this device** ([before restart](../images/offline-reporting/ios-26-pending-before-restart.png)).
3. Terminate the test app and reopen its development client while the API stays
   stopped. Open Report: the saved pending state is recovered
   ([after restart](../images/offline-reporting/ios-26-pending-after-restart.png)).
   Inspection of the isolated app's cache confirmed one restored 14,991-byte JPEG.
4. Restore the Worker and leave the app active. Without tapping Submit or Retry
   again, the saved backoff schedule sends the report and shows
   **Report accepted** ([receipt](../images/offline-reporting/ios-26-automatically-accepted.png)).
5. Query only the unique synthetic note. Confirm exactly one observation, one
   accepted upload attempt, one photo and one notification to the dummy address.
   Check the saved category, unshared-location reason and original capture time.
   The private S3 photo's source SHA-256 matches the JPEG recovered after restart.
   The notification remains `pending` with **zero send attempts**. No client
   email address was selected and no email was sent.

The [recipient dropdown](../images/offline-reporting/ios-26-recipient-dropdown.png)
was also rendered natively, with Other and the dummy recipient selected.
Simulator automation could not click the native tab bar/photo picker; the owner
performed those navigation/selection steps. Review, submission and receipt
inspection were automated. No draft/queue state was injected into the app.

The run found a local setup regression: `scripts/dev-reports.ts` generated a
Worker configuration without the new `REPORT_EMAIL_QUEUE` binding, which is
required for acceptance. The launcher now supplies an isolated local queue and
consumer. It continues to omit `REPORT_EMAIL_FROM`, so SES is never invoked and
the durable outbox remains pending. See [local setup](custom-reports.md).

Verification also passed backend lint/type checks, 230 backend unit/HTTP tests
(73 database cases skipped in that command), the two targeted PostGIS submission/
notification suites (45 tests), and the isolated Worker photo/queue smoke check
using fake AWS transport. Sandboxed HTTP/process tests first failed on denied
loopback listeners; the host-permission rerun passed.
The repaired launcher's `reports:check` also passed real Worker/S3 acceptance,
identical replay and one unsent notification. Both that fixture and the native
synthetic report were removed with their private S3 objects and database records
after verification. No test notification was sent.

Before opening the PR, `pnpm verify` passed formatting, workspace lint/type
checks, 11 simulator-walk tests, 230 backend tests (73 skipped database cases),
357 mobile tests, and iOS/Android JavaScript exports. `pnpm backend:check` also
passed local PostGIS readiness, the Worker dry-run build, HTTP/database-failure
checks, and the isolated photo/queue test. No cloud deployment was performed.

This is an **API-unavailable app-process restart**, not an airplane-mode cold
launch: Metro remained reachable to load JavaScript, and simulator network
connectivity itself was not toggled. A fully disconnected cold launch with
embedded JavaScript, real connectivity transitions, interrupted native uploads,
lost success responses, storage/ownership failure injection and Android native
acceptance remain outstanding. The automated tests cover several of those
failure semantics but do not substitute for device evidence.
