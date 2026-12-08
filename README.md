# Cascade Springs Smart GIS

**Mapping Atlanta's Ecological Core** — a mobile GIS application for the
Cascade Springs Nature Preserve in Atlanta, Georgia.

Built by CX 3803 / DCC 6342 Team TSA for client David Lloyd Davis of the
Cascade Springs Nature Conservancy. The app lets visitors, restoration workers
and researchers navigate the preserve on an interactive map, explore GIS layers
across the four sustainability pillars (Human, Social, Environmental and
Economic), learn about the preserve's landmarks, and send geotagged field
reports with photos — including from parts of the preserve with little or no
cell signal.

| Delivery document              | Link                                                                    |
| ------------------------------ | ----------------------------------------------------------------------- |
| Release notes (this file)      | [Release notes — version 1.0](#release-notes--version-10)               |
| Installation guide             | [INSTALL.md](INSTALL.md)                                                |
| Production configuration guide | [CONFIGURATION.md](CONFIGURATION.md)                                    |
| Detailed design document (PDF) | [Detailed_Design_Document_V2.pdf](docs/Detailed_Design_Document_V2.pdf) |
| Technical specifications       | [docs/README.md](docs/README.md)                                        |

**To install and run the app, follow the [Installation Guide](INSTALL.md).**

## Contents

- [What the app does](#what-the-app-does)
- [Release notes — version 1.0](#release-notes--version-10)
  - [New features](#new-features)
  - [Bug fixes](#bug-fixes)
  - [Known issues](#known-issues)
- [System overview](#system-overview)
- [Repository layout](#repository-layout)
- [Further documentation](#further-documentation)
- [Team](#team)

## What the app does

| Area           | What a user can do                                                                                                                                                    |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Map**        | See the preserve boundary, trails and landmarks on an interactive map; follow their own GPS position and compass heading; choose a basemap; switch between 2D and 3D. |
| **GIS layers** | Turn individual layers on and off, or apply a Visitor, Staff or Researcher preset. Tap any feature to see its details and source.                                     |
| **Learn**      | Read illustrated stories about the preserve's points of interest and rotate 3D models of the boilerhouse and springhouse.                                             |
| **Report**     | Send a field report with 1–3 photos, location, time, category and note to the Department of Parks and Recreation, the Conservancy, or custom email addresses.         |
| **Offline**    | Keep using previously downloaded map data and save reports without signal; submitted reports are sent automatically when the connection returns.                      |

The app targets **iOS** first (verified on iOS 26) and also runs on **Android**.

## Release notes — version 1.0

**Release date:** December 8, 2026 · **App version:** 1.0.0 · **Platforms:**
iOS (primary) and Android · **Hosted API:**
`https://cascade-springs-api.dcc-6342-tsaa.workers.dev`

This is the first release of Cascade Springs Smart GIS. It contains all features
developed by the team during the project. Pull request numbers link to the
change on GitHub.

### New features

#### Interactive preserve map and GPS

- **Native interactive map** of the preserve built on MapLibre, with pan, pinch
  zoom, zoom buttons and a **Return to preserve** control
  ([#6](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/6),
  [#14](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/14)).
- **Real-time GPS location** with a single Follow-my-location button, a blue
  position dot, reported accuracy and recentering
  ([#10](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/10),
  [#49](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/49)).
- **Privacy-first location handling:** location is requested only when the
  user taps the location control; denial keeps the map fully usable, and
  coordinates are never logged or sent with map requests
  ([#7](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/7),
  [#16](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/16),
  [#25](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/25)).
- **Compass heading** shown as a facing direction on the blue dot
  ([#62](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/62)).
- **Off-trail erosion reminder** that appears when the user leaves the trail,
  with a buffer so GPS jitter does not cause flickering
  ([#55](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/55)).
- **Collapsible map panel** with smooth swipe gestures, and a **Layers** button
  in the map header that stays readable at larger text sizes
  ([#64](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/64),
  [#74](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/74),
  [#101](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/101)).
- **Simple two-tab navigation:** Map and Report
  ([#59](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/59),
  [#72](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/72),
  [#105](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/105)).
- **Springhouse app icon** rendered from the team's 3D model
  ([#80](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/80)).

#### GIS layers and map content

- **Supplied Cascade Springs GIS data:** 36 trail sections with park-sign
  colors and names, landmarks, map context and the City of Atlanta's official
  preserve boundary
  ([#9](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/9),
  [#13](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/13),
  [#29](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/29)–[#31](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/31),
  [#81](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/81)).
- **Elevation** from both the supplied survey and USGS data, shown as 2D relief
  and contours
  ([#32](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/32)).
- **Approximate cell-signal layer** recovered from field observations, so
  visitors can see where coverage is weak
  ([#38](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/38)).
- **Twelve public field-GIS overlays:** Neighborhood Planning Units, Fulton
  County tax parcels, Atlanta neighborhoods, City Council districts, streams,
  the Utoy Creek watershed, FEMA flood zones, 2018–2023 tree-canopy change,
  National Wetlands Inventory, USDA soils, Utoy Creek water-quality stations
  and the Battle of Utoy Creek
  ([#82](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/82),
  [#84](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/84)–[#93](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/93),
  [#96](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/96)).
- **Independent layer toggles** in a compact, organized layer picker, with
  layers drawn in a natural order (trails always on top)
  ([#27](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/27),
  [#39](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/39),
  [#97](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/97)).
- **Visitor, Staff and Researcher presets** that set sensible default layers
  for each audience
  ([#40](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/40)).
- **Feature detail sheets:** tap a trail, landmark or overlay to see its
  attributes and data source
  ([#22](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/22)).
- **Multiple free basemaps:** Standard, Light, Bright, Dark and Fiord street
  maps, plus USGS imagery, topographic and shaded-relief maps
  ([#47](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/47)).
- **3D terrain view** with trails draped over elevation on iOS and Android
  ([#54](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/54)).

#### Education

- **Point-of-interest stories** with text, photos and source links from the
  Conservancy's website, available offline, including a new Battle of Utoy
  Creek interpretive point
  ([#94](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/94),
  [#95](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/95)).
- **Interactive 3D models** of the boilerhouse boiler and the stone
  springhouse, reconstructed from on-site scans
  ([#65](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/65),
  [#66](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/66),
  [#78](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/78)).

#### Field reporting

- **Guest reporting without an account:** capture or choose 1–3 photos,
  confirm location and time, choose a category, add an optional note, review
  and submit ([#53](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/53)).
- **Report destinations:** choose **DPR** (Atlanta Department of Parks and
  Recreation), **CSNC** (Cascade Springs Nature Conservancy) or **Other** to
  enter custom email addresses
  ([#102](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/102)).
- **Secure photo handling:** photos are validated, stripped of embedded
  metadata and stored in a private, encrypted Amazon S3 bucket
  ([#51](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/51),
  [#52](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/52),
  [#56](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/56)).
- **Duplicate-free submission:** every report carries a unique ID and a private
  ownership secret, so a retried submission never creates a second report
  ([#36](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/36),
  [#52](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/52)).
- **Report emails:** each recipient receives a styled HTML email with the full
  report, location and attached photos, sent through Amazon SES as soon as the
  report is accepted
  ([#60](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/60),
  [#69](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/69)–[#71](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/71),
  [#99](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/99),
  [#100](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/100)).

#### Offline operation

- **Offline GIS snapshot:** the last good copy of the map layers is saved on
  the device and kept even if a later refresh fails
  ([#35](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/35),
  [#41](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/41)).
- **Offline basemap download** for the preserve area, with download and
  removal controls
  ([#37](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/37),
  [#77](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/77),
  [#98](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/98)).
- **Encrypted report drafts** that survive app restarts, with photos protected
  by a key held in the device keychain
  ([#61](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/61)).
- **Automatic retry on reconnect:** submitted reports queued offline are sent
  when the app returns to the foreground with a connection
  ([#63](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/63),
  [#104](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/104)).

#### Backend and infrastructure

- **REST API** (TypeScript, Express) serving public GIS layers as GeoJSON and
  accepting multipart report submissions
  ([#1](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/1),
  [#5](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/5)).
- **PostgreSQL/PostGIS database** managed with Drizzle ORM migrations, runnable
  locally in Docker ([#2](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/2)).
- **Hosted production backend** on Cloudflare Workers with a Neon serverless
  PostGIS database, Cloudflare Queues for email and a CI-gated deployment
  workflow ([#34](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/34),
  [#100](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/100)).
- **Developer tooling:** EAS cloud builds for iOS and Android, shared
  iOS/Android simulator workflow, a GPS "walking" panel for simulated field
  testing, Windows setup support and automated CI checks
  ([#3](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/3),
  [#24](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/24),
  [#45](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/45),
  [#48](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/48)).

### Bug fixes

Bugs discovered and fixed during development of version 1.0:

| Fix                                                                                       | Pull request                                                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The classic iOS tab bar was transparent and showed the map through it.                    | [#12](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/12)                                                                                                                                             |
| A visible gap appeared between the map and the native tab bar.                            | [#14](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/14)                                                                                                                                             |
| Turning off device location services did not show the correct fallback message.           | [#15](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/15)                                                                                                                                             |
| Request error messages could expose private details; errors are now redacted.             | [#16](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/16)                                                                                                                                             |
| Cancelled location requests and late GPS callbacks could update the map after leaving it. | [#25](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/25)                                                                                                                                             |
| Backend development and test commands failed on Windows.                                  | [#23](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/23)                                                                                                                                             |
| Combined layer loading could add duplicate features.                                      | [#26](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/26)                                                                                                                                             |
| A failed GIS refresh could replace the newest saved map data.                             | [#41](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/41)                                                                                                                                             |
| The feature-detail **Done** button sat under the Android system bar.                      | [#50](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/50)                                                                                                                                             |
| Re-encoding report photos reduced quality; metadata is now removed without re-encoding.   | [#56](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/56)                                                                                                                                             |
| Some screens switched to dark mode while others stayed light; the app now stays light.    | [#58](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/58)                                                                                                                                             |
| The USGS "Aerial + Topographic" basemap failed after USGS retired the service.            | [#68](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/68)                                                                                                                                             |
| Report navigation appeared in two places at once.                                         | [#72](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/72)                                                                                                                                             |
| Report photos could disappear when the system cleared the app's cache.                    | [#75](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/75)                                                                                                                                             |
| A retry could start before a previous failure had been saved.                             | [#76](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/76)                                                                                                                                             |
| Offline map downloads and removals could interfere with each other.                       | [#77](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/77), [#79](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/79), [#98](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/98) |
| Low-value and duplicate landmark pins cluttered the visitor map.                          | [#95](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/95)                                                                                                                                             |
| The map header text overlapped at larger accessibility text sizes.                        | [#101](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/101)                                                                                                                                           |
| Queued reports were not restored after an app restart.                                    | [#104](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/104)                                                                                                                                           |

### Known issues

Known bugs and limitations in version 1.0:

| Issue                                                                                                                                                                                                                                                                                                 | Workaround or status                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **iPhone installs expire after 7 days.** The project has no paid Apple Developer Program account, so the app cannot be distributed through TestFlight or the App Store, and builds signed with a free Apple ID stop opening after 7 days.                                                             | Reinstall from Xcode as described in the [Installation Guide](INSTALL.md#builds-for-physical-phones). Enrolling in the Apple Developer Program ($99/year) removes this limit.                                    |
| Dragging the **Map details** panel upward can stretch it past its opening height.                                                                                                                                                                                                                     | Collapse and reopen the panel. A fix is in review in [#107](https://github.com/ssomalinga3/CX_3803_JIDCC_6342_TSA/pull/107).                                                                                     |
| Report emails are not guaranteed. If Amazon SES returns an ambiguous error, the email is marked _uncertain_ and is not resent automatically, so a recipient may miss a report email or, rarely, receive it twice. A _delivered_ status means SES accepted the message, not that it reached the inbox. | The report itself is always saved. Maintainers can review uncertain notifications and resend them manually ([runbook](docs/development/cloudflare-backend-runbook.md)).                                          |
| Online basemap tiles occasionally fail to load, and the first map load on a slow Android Emulator can time out.                                                                                                                                                                                       | Tap **Retry** on the map. On the emulator, use hardware acceleration and see [emulator DNS troubleshooting](docs/development/windows-android.md#5-verify-the-app-and-diagnose-connectivity) if tiles never load. |
| Some map data is approximate: the cell-signal layer is recovered from a coverage image, the Battle of Utoy Creek point is an approximate interpretive location, and the Specimen tree's identity and the boilerhouse photo match are not yet confirmed by the Conservancy.                            | Treat these layers as guidance, not survey data. Corrections can be made in the [GIS source data](data/cascade-springs-gis/README.md).                                                                           |
| Two automated tests are timing-sensitive: a backend GIS import-lock test and a mobile layout test can time out on slow or heavily loaded machines.                                                                                                                                                    | Rerun the suite on an idle machine. These are test-timing failures, not app defects.                                                                                                                             |

## System overview

```text
Mobile app (React Native + Expo, MapLibre)
        │  HTTPS: GeoJSON layers, multipart reports
        ▼
REST API (TypeScript + Express on Cloudflare Workers)
        ├── PostgreSQL + PostGIS (Neon in production, Docker locally)
        ├── Amazon S3 (private report photos)
        └── Cloudflare Queue → Amazon SES (report emails)
```

| Layer             | Technology                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------------- |
| Mobile            | React Native 0.86, Expo SDK 57, TypeScript, MapLibre React Native, MapLibre GL JS (3D terrain) |
| API               | Node.js 24, TypeScript, Express 5, Cloudflare Workers (Wrangler)                               |
| Data              | PostgreSQL with PostGIS, Drizzle ORM, Neon, Cloudflare Hyperdrive                              |
| Storage and email | Amazon S3, Amazon SES, Cloudflare Queues                                                       |
| Tooling           | pnpm workspace, Jest, ESLint, Prettier, GitHub Actions, Expo Application Services (EAS)        |

The [Detailed Design Document](docs/Detailed_Design_Document_V2.pdf) explains
the architecture, data model, security design and user interface in full.

## Repository layout

| Path                                   | Contents                                                            |
| -------------------------------------- | ------------------------------------------------------------------- |
| [`mobile/`](mobile/)                   | React Native / Expo application source, tests and assets            |
| [`backend/`](backend/)                 | REST API, database schema and migrations, import scripts and tests  |
| [`data/`](data/)                       | Supplied and public GIS source data, 3D model sources               |
| [`docs/`](docs/)                       | Specifications, design document, developer runbooks and screenshots |
| [`scripts/`](scripts/)                 | Developer utilities such as the simulated GPS walking panel         |
| [`tools/`](tools/)                     | GIS data-preparation tools                                          |
| [`INSTALL.md`](INSTALL.md)             | Installation guide                                                  |
| [`CONFIGURATION.md`](CONFIGURATION.md) | Production configuration guide                                      |

## Further documentation

- [Installation Guide](INSTALL.md) — prerequisites, build, install, run and troubleshooting.
- [Production Configuration Guide](CONFIGURATION.md) — creating the Expo, Apple, Google, Neon,
  AWS (S3, SES, IAM), Cloudflare and GitHub resources that production needs.
- [Detailed Design Document (PDF)](docs/Detailed_Design_Document_V2.pdf).
- [Project specifications index](docs/README.md) — architecture, data model, API,
  security, offline behavior, UI specification and user flows.
- [Decision log](docs/decisions.md) — product and engineering decisions made with the client.
- [Backend guide](backend/README.md), [mobile guide](mobile/README.md) and
  [hosted backend operations](docs/development/cloudflare-backend-runbook.md) for maintainers.
- [Figma prototype](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=0-1)
  and [Jira backlog](https://gatech-team-f1s41wh9.atlassian.net/jira/software/projects/J6/boards/2/backlog) (team access).

## Team

| Name              | Contributions                                       | Contact                |
| ----------------- | --------------------------------------------------- | ---------------------- |
| Aarav Joglekar    | Backend Node/TypeScript server and test scaffolding | ajoglekar32@gatech.edu |
| Theodore Halpern  | GIS layers feature and map points of interest       | thalpern3@gatech.edu   |
| Shriyan Somalinga | Reporting feature and quality-of-life improvements  | ssomalinga3@gatech.edu |

Point-of-interest text and images are used courtesy of the
[Cascade Springs Nature Conservancy](https://cascadespringsnature.org/),
with credits shown in the app.
