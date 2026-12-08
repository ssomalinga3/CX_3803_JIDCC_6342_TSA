# Production Configuration Guide — Cascade Springs Smart GIS 1.0

This guide explains how to create and connect every account and cloud service
that the production app needs, so the Cascade Springs Nature Conservancy can own
and operate it independently of the student team. Follow it once, in order,
when moving production into Conservancy-owned accounts, or when rebuilding
production from scratch.

To build and run the app for development, see the [Installation Guide](INSTALL.md).
For features and known issues, see the [README](README.md).

## Contents

1. [What production consists of](#1-what-production-consists-of)
2. [Before you start](#2-before-you-start)
3. [Amazon Web Services: S3, SES and IAM](#3-amazon-web-services-s3-ses-and-iam)
4. [Neon: PostgreSQL/PostGIS database](#4-neon-postgresqlpostgis-database)
5. [Cloudflare: Workers, Hyperdrive and Queues](#5-cloudflare-workers-hyperdrive-and-queues)
6. [GitHub: automatic backend deployment](#6-github-automatic-backend-deployment)
7. [Expo, Apple and Google: building and publishing the app](#7-expo-apple-and-google-building-and-publishing-the-app)
8. [Files to update in the repository](#8-files-to-update-in-the-repository)
9. [Final verification checklist](#9-final-verification-checklist)
10. [Ownership handover and secret rotation](#10-ownership-handover-and-secret-rotation)

## 1. What production consists of

```text
Mobile app (built by Expo EAS, published to the App Store / Google Play)
        │ HTTPS
        ▼
Cloudflare Worker "cascade-springs-api" ── Hyperdrive ──► Neon PostgreSQL + PostGIS
        │                     │
        │                     └── Cloudflare Queue "cascade-report-email"
        ▼                                   │
Amazon S3 (private report photos)           ▼
                                    Amazon SES (report emails)
```

| Service                                                          | What it is used for                                                                                         | Account to create              | Pricing                                                                                                                               |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| [Amazon Web Services](https://aws.amazon.com/)                   | **S3** stores report photos privately; **SES** sends report emails; **IAM** issues the server's credentials | AWS account                    | [S3](https://aws.amazon.com/s3/pricing/), [SES](https://aws.amazon.com/ses/pricing/) — pay per use, cents per month at preserve scale |
| [Neon](https://neon.com/)                                        | Serverless PostgreSQL database with the PostGIS extension: GIS layers and reports                           | Neon account and project       | [Free plan available](https://neon.com/pricing)                                                                                       |
| [Cloudflare](https://www.cloudflare.com/)                        | **Workers** runs the API; **Hyperdrive** connects it to Neon; **Queues** delivers emails                    | Cloudflare account             | [Workers free plan available](https://developers.cloudflare.com/workers/platform/pricing/)                                            |
| [GitHub](https://github.com/)                                    | Source code, CI and optional automatic backend deployment                                                   | GitHub account or organization | Free for this use                                                                                                                     |
| [Expo (EAS)](https://expo.dev/)                                  | Cloud builds of the iOS and Android apps and store submission                                               | Expo account and organization  | [Free plan available](https://expo.dev/pricing)                                                                                       |
| [Apple Developer Program](https://developer.apple.com/programs/) | Signing the iOS app and publishing it on the App Store / TestFlight                                         | Apple Developer membership     | US $99 per year                                                                                                                       |
| [Google Play Console](https://play.google.com/console/signup)    | Publishing the Android app                                                                                  | Google Play developer account  | US $25 one time                                                                                                                       |

The Apple Developer membership is what removes the 7-day iPhone install limit
listed in the README's known issues.

## 2. Before you start

**Tools.** Complete sections 2–4 of the [Installation Guide](INSTALL.md) on the
computer you will use: Git, Node.js 24.21.0, pnpm 10.26.2, a clone of this
repository and `pnpm install --frozen-lockfile`. Run every command in this
guide from the repository root.

**Use an organization identity.** Create each account with a shared Conservancy
email address (for example an IT or web-admin mailbox), not a personal one,
and turn on two-factor authentication everywhere. Store passwords and every
secret below in the Conservancy's password manager.

**Never commit secrets.** Secrets go only into the password manager, the
git-ignored root file `.env.local`, Cloudflare Worker secrets and GitHub
Actions secrets. `EXPO_PUBLIC_…` values are compiled into the app and must never
contain a secret.

**Record these values as you go.** Later steps need them:

| Value                                            | Created in | Secret? | Used by                                                     |
| ------------------------------------------------ | ---------- | ------- | ----------------------------------------------------------- |
| AWS region (for example `us-east-2`)             | 3.1        | No      | Worker secret `AWS_REGION`                                  |
| S3 bucket name                                   | 3.2        | No      | Worker secret `S3_BUCKET`                                   |
| Sender email address                             | 3.3        | No      | Worker secret `REPORT_EMAIL_FROM`                           |
| AWS access key ID and secret access key          | 3.4        | **Yes** | Worker secrets `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` |
| Neon direct (owner) connection string            | 4.2        | **Yes** | `.env.local` `DATABASE_URL_UNPOOLED`; GitHub secret         |
| Neon runtime role password and connection string | 4.4        | **Yes** | Hyperdrive; `.env.local` `CASCADE_RUNTIME_DB_URL`           |
| Cloudflare account ID                            | 5.1        | No      | `backend/wrangler.jsonc`, workflow, `.env.local`            |
| Cloudflare `workers.dev` subdomain and API URL   | 5.1, 5.5   | No      | `API_ORIGIN`; app's `EXPO_PUBLIC_API_URL`                   |
| Hyperdrive configuration ID                      | 5.2        | No      | `backend/wrangler.jsonc`                                    |
| Cloudflare API token                             | 6.1        | **Yes** | GitHub secret `CLOUDFLARE_API_TOKEN`                        |
| Expo project ID                                  | 7.2        | No      | `mobile/app.json`                                           |

Create the private environment file now; later sections fill it in:

```bash
cp .env.example .env.local && chmod 600 .env.local
```

## 3. Amazon Web Services: S3, SES and IAM

### 3.1 Create the AWS account and choose a region

1. Sign up at [aws.amazon.com](https://aws.amazon.com/) with the organization
   email address and enable MFA on the root user
   ([guide](https://docs.aws.amazon.com/IAM/latest/UserGuide/enable-mfa-for-root.html)).
   Use the root user only for account setup and billing.
2. Choose **one region** for both S3 and SES, for example **US East (Ohio),
   `us-east-2`**, the same region as the Neon database in section 4. Select it
   in the console's region menu before each step below.
3. Optional but recommended: create a
   [budget alert](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-create.html)
   of a few dollars per month.

### 3.2 Create the private S3 bucket for report photos

1. Open **S3 → Create bucket**.
2. **Bucket name:** a globally unique name, for example
   `cascade-springs-report-photos`. **Region:** the region from 3.1.
3. **Object Ownership:** _ACLs disabled_.
4. **Block Public Access:** keep **Block all public access** turned on (all four
   settings). The app refuses to work with a public bucket.
5. **Default encryption:** _Server-side encryption with Amazon S3 managed keys
   (SSE-S3)_. Do not choose KMS; the server requests SSE-S3.
6. **Bucket Versioning:** _Disable_, so deleted photos are actually removed.
7. Create the bucket. Photos are stored under the `report-photos/` prefix; no
   folders need to be created.

### 3.3 Set up SES for report emails

Reports are emailed from a single sender address, such as
`reports@cascadespringsnature.org`.

1. Open **Amazon SES → Configuration → Identities → Create identity**.
2. Recommended: choose **Domain**, enter `cascadespringsnature.org`, keep
   **Easy DKIM (RSA 2048-bit)** and add the DNS records SES shows at your DNS
   provider. Verification usually completes within an hour
   ([guide](https://docs.aws.amazon.com/ses/latest/dg/creating-identities.html#verify-domain-procedure)).
   Alternatively, choose **Email address** and click the link SES emails to it.
   A verified domain gives better deliverability.
3. Decide the sender address (`REPORT_EMAIL_FROM`), for example
   `reports@cascadespringsnature.org`. It must belong to the verified identity.
4. **Request production access.** New SES accounts are in a _sandbox_ that
   only delivers to verified addresses. Open **SES → Get set up → Request
   production access**, choose _Transactional_, and describe the use: "Visitors
   submit field reports from the Cascade Springs app; each report is emailed to
   the destination the visitor selected (Atlanta Parks, the Conservancy or an
   address they enter)." Approval normally takes about a day
   ([guide](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html)).
   Until then, verify each test recipient address under **Identities**.

### 3.4 Create the server's IAM user and access key

The API uses one IAM user with only the permissions it needs.

1. Open **IAM → Policies → Create policy → JSON**, paste the policy below and
   replace `BUCKET_NAME`, `REGION`, `ACCOUNT_ID` (the 12-digit AWS account ID),
   `IDENTITY` (the domain or email identity from 3.3) and `SENDER` (the
   `REPORT_EMAIL_FROM` address). Name it `cascade-springs-api`.

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Sid": "ReportPhotoObjects",
         "Effect": "Allow",
         "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
         "Resource": "arn:aws:s3:::BUCKET_NAME/report-photos/*"
       },
       {
         "Sid": "VerifyBucketPrivacy",
         "Effect": "Allow",
         "Action": "s3:GetBucketPublicAccessBlock",
         "Resource": "arn:aws:s3:::BUCKET_NAME"
       },
       {
         "Sid": "SendReportEmail",
         "Effect": "Allow",
         "Action": ["ses:SendEmail", "ses:SendRawEmail"],
         "Resource": "arn:aws:ses:REGION:ACCOUNT_ID:identity/IDENTITY",
         "Condition": {
           "StringEquals": { "ses:FromAddress": "SENDER", "ses:ApiVersion": "2" }
         }
       }
     ]
   }
   ```

2. Open **IAM → Users → Create user**, name it `cascade-springs-api`, do **not**
   give it console access, and attach the `cascade-springs-api` policy directly.
3. Open the user → **Security credentials → Create access key**, choose
   _Application running outside AWS_, and save the **access key ID** and
   **secret access key** in the password manager. The secret is shown only once.

### 3.5 Check S3 and SES access (optional but recommended)

Put the AWS values in the git-ignored `backend/.env` file:

```dotenv
AWS_REGION=us-east-2
S3_BUCKET=cascade-springs-report-photos
AWS_ACCESS_KEY_ID=…
AWS_SECRET_ACCESS_KEY=…
```

Then run the storage check, which confirms the bucket is private and uploads,
reads and deletes one synthetic test image:

```bash
pnpm --dir backend photos:s3:check --write
```

Remove these lines from `backend/.env` afterward if this computer should not
keep the keys.

## 4. Neon: PostgreSQL/PostGIS database

### 4.1 Create the Neon project

1. Sign up at [console.neon.tech](https://console.neon.tech/) with the
   organization email address and create an **organization** for the Conservancy.
2. **New project:** name `cascade-springs`, **Postgres version 18**, cloud
   provider **AWS**, region **US East (Ohio)** (or the region nearest Atlanta).
3. Open **Branches →** the default branch **→ Roles & Databases → Add database**
   and create a database named `cascade-springs`, owned by the default role
   Neon created.

### 4.2 Copy the direct connection string

1. On the project dashboard click **Connect**, select the default branch and the
   `cascade-springs` database, and turn **Connection pooling off**. The host
   must **not** contain `-pooler`.
2. Copy the connection string. It looks like
   `postgresql://OWNER:PASSWORD@ep-xxxx.us-east-2.aws.neon.tech/cascade-springs?sslmode=require`.
3. In the root `.env.local`, set it as both values:

   ```dotenv
   DATABASE_URL="postgresql://…?sslmode=require"
   DATABASE_URL_UNPOOLED="postgresql://…?sslmode=require"
   ```

This owner connection can change the schema. It is used only for migrations
and data imports, never by the running API.

### 4.3 Create the schema and load the GIS data

Apply the database migrations (this also enables PostGIS), check the
connection and import the Cascade Springs GIS:

```bash
pnpm backend:hosted:migrate && pnpm backend:hosted:check && pnpm backend:hosted:import
```

Then import the twelve public field-GIS overlays (macOS/Linux shell):

```bash
set -a && . ./.env.local && set +a && for f in data/field-gis/*.geojson; do s=$(basename "$f" .geojson); [ "$s" = atlanta-park-boundary ] || DATABASE_URL="$DATABASE_URL_UNPOOLED" pnpm --dir backend db:import:field "$s"; done
```

All imports are transactional and can be repeated safely.

### 4.4 Create the least-privilege runtime role

The API connects with its own role, which can read GIS data and record reports
but cannot change GIS data or the schema. Generate a password:

```bash
openssl rand -hex 32
```

In the Neon console open **SQL Editor**, select the `cascade-springs` database
and run the following, replacing `PASSWORD`. Create the role **with SQL**, not on
the console's Roles page: console-created roles receive broad administrative
privileges.

```sql
CREATE ROLE "cascade-springs-api" WITH LOGIN PASSWORD 'PASSWORD';
GRANT CONNECT ON DATABASE "cascade-springs" TO "cascade-springs-api";
GRANT USAGE ON SCHEMA public TO "cascade-springs-api";
GRANT SELECT ON public.gis_layer, public.gis_feature TO "cascade-springs-api";
GRANT SELECT, INSERT ON public.observation, public.observation_image,
  public.report_submission, public.report_upload_attempt,
  public.report_notification TO "cascade-springs-api";
GRANT UPDATE ON public.report_upload_attempt, public.report_notification
  TO "cascade-springs-api";
```

Build the runtime connection string from the direct string in 4.2 by replacing
the owner name and password with `cascade-springs-api` and the new password, and
save it in `.env.local`:

```dotenv
CASCADE_RUNTIME_DB_URL="postgresql://cascade-springs-api:PASSWORD@ep-xxxx.us-east-2.aws.neon.tech/cascade-springs?sslmode=require"
```

If a future release adds tables, grant the runtime role only the access that
release documents.

## 5. Cloudflare: Workers, Hyperdrive and Queues

### 5.1 Create the account

1. Sign up at [dash.cloudflare.com](https://dash.cloudflare.com/sign-up) with
   the organization email address and enable two-factor authentication.
2. Open **Workers & Pages** once. Cloudflare asks you to choose a
   **`workers.dev` subdomain** (for example `cascadesprings`); the API will be
   served at `https://cascade-springs-api.<subdomain>.workers.dev`.
3. Copy the **Account ID** from the account home page (right-hand side) and set
   it, with the future API address, in `.env.local`:

   ```dotenv
   CLOUDFLARE_ACCOUNT_ID=<account id>
   API_ORIGIN=https://cascade-springs-api.<subdomain>.workers.dev
   ```

4. Sign Wrangler (the Cloudflare CLI included in this repository) in to the
   account:

   ```bash
   pnpm --dir backend exec wrangler login
   ```

### 5.2 Create the Hyperdrive connection to Neon

Hyperdrive gives the Worker pooled, low-latency access to Neon. It uses the
**runtime** role from 4.4, never the owner role. Write its connection string
with port `5432` and without `?sslmode=require`:

```text
postgresql://cascade-springs-api:PASSWORD@ep-xxxx.us-east-2.aws.neon.tech:5432/cascade-springs
```

Paste that string at the hidden prompt of the first command (so it stays out of
your shell history), then create the configuration:

```bash
read -rs HYPERDRIVE_URL
```

```bash
pnpm --dir backend exec wrangler hyperdrive create cascade-springs-db-production --connection-string="$HYPERDRIVE_URL" --caching-disabled --origin-connection-limit=5
```

Copy the **id** that Wrangler prints.

### 5.3 Create the email queues

```bash
pnpm --dir backend exec wrangler queues create cascade-report-email
```

```bash
pnpm --dir backend exec wrangler queues create cascade-report-email-dlq
```

### 5.4 Point the Worker configuration at the new account

In [`backend/wrangler.jsonc`](backend/wrangler.jsonc), under `env.production`,
replace:

- `"account_id"` with the Cloudflare account ID from 5.1, and
- the `hyperdrive` entry's `"id"` with the Hyperdrive ID from 5.2.

Leave the top-level (local development) settings unchanged. Commit this change
(see [section 8](#8-files-to-update-in-the-repository)).

### 5.5 Deploy the Worker and store its secrets

Deploy the API:

```bash
pnpm backend:deploy
```

Then add each server secret. Wrangler prompts for the value, so it never
appears in your shell history. Run the command once per secret in the table,
changing the name:

```bash
pnpm --dir backend exec wrangler secret put REPORTING_MODE --env production
```

| Secret                  | Value                                                                                  |
| ----------------------- | -------------------------------------------------------------------------------------- |
| `REPORTING_MODE`        | `custom-development` (turns on report submission with the release's report categories) |
| `AWS_REGION`            | Region from 3.1                                                                        |
| `S3_BUCKET`             | Bucket name from 3.2                                                                   |
| `AWS_ACCESS_KEY_ID`     | Access key ID from 3.4                                                                 |
| `AWS_SECRET_ACCESS_KEY` | Secret access key from 3.4                                                             |
| `REPORT_EMAIL_FROM`     | Sender address from 3.3                                                                |

Each secret takes effect immediately. Check the live API:

```bash
pnpm backend:hosted:smoke
```

The smoke check confirms `/health`, database readiness and that every GIS layer
returns features. `REPORT_EMAIL_FROM` also acts as the email on/off switch:
deleting it with `wrangler secret delete REPORT_EMAIL_FROM --env production`
stops sending without a redeploy, while reports are still saved.

## 6. GitHub: automatic backend deployment

Optional. When enabled, every push to `main` that passes CI applies new database
migrations, deploys the Worker and runs the smoke check
([workflow](.github/workflows/deploy-backend.yml)).

### 6.1 Create a Cloudflare API token

In Cloudflare, open **My Profile → API Tokens → Create Token**, start from the
**Edit Cloudflare Workers** template, restrict **Account Resources** to the
Conservancy account, and add the account permissions **Hyperdrive: Edit** and
**Queues: Edit**. Save the token in the password manager.

### 6.2 Configure the repository

In the GitHub repository, open **Settings → Secrets and variables → Actions**:

| Type     | Name                    | Value                                        |
| -------- | ----------------------- | -------------------------------------------- |
| Secret   | `CLOUDFLARE_API_TOKEN`  | Token from 6.1                               |
| Secret   | `DATABASE_URL_UNPOOLED` | Neon direct owner connection string from 4.2 |
| Variable | `BACKEND_CD_ENABLED`    | `true`                                       |

Update the `CLOUDFLARE_ACCOUNT_ID` and `API_ORIGIN` values in the workflow file
(see [section 8](#8-files-to-update-in-the-repository)). To transfer the
repository itself to a Conservancy GitHub account, use **Settings → General →
Transfer ownership**
([guide](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository)).

## 7. Expo, Apple and Google: building and publishing the app

### 7.1 Create the Expo account and organization

1. Sign up at [expo.dev/signup](https://expo.dev/signup) with the organization
   email address.
2. Create an **organization** (for example `cascade-springs-conservancy`) under
   **Account settings → Organizations**, and invite anyone who will build the app.

### 7.2 Take over the EAS project

Choose one option:

- **Transfer the existing project (keeps build history).** A member of the
  current `cx3803jidcc6342tsa` organization opens the
  [project on expo.dev](https://expo.dev/accounts/cx3803jidcc6342tsa/projects/cascade-springs)
  → **Project settings → Transfer project** and selects the Conservancy
  organization. Then change `"owner"` in [`mobile/app.json`](mobile/app.json) to
  the new organization name. The project ID stays the same.
- **Create a new project.** In `mobile/app.json`, set `"owner"` to the new
  organization and delete the `extra.eas.projectId` line. Then run:

  ```bash
  pnpm --dir mobile exec eas init
  ```

  `eas init` creates the project and writes the new project ID into `app.json`.

### 7.3 Set the production API address

Builds made by EAS do not read your local `mobile/.env.local`, so store the API
address as an EAS environment variable for all build profiles:

```bash
pnpm --dir mobile exec eas env:set --name EXPO_PUBLIC_API_URL --value "https://cascade-springs-api.<subdomain>.workers.dev/api/v1" --visibility plaintext --environment production --environment preview --environment development
```

### 7.4 Apple: App Store and TestFlight

1. Enroll in the [Apple Developer Program](https://developer.apple.com/programs/enroll/)
   as an **organization** (requires a free
   [D-U-N-S number](https://developer.apple.com/help/account/membership/D-U-N-S/)
   for the Conservancy). Enrollment can take several days.
2. In [App Store Connect](https://appstoreconnect.apple.com/) create a new app with
   bundle ID `com.cx3803team6342.cascadesprings`, or a new Conservancy bundle
   ID (see section 8). A bundle ID can belong to only one Apple team; if it is
   reported as unavailable, choose a new one and update `mobile/app.json`
   before the first store build.
3. Build and submit. EAS creates and stores the signing certificates and
   profiles when you sign in with the Apple account:

   ```bash
   pnpm --dir mobile exec eas build --platform ios --profile production
   ```

   ```bash
   pnpm --dir mobile exec eas submit --platform ios --latest
   ```

   The build appears in TestFlight for testing, and can then be submitted for
   App Store review. The App Store listing needs a privacy policy URL that
   covers location, photos and report emails.

### 7.5 Google Play

1. Register at [Google Play Console](https://play.google.com/console/signup) as an
   organization and create an app.
2. Build the Android App Bundle:

   ```bash
   pnpm --dir mobile exec eas build --platform android --profile production
   ```

3. Upload the first build manually in Play Console (a Play Store requirement),
   then create a
   [Google service account key](https://docs.expo.dev/submit/android/) so later
   builds can be sent with `pnpm --dir mobile exec eas submit --platform android --latest`.

## 8. Files to update in the repository

When production moves to new accounts, update these files in one pull request
and merge it to `main`:

| File                                                                           | Setting                                   | New value                                                                                                             |
| ------------------------------------------------------------------------------ | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| [`backend/wrangler.jsonc`](backend/wrangler.jsonc)                             | `env.production.account_id`               | Cloudflare account ID                                                                                                 |
| [`backend/wrangler.jsonc`](backend/wrangler.jsonc)                             | `env.production.hyperdrive[0].id`         | Hyperdrive ID                                                                                                         |
| [`.github/workflows/deploy-backend.yml`](.github/workflows/deploy-backend.yml) | `CLOUDFLARE_ACCOUNT_ID`, `API_ORIGIN`     | Account ID and API URL                                                                                                |
| [`.env.example`](.env.example)                                                 | `CLOUDFLARE_ACCOUNT_ID`, `API_ORIGIN`     | Account ID and API URL (public values only)                                                                           |
| [`mobile/app.json`](mobile/app.json)                                           | `expo.owner`, `expo.extra.eas.projectId`  | Expo organization and project ID                                                                                      |
| [`mobile/app.json`](mobile/app.json)                                           | `ios.bundleIdentifier`, `android.package` | Optional: a Conservancy identifier such as `org.cascadespringsnature.app`; change only before the first store release |
| [`INSTALL.md`](INSTALL.md), [`README.md`](README.md)                           | Hosted API URL                            | New API URL                                                                                                           |

Never add passwords, keys, tokens or connection strings to these files.

## 9. Final verification checklist

- [ ] `pnpm backend:hosted:smoke` passes against the new `API_ORIGIN`.
- [ ] `curl https://cascade-springs-api.<subdomain>.workers.dev/ready` returns
      `{"status":"ok","database":"ok"}`.
- [ ] The app, built with the new `EXPO_PUBLIC_API_URL`, shows the preserve
      boundary, trails, landmarks and field-GIS layers.
- [ ] A test report sent to a staff address arrives by email with its photos,
      and the photo object exists in the S3 bucket under `report-photos/`.
- [ ] The test report appears in the app's **Submitted reports** tab, and its
      details and photo open.
- [ ] Re-submitting the same report (for example by retrying after airplane
      mode) does not send a second email.
- [ ] The S3 bucket shows **Block all public access: On**.
- [ ] SES shows **production access** granted, or every test recipient is verified.
- [ ] If automatic deployment is enabled, a push to `main` runs the
      **Deploy backend** workflow successfully.

## 10. Ownership handover and secret rotation

When the Conservancy takes over from the student team:

1. Make sure a Conservancy staff member is an **owner/administrator** on every
   account in section 1, with two-factor authentication.
2. If the existing team-created resources are transferred rather than
   recreated, **rotate every secret** afterward: create a new AWS access key and
   delete the old one, reset the Neon owner and runtime passwords (then update
   Hyperdrive with `wrangler hyperdrive update <id> --connection-string=…`,
   `.env.local` and the GitHub secret), and replace the Cloudflare API token.
3. Remove student team members from each account once the handover is complete.
4. Keep the password manager entry list from [section 2](#2-before-you-start)
   up to date.

Day-to-day operations — deploying changes, publishing GIS data updates,
checking email delivery and rolling back — are described in the
[hosted backend runbook](docs/development/cloudflare-backend-runbook.md) and the
[report delivery guide](docs/development/report-notifications.md).
