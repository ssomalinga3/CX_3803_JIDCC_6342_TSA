# Custom-recipient email delivery (J6-32)

The owner selected custom recipients first on November 19, 2026. The existing
acceptance transaction creates one durable notification per explicit recipient.
The dispatcher claims only custom-mode rows whose destination still belongs to
the accepted report. It sends one private message to each listed address with the
report reference, category, capture time, acceptance time, shared coordinates or
location-unavailable reason, note, and report photos.

## Message content (J6-74)

`report-email.ts` renders each message as multipart/alternative: a plain-text part
and an HTML part that carry the same content. Both show a heading, the
human-readable category name, both timestamps in Eastern Time (for example
“November 30, 2026 at 3:04 PM EST”), GPS location, visitor note, and report
reference. Capture time is preserved for reports uploaded after coming back
online. An unrecognized category ID is shown as-is. The subject line is
unchanged (“Cascade Springs observation”). Putting the category in the subject is
still open for the team to decide.

The HTML part is table-based with inline CSS and a 600px maximum width. It uses the
app's light-gray page, white card and blue accent, and adds a
`prefers-color-scheme: dark` override for clients that support it. Every
interpolated detail is HTML-escaped, and line breaks in the note become `<br>`.
The HTML displays shared latitude and longitude as text and references each
attached photo by content ID. The plain-text part gives the attachment count.
Recipients can save or forward their copies of the report. Messages contain no
remote resources, reporter identity, other recipient addresses, bucket URLs,
private storage keys or access tokens.
`backend/test/report-email.test.ts` covers escaping, category mapping, time zones,
text/HTML parity and the multipart structure.

The [full-report preview](../images/report-email-with-location.jpg) shows the HTML
layout with sample data and a photo from the Conservancy's bundled collection.

Rendering was checked in a desktop browser in
[light](../images/report-email-light.jpg) and [dark](../images/report-email-dark.jpg)
mode. On November 30,
2026 the rendered template, with a test note containing `<script>`, `<b>` and `&`,
was sent through an SES Mail Manager SMTP endpoint to two owner-approved test
addresses, and SMTP accepted both (`250 OK`). That one-off check predates the
switch to the SES API described below. The owner confirmed delivery to Gmail on the web (light mode): the layout,
category name, Eastern Time and literal note text rendered as intended. Gmail
mobile, Outlook, Apple Mail and dark-mode clients have not been checked.

## Transport (SES API v2)

`pnpm --dir backend reports:deliver --send` sends each claimed notification with the
SES API v2 `SendEmail` operation over HTTPS (`ses-email.ts`). The owner chose this
over SMTP on November 30, 2026 (see [decisions](../decisions.md)). SES builds the
multipart/alternative message from the text and HTML bodies, and an
`X-Cascade-Notification-Id` header lets an operator match a provider-side message to
its outbox row.

Configure in the backend-only `backend/.env`:

- `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (optionally
  `AWS_SESSION_TOKEN`): the same server IAM user as private photo storage.
- `REPORT_EMAIL_FROM`: an address on an SES identity verified in that region.
- `S3_BUCKET`: the existing private bucket used for report photos.

Leave the sender binding unset in local Worker bindings when testing report
acceptance without live email. Local Wrangler queues use names separate from
production. Worker smoke tests use a synthetic sender and stub SES transport.

Quote any value that contains `#`. Node's `--env-file`, which the backend scripts
use, treats an unquoted `#` as the start of a comment and silently truncates the
value. The dispatcher names missing or invalid variables but never prints values.

The dispatcher's database role reads `observation_image`. Its IAM user needs
`s3:GetObject` on the `report-photos/` prefix and `ses:SendEmail` and
`ses:SendRawEmail` on the sending identity.
A narrow grant also conditions on `ses:FromAddress` and `"ses:ApiVersion": "2"`.
Keep identity, DKIM, Mail Manager and account-setting changes out of this key.
SES sandbox restrictions still apply: until production access is granted, SES
delivers only to verified recipient addresses.

The client makes exactly one attempt (`maxAttempts: 1`) because the durable outbox
owns retries and hidden SDK retries could send a message twice. Without `--send`,
the command prints usage and performs no dispatch. Each run processes up to twenty
due notifications.

