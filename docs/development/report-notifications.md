# Custom-recipient email delivery (J6-32)

The owner selected custom recipients first on November 19, 2026. The existing
acceptance transaction creates one durable notification per explicit recipient.
The dispatcher claims only custom-mode rows whose destination still belongs to
the accepted report. It sends one message per address, containing the report ID,
category, acceptance time and note (see message content below). No staff recipient or park fallback is added.
Private photo access and account history remain separate capabilities.

## Message content (J6-74)

`report-email.ts` renders each message as multipart/alternative: a plain-text part
and an HTML part that carry the same content. Both show a heading, the
human-readable category name, the acceptance time in Eastern Time (for example
“November 30, 2026 at 3:04 PM EST”), the visitor note and the report ID as a small
reference. An unrecognized category ID is shown as-is. The subject line is
unchanged (“Cascade Springs observation”). Putting the category in the subject is
still open for the team to decide.

The HTML part is table-based with inline CSS and a 600px maximum width. It uses the
app's light-gray page, white card and blue accent, and adds a
`prefers-color-scheme: dark` override for clients that support it. Every
interpolated value (category, note and report ID) is HTML-escaped, and line breaks
in the note become `<br>`. The HTML loads no images, fonts, stylesheets or tracking
pixels and contains no coordinates or reporter identity. No new logging was added.
`backend/test/report-email.test.ts` covers escaping, category mapping, time zones,
text/HTML parity and the multipart structure.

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

Quote any value that contains `#`. Node's `--env-file`, which the backend scripts
use, treats an unquoted `#` as the start of a comment and silently truncates the
value. The dispatcher names missing or invalid variables but never prints values.

The IAM user needs `ses:SendEmail` and `ses:SendRawEmail` on the sending identity.
A narrow grant also conditions on `ses:FromAddress` and `"ses:ApiVersion": "2"`.
Keep identity, DKIM, Mail Manager and account-setting changes out of this key.
SES sandbox restrictions still apply: until production access is granted, SES
delivers only to verified recipient addresses.

The client makes exactly one attempt (`maxAttempts: 1`) because the durable outbox
owns retries and hidden SDK retries could send a message twice. Without `--send`,
the command prints usage and performs no dispatch. Each run processes up to twenty
due notifications. In production, a five-minute cron trigger runs the same
dispatch from the Worker, ten notifications per run; see the
[runbook](cloudflare-backend-runbook.md#hosted-email-delivery-november-30-2026).

## Delivery outcomes

Concurrent senders use PostgreSQL row locking. Outcomes map as follows:

| SES result                                                                                                                                                                                  | Outcome     | Effect                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------- |
| Accepted (`200`)                                                                                                                                                                            | delivered   | Recorded as delivered to the provider, not to the inbox                                              |
| `TooManyRequestsException`, `LimitExceededException`, HTTP 429                                                                                                                              | retry       | Back to pending with exponential backoff, up to five attempts                                        |
| Credential, permission or account errors (`AccessDeniedException`, `SendingPausedException`, `MailFromDomainNotVerifiedException`, HTTP 401/403, …), or `MessageRejected` naming the sender | unavailable | Released without consuming an attempt; the run stops so configuration errors cannot fail queued work |
| `MessageRejected` for the recipient, other client errors with a response                                                                                                                    | failed      | Permanent for this message                                                                           |
| Server errors, timeouts, lost responses or an expired sending lease                                                                                                                         | uncertain   | Held for provider-side reconciliation before any resend                                              |

SES error messages, recipients, report payloads and credentials are excluded from
logs.

## Verification (November 30, 2026)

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
