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
was sent through the configured SES Mail Manager SMTP endpoint (port 587, STARTTLS)
to two owner-approved test addresses, and SMTP accepted both (`250 OK`). That send
used Nodemailer directly, because `createSesSmtpAdapter` accepts only
`email-smtp.<region>.amazonaws.com` on port 465 (see the endpoint question on
PR #60). The owner confirmed delivery to Gmail on the web (light mode): the layout,
category name, Eastern Time and literal note text rendered as intended. Gmail
mobile, Outlook, Apple Mail and dark-mode clients have not been checked.

## Transport

The Node dispatcher uses the AWS SES SMTP baseline over TLS on port 465.
[Nodemailer SMTP configuration](https://nodemailer.com/smtp) documents its transport
and timeouts. Configure backend-only `SES_SMTP_HOST`, `SES_SMTP_USERNAME`,
`SES_SMTP_PASSWORD` and `REPORT_EMAIL_FROM` through ignored environment files.
Use SES SMTP credentials and a verified sending identity for that region.
SES sandbox restrictions still apply. Do not reuse S3 credentials.
Quote any value that contains `#` (for example `SES_SMTP_PASSWORD="..."`). Node's
`--env-file`, which the backend scripts use, treats an unquoted `#` as the start of
a comment and silently truncates the value, which shows up as SMTP `535`
authentication failures.

After migration, `pnpm --dir backend reports:deliver --send` explicitly processes
up to twenty due notifications. Without `--send`, the command prints usage and
performs no dispatch. No scheduler or hosted deployment is configured by this PR.

Concurrent senders use PostgreSQL row locking. Explicit temporary SMTP rejection
returns the job to pending with exponential backoff, up to five attempts. Permanent
rejection becomes failed. Authentication, DNS or sender (`MAIL FROM`) refusal
happens before submission: the job returns to pending without consuming an
attempt, and the run stops so a configuration error cannot fail queued work. A timeout, lost acknowledgement or expired sending lease
becomes uncertain and requires provider-side reconciliation before any resend.
SMTP acceptance is recorded as delivered to the provider, and does not establish
inbox delivery. Stable Message-ID helps trace attempts but does not guarantee
provider deduplication. Raw SMTP errors, recipients, report payloads and credentials
are excluded from logs.

Live SMTP verification requires approved sender credentials and a test recipient.
Automated checks use a stub adapter. No real message was sent during implementation.