## Queue handoff and retries

The API Worker publishes a job containing only the upload-attempt ID inside the
acceptance transaction, after marking the attempt accepted. It waits up to five
seconds for Cloudflare Queues to confirm storage before committing. If publishing
fails or times out, the transaction rolls back and the client can retry. The
consumer locks that attempt row before checking its state, so an early delivery
waits for the transaction to resolve. A job from a rolled-back transaction is
acknowledged without sending. After a lost HTTP or database response, an
authorized identical replay returns the original receipt and the existing job
can still run.

The push consumer wakes only when there is a job. One invocation processes up to
ten due notifications for that report with a 45-second send budget. The
consumer concurrency and batch size are both one. The next invocation is
scheduled from the earliest remaining retry or active sending lease in Postgres.
The five-minute sending lease protects against replaying an ambiguous SES send
after an interrupted invocation. After 20 queue retries, Cloudflare moves the
job to the dead-letter queue for operator review. The notification rows remain
available for reconciliation or recovery.

The sender buffers only the attachments for the current message. It reads photos
in order and uses the existing upload limits of three photos at 5 MiB each.
Base64 encoding expands the maximum attachment payload to about 20 MiB before
SDK overhead. See the [rollout runbook](cloudflare-backend-runbook.md#report-email-queue-rollout).

## Delivery outcomes

Concurrent senders use PostgreSQL row locking. Outcomes map as follows:

| Result                                                                                                                                                                                      | Outcome     | Effect                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------- |
| Accepted (`200`)                                                                                                                                                                            | delivered   | Recorded as delivered to the provider, not to the inbox                                              |
| `TooManyRequestsException`, `LimitExceededException`, HTTP 429                                                                                                                              | retry       | Back to pending with exponential backoff, up to five attempts                                        |
| A photo is missing or cannot be read before the SES call                                                                                                                                    | retry       | The complete message is retried without a partial email                                              |
| Credential, permission or account errors (`AccessDeniedException`, `SendingPausedException`, `MailFromDomainNotVerifiedException`, HTTP 401/403, …), or `MessageRejected` naming the sender | unavailable | Released without consuming an attempt; the run stops so configuration errors cannot fail queued work |
| `MessageRejected` for the recipient, other client errors with a response                                                                                                                    | failed      | Permanent for this message                                                                           |
| Server errors, timeouts, lost responses or an expired sending lease                                                                                                                         | uncertain   | Held for provider-side reconciliation before any resend                                              |

SES error messages, recipients, report payloads and credentials are excluded from
logs.

## Queue verification

PostGIS integration tests cover a queue consumer arriving before commit, queue
acknowledgement loss, report commit acknowledgement loss, authorized replay,
due-time scheduling, and suppression of duplicate or ambiguous sends. The local
Worker smoke test exercises the queue binding and sends three 5 MiB synthetic
attachments through the real SDK to stub SES.

## Verification (December 4, 2026)

Jest covers report-scoped claims, authorized replay, recipient isolation, ordered
attachment bytes, matching inline content IDs, the stored capture time and
shared GPS or location-unavailable reason, and retry without sending a partial
message. At the time, the isolated Worker test exercised background dispatch
through the Node HTTP adapter and sent a message with three 5 MiB synthetic
attachments through the real SDK to a stub transport. The production Worker submitted a
synthetic report email with an inline PNG to SES 1.14 seconds after saving the
report. SES accepted it on the first attempt. That test preceded the addition of
capture time and location. Gmail rendering remains unverified.

## Previous verification (November 30, 2026)

`backend/test/ses-email.test.ts` sends through the real SDK against fake `fetch`
responses. It checks the signed request, the text and HTML bodies, the tracing
header, one attempt per send, each outcome above, and that configuration errors
name variables without values.

A live run used a throwaway PostGIS container seeded with one custom-recipient
notification addressed to an owner-approved test address. With the backend IAM
user's credentials, `reports:deliver --send` reported `delivered` then `empty`,
and the row was stored as delivered after one attempt. The owner confirmed the
message arrived in the Gmail inbox. An invalid
`REPORT_EMAIL_FROM` stopped the run with exit code 1 and named only that variable.
The container and its data were deleted afterwards.
