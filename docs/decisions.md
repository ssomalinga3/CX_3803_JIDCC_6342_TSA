# Open decisions and source reconciliation

## December 15, 2026 — Emergency help first release

The owner confirmed Emergency help with optional on-device coordinates and a
separately confirmed 911 phone handoff. Opening the feature does not submit an
incident, transmit location or notify an organization. Use the existing 30-second
map freshness rule with device accuracy/update time; hide expired fixes. Testing
must never actually call 911: simulator/browser handoff is blocked and automated
native-phone branches mock Linking.

This narrows the first release under D-11/J6-48/J6-49 and brings in J6-51.
Unapproved park contacts, extraction-point/nearest-route data, one-time location
transmission and live sharing are deferred, not implicitly satisfied. The
[emergency contract](development/emergency.md) records design adaptation,
interfaces and acceptance. There is no emergency backend or dispatch service.

## December 7, 2026 — Submitted reports bottom tab

The owner subsequently requested **Submitted reports** as a third bottom tab,
alongside **Map** and **Report**, on native and web. It opens the existing
installation-scoped history; details retain bearer-authorized access. This
supersedes the two-tab limitation below. Explore and Disclaimers remain hidden.
Tab switches retain the active draft. The history root has no back button;
report details return to Submitted reports. Existing `/my-reports` links redirect
to `/submitted-reports`.


## December 7, 2026 — installation-scoped My Reports

The owner requested past-report access without username/password accounts, using
256-bit per-report device secrets as 64-character hexadecimal bearer tokens.
The server retains only SHA-256 digests of decoded secret bytes. The original
secret authorizes report details and temporary private photo grants; report IDs,
null account references and claimed staff roles grant no access.

Submitted reports is a read-only history screen following Figma 51:101, now
available through its own bottom tab as clarified above. The installation retains an encrypted receipt
index and submitted metadata after completing the active draft. It pages that
local index in groups of 20 and authorizes each detail/photo separately with its
existing per-report secret. There is no global guest-list endpoint: independent
per-report credentials cannot enumerate all reports without introducing a new
identity contract. This is the installation-scoped implementation of J6-42;
a server-side paginated list under a shared identity remains outside this change.

Losing device data or ownership secrets can lose history access. Cross-device
recovery and staff follow-up messaging remain open; prototype follow-up examples
are not implemented as fictional messages. Previously completed receipts that
older app versions deleted cannot be reconstructed automatically. The optional
account reference already exists and adds no guest authorization behavior.
See [implementation and verification](development/my-reports.md).


## December 7, 2026 — Map and Report navigation for the client demo

The owner requested removing Explore and Disclaimers from the bottom navigation
to make the app's main actions clear for the client demo. Native and web tab
navigation now exposes only **Map** and **Report**. The starter screens and shared
disclaimer content remain in source for development; no replacement visitor
entry or inline caveats are added. This supersedes the earlier four-tab navigation
and the requirement to expose a dedicated Disclaimers tab. Report draft ownership,
tab-switch retention and explicit device-permission actions remain unchanged.

## December 7, 2026 — client-provided park report destinations

The project owner supplied these client-provided email destinations:

- **DPR — Department of Parks and Recreation:** `Parkscustomerservice@atlantaga.gov`
- **CSNC — Conservancy:** `info@cascadespringsnature.org`

The owner confirmed a reporter-selected dropdown: **DPR**, **CSNC**, or **Other**.
Choosing an organization replaces the recipient list with its single address;
Other enables the existing custom email entry. Switching from an organization
to Other clears that organization's address. Review shows the effective emails
before explicit submission; saved drafts and retries keep those exact addresses.
This resolves the destination-choice portion of D-03 and supersedes automatic
category routing for this email flow. The existing explicit-recipient delivery
contract (`delivery_mode: custom`) remains in use for all three choices. A preset
is an email shortcut, not permission to access a report through staff APIs.
No default recipients, staff access, fallback destinations or test emails are
added. Production categories and future staff workflow remain separate decisions.

## December 5, 2026 — report email without idle polling

The owner requested that the backend be able to scale to zero. A push-based
Cloudflare Queue replaces the one-minute email sweep. The existing Worker
handles HTTP and queue deliveries, and PostgreSQL keeps the authoritative
per-recipient delivery state. See [report delivery](development/report-notifications.md).

## December 4, 2026 — prompt email with full report content

The project owner requested a send attempt on report acceptance and selected
inline attachments for report photos. The Worker uses the durable custom-recipient
outbox for both immediate and scheduled delivery. Each listed recipient gets a
separate message with the visitor-reviewed report content, including capture time,
shared GPS coordinates or the reason location is absent, and the sanitized photos.
See [report delivery](development/report-notifications.md).


## December 3, 2026 — D-05 public landmark selection

The owner requested the nine proposed cuts from the visitor map. The
[public landmark selection](../data/cascade-springs-gis/PDF-MAP.md#public-landmark-selection)
removes five My Maps route notes, three unnamed rock outcrops, and Old Building
from the public map, while preserving their original source records. Confirm
the Specimen tree's identity with the Conservancy before changing its label or
publication.

## December 3, 2026 — synthetic demo GIS removed

The owner directed that the synthetic test GIS data (the “Demo area” box, demo
trails and demo landmarks) never appear again and be removed completely. The
demo seed and `db:seed` are deleted; migration `0005_remove-demo-gis` purges any
demo-flagged rows from every database it runs on; the API never lists or serves
a demo-flagged layer; and the app drops demo-flagged layers and features,
including from older offline caches, and no longer has a “Demo GIS” state.
Tests use their own non-demo fixtures. The `is_demo` column remains only as a
guard flag that importers always set to false.

## December 3, 2026 — point-of-interest stories from the Conservancy website

The owner asked for the existing points of interest to tell their own story in
the detail sheet, written from the Conservancy's public website. The sheet
shows bundled text and photos offline, keeps the source attribution, and ends
with a tappable link to the original page. External resources open only on
tap. This settles the content source for history text on these points (part of
D-05). Four existing landmarks have stories and retain their positions. The
Battle of Utoy Creek adds a fifth story at a new, approximate interpretive
point. Its location and supporting sources are tracked in the
[interpretive point record](../data/cascade-springs-gis/INTERPRETIVE-POINTS.md).
The owner confirmed the team works for the Conservancy, so its website text
and images are the client's own material (credits kept). Still open: the
boilerhouse photo match, and whether the 2020 map's “Pump House” is the boilerhouse. See
[sources, media and gaps](development/poi-stories.md).

## Report email transport (November 30, 2026)

The project owner chose the Amazon SES API v2 over HTTPS (AWS SDK) for report
notifications instead of SMTP, and reuses the existing backend IAM user that
already writes report photos to S3, now with an SES send-only grant. This
supersedes the November 18 rule that email uses separate SMTP credentials, and
the S1 baseline and supplied component diagram that show SMTP to SES. Reasons:
the API runs over plain HTTPS, so a hosted Worker could send later; the backend
already uses the AWS SDK for S3; and errors map cleanly to outbox outcomes.
Trade-off: one leaked key now exposes both private photos and sending as the
verified identity, so keep the SES grant limited to sending
(`ses:SendEmail`/`ses:SendRawEmail`) from that identity. Mail Manager SMTP and
separate IAM SMTP credentials were considered and not chosen.

## Report navigation (J6-72, November 19, 2026)

The project owner requested a bottom navigation Report tab between Map and
Explore. On November 30, the owner approved removing the shortcut from the
Map panel. Report opens the existing flow and shared draft from the tab bar.
My Reports remains J6-42.

## Offline reports and delivery (November 19, 2026)

The project owner selected custom-recipient email delivery first under J6-32.
Park routing awaits approved category-to-recipient mappings. For J6-33/J6-34,
retain local drafts/photos until an authorized receipt or explicit deletion,
and automatically retry only reports the visitor has explicitly submitted.
Keep ownership and private recipients unchanged across retries and restart.

## November 19, 2026 — light appearance only

The owner chose to keep the app in light mode at all times. With a dark-mode device, some screens had followed the system setting while others kept the Figma light palette. Native UI is pinned with `userInterfaceStyle: "light"` and the shared color-scheme hook always returns light. See [UI specification](design/ui-spec.md#design-direction-and-references).

## November 19, 2026 — hosted reporting

Hosted custom-recipient submissions are enabled with labeled development categories;
see [configuration and grants](development/cloudflare-backend-runbook.md#hosted-reporting-november-19-2026).
SMTP delivery, park routing and production category mapping remain pending.

## November 18, 2026 — J6-31 mobile development flow

The owner confirmed Figma route-first reporting and documenting actual taps from
Report an Issue through submit, counting permission/camera interactions separately.
Do not claim three taps or remove consent/review to meet older source wording.
Custom-only development routing continues. The owner subsequently deferred
Android and selected iOS verification for this task. See [flow and evidence](development/mobile-reporting.md).

## November 18, 2026 — initial custom-recipient submission

The owner selected custom recipients first and explicitly confirmed a
**custom-only development release** as the current scope. Implement the local guest API with
explicitly labeled development categories, private S3 images and durable pending
notification work. Email transport uses separate SMTP credentials. This enables
development submission/replay testing without inventing park destinations or
production category mappings. SMTP sending, mobile capture/offline restart,
production operational bounds, retention and scheduled abandoned-upload cleanup
remain separate; production setup is not a completion gate for this development
slice. See [implementation and limits](development/custom-reports.md).

The sources settle the main stack and feature direction, but do not settle the choices below. This register prevents implementation guesses from being mistaken for client decisions. Suggested decision participants are responsibilities, not assignments to named people.

| ID                               | Decision to record                                                                                                                                      | Evidence / conflict and implementation impact                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Participants                 |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| D-01                             | Authentication/session implementation, optional accounts, guest ownership/recovery mechanism                                                            | **Guest reporting confirmed by S8.** Account creation/sign-in cannot be required to capture, submit, or sync a guest report. Define secure guest report access and retry ownership; keep staff authentication required.                                                                                                                                                                                                                                                                             | Team                         |
| D-02                             | Remaining role/action matrix, staff UI platform, personal history/follow-ups, status transitions/export format                                          | **Custom-recipient reports hidden from park administrators, confirmed by S8.** Enforce this across staff lists, details, media, exports, notifications, and mutations. Staff roles cannot override this boundary. Public visibility of ordinary park-routed reports and guest history recovery remain open.                                                                                                                                                                                         | Client + team                |
| D-03                             | Production category/recipient configuration, recipient verification, and multiple-recipient schema                                                      | S6 already designs custom reporting to one or more listed email addresses with review/validation screens; this UI choice is established. S1 only models one assigned recipient. Resolve persistence, authorization, and delivery semantics without removing the existing custom-recipient flow. Prototype destination names are examples, not confirmed production routing.                                                                                                                         | Client + backend             |
| D-04                             | Image byte/dimension/count limits, unsupported capture formats, text-only reports, missing GPS/EXIF, stable S3 reference representation                 | S1 requires JPEG/PNG, upload limits, optional EXIF, private objects and expiring access URLs, but supplies no numeric limits or full permission-denial policy.                                                                                                                                                                                                                                                                                                                                      | Team + client                |
| D-05                             | GIS inventory/provenance/CRS/license, pillar/property schemas, protected layers, trail tolerance, history/safety content, elevation/temperature sources | S6 labels Historical elements “Cultural,” while S1/S2 define four pillars without Cultural; settle the mapping. S2 leaves datasets/study integration open. S3 needs history/safety data and offline trail assessment. J6-24 explicitly requires a buffer against GPS jitter, but supplies no numeric tolerance in its title.                                                                                                                                                                        | Client/data providers + team |
| D-06                             | Offline region/zoom/layer coverage, download UX, refresh/versioning, storage budget, device cache library                                               | S2 says coverage has not been measured. S3 commits to cached base map/trails and queued reports; S1 fixes local caching. Field measurements should size the design, not silently cancel the planned offline flow.                                                                                                                                                                                                                                                                                   | Field research + mobile      |
| D-07                             | Queue implementation, deduplication schema, retry policy, upload failure recovery, durable notification delivery                                        | S3 requires no lost/duplicate reports, but S1 lacks submission keys/delivery state. Define behavior after partial S3/database failure and a lost API response.                                                                                                                                                                                                                                                                                                                                      | Mobile + backend             |
| D-08                             | Reconcile older UI prose with existing Figma; define remaining accessibility/tap/proximity thresholds and unrepresented screens                         | S6 is the UI reference and has been inspected: it uses route-first reporting, a dedicated Choose GIS Layers screen, and proximity/emergency confirmation states. S3 says camera-first and three taps; J6-19 says drawer. Follow the linked Figma screens and record reconciliation rather than inventing replacements. Dedicated staff/3D/temperature screens were not identified.                                                                                                                  | UX + client                  |
| D-09                             | Report/media/location retention and deletion, local queue protection/sign-out policy, log redaction, abuse limits                                       | S1 establishes privacy principles without durations, device-storage policy, or operational limits.                                                                                                                                                                                                                                                                                                                                                                                                  | Client + team                |
| D-10                             | Hosting/deployment ownership, exact versions, supported devices, build distribution, backup/recovery and performance budgets                            | S1 selects technologies; S3 requires reproducible setup, checks, and an iOS build, but does not specify the operating environment or numeric budgets.                                                                                                                                                                                                                                                                                                                                               | Team + client                |
| D-11                             | Final safety scope and approved emergency content                                                                                                       | S2 says emergency vision is unclear. S3 plans offline references and explicit sharing; S4's live authority reporting is stretch. Do not assume an emergency-dispatch service.                                                                                                                                                                                                                                                                                                                       | Client + UX                  |
| D-12 (resolved November 1, 2026) | Generic `gis_layer` / `gis_feature` tables                                                                                                              | [J6-12](https://gatech-team-f1s41wh9.atlassian.net/browse/J6-12) calls for `trails`, `trail_boundaries`, `preserve_boundary`, and `landmarks` tables with `surface_type` and GiST indexes; S1 uses `gis_layer`/`gis_feature`. Project owner chose the generic model to prioritize flexibility. Trails, boundaries and landmarks are logical feature types; no separate physical tables or views are required. J6-12’s original wording remains historical scope and is reconciled by this decision. | Backend + team               |

## Resolved direction and documentation cautions

- **November 28, 2026 — J6-73 map panel:** The owner requested Apple Maps-style
  swipe-up expansion for information and swipe-down collapse for a clearer map,
  then explicitly confirmed keeping the current panel content with no search bar.
  Apply this to the existing main-map dock, preserving the dedicated GIS chooser,
  report flow, map/GPS state and iOS-first verification. Responsive snap heights
  and spring thresholds are implementation defaults documented in the UI spec.

- **November 18, 2026 — J6-54 3D scope:** The owner requested work from main,
  confirmed a separate renderer showing terrain and trails with user location,
  and selected the existing USGS elevation subset. The owner then specified a
  2D/3D option in GIS settings that replaces Map in place, with no entry button
  or new page. Native foreground permission/follow semantics are retained in
  3D; device position stays local. Further owner refinements place Map view last,
  keep unavailable 2D options visible but disabled, expand model width and height
  3×, drape the selected basemap's tiles, and add elevation-derived shading.
  Base map therefore remains enabled in 3D. New 2D contours/rings are deferred.
  Develop first on the iOS simulator and verify Android at the end. The owner
  subsequently requested Android parity and verification that hidden 3D does
  not continue doing rendering work. Release its browser/worker on hidden paths
  and defer large asset evaluation during 2D startup. See the
  [implementation record](development/terrain-3d.md). Broader production device,
  memory, field and performance acceptance under J6-53 remains open;
  implementation limits are engineering guards, not approved product budgets.

- **November 16, 2026 — J6-27 guest access and capture policy:** The owner selected
  the recommended first-release approach: a separate cryptographically random
  256-bit secret per report in platform secure storage, with only its digest on
  the server and access from the originating installation. Cross-device recovery
  is deferred to [J6-71](https://gatech-team-f1s41wh9.atlassian.net/browse/J6-71),
  coordinated with J6-41. The owner also approved 1–3 JPEG/PNG photos, 5 MiB each,
  16 MiB total request, 4,096 pixels per edge and 12 million decoded pixels;
  require a photo, convert unsupported formats on device where possible, strip
  metadata before storage and allow missing GPS with an explicit reason.
  See the [reporting contract](reporting-contract.md). This partially resolves
  D-01/D-04; account/session implementation, park category/destination values,
  recipient/media authorization, numerical retry/lease bounds and retention
  periods remain open. It does not provision S3 or implement uploads.

- **November 16, 2026 — J6-14 location follow:** The owner requested that the
  location button only zoom inward (default level 15.5; preserve closer zoom) and
  follow the user's location until the viewport is dragged. Recenter explicitly
  enables follow; manual map gestures end it. Zoom buttons retain follow and
  later fixes preserve zoom. Return to preserve and unavailable location/map or
  leaving the active Map session also end follow. See the
  [GPS interaction contract](design/ui-spec.md#foreground-gps-progress--november-4-2026).
  The owner subsequently approved one native-symbol location control replacing
  Use my location: first tap requests permission and follows the first fresh fix;
  later taps recenter/resume. Acquisition is busy, denial/retry and Settings
  recovery remain explicit, and interrupted first-fix requests cannot resume follow.

- **November 16, 2026 — source picker dismissal:** The owner confirmed that both
  Base map and Elevation source pickers stay open after selecting an item.
  Selection applies immediately; the selected radio and header update, and the
  source button explicitly collapses the options. This supersedes J6-68's
  earlier basemap auto-collapse behavior and retains Elevation's existing behavior.

- **November 13, 2026 — J6-68 basemap scope and public tile keys:** The owner
  dropped server tile caching and requested multiple providers/styles in one
  menu following the Elevation source pattern. The latest clarification permits
  app-visible public map keys when copied-key usage cannot incur charges beyond
  the free allowance; exhausting free usage is acceptable. This supersedes the
  earlier request to hide every tile key, and permits no administrative/service
  credentials in the app. Verify a provider-side zero-charge cap and actual
  Free-only account configuration before enabling a keyed source. Production
  eligibility, account evidence and offline coverage remain separate. See the
  [activation rules](security.md#zero-charge-rule-for-app-visible-keys) and
  [J6-68 provider research](development/basemap-options.md#disabled-provider-research).

- **November 19, 2026 — D-05 off-trail tolerance (Proposed, not approved):**
  J6-25 implements a friendly, non-blocking off-trail reminder using
  engineering defaults: off-trail beyond 20 m of a trail centerline, back on
  within 12 m, fixes worse than 25 m accuracy ignored, three consecutive fixes
  to change state, evaluated only inside the published boundary. The owner
  requested an erosion-focused message with a primary close action and a
  secondary "don't show again" choice. Numeric tolerances, protective geometry
  and safety wording remain open under D-05; see
  [off-trail indicator](development/off-trail-indicator.md).

- **November 12, 2026 — D-08 grouped elevation sources:** The owner requested
  the source-similarity explanation inside the dropdown and suggested grouping
  both datasets under one toggle. The chooser now has one Elevation switch and
  a source dropdown; only the selected source renders. USGS is the default,
  falling back to supplied DTM if unavailable. Switching off remembers the
  source, and Done/Back/retry keep the established draft/session behavior.
  The dropdown contains the short similarity and source-limit notes, a specific
  owner-requested exception to the general consolidated-disclaimer policy.
  Existing detailed source caveats remain in Disclaimers; no new note is added there.

- **November 12, 2026 — D-05 approximate two-source terrain:** The project
  owner authorized publishing the supplied DTM with its missing horizontal
  datum explicitly disclosed, and requested a separate national public elevation
  option with source/limitations clear for each. PR 4 implements separately
  attributed supplied-DTM and USGS 3DEP layers, each combining 20 ftUS bands and
  regenerated 2D relief. Source attribution appears in chooser/details and
  standing caveats remain in Disclaimers. The supplied GRS80 projection uses a
  ballpark/no-datum-shift assumption; this does not confirm a horizontal datum,
  survey accuracy, acquisition date, measured trail ascent or safety approval.
  National data is a preserved, resampled service subset; source intersections
  do not establish per-pixel acquisition/resolution. See
  [terrain evidence and contracts](../data/cascade-springs-gis/TERRAIN.md).

- **November 12, 2026 — D-10 initial hosted backend:** Project-owner direction
  selects one hosted Neon PostgreSQL 18/PostGIS database named `cascade-springs`
  and Cloudflare Workers in shared account `DCC-6342-TSAA`, without a persistent
  staging database or required custom domain. Retain `pg`/Drizzle through
  Hyperdrive with query caching disabled and a read-only runtime login. Explicit
  hosted commands use root private Neon env variables; existing local/CI Docker
  databases remain separate. The deployment workflow is prepared but requires
  GitHub secrets, review/merge and enablement. Budget/recovery ownership and a
  restore exercise remain open. See the [hosting runbook](development/cloudflare-backend-runbook.md).

- **November 5, 2026 — D-08 J6-19 implementation reconciliation:** The layer
  chooser follows the dedicated screen already documented from Figma, with Map
  back, individual switches and Done, rather than the ticket's older drawer
  wording. Draft edits apply with Done and cancel on other return actions;
  applied visibility is session-only. This records implementation behavior for
  review, not a new client approval or resolution of all D-08 items. Direct Figma
  visual matching remains unverified. D-05 pillar/category mapping stays open;
  show only supported pillar metadata, without inventing a Cultural assignment.
  See [UI progress](design/ui-spec.md#layer-selection-progress--november-5-2026)
  and [evidence](development/layer-selection.md).

- **November 4, 2026 — J6-14 GPS scope:** The project owner instructed us to
  focus on map/GPS and assume the current GIS data is correct for this work.
  Implement foreground permission, position display, recentering and location
  fallbacks against the existing data/API. This does not resolve production
  provenance/pillar mapping, offline coverage, or the off-trail tolerance in D-05.
  See the [map GPS implementation and acceptance checks](../mobile/README.md#foreground-map-gps-j6-14).

- **November 1, 2026 — D-10 local iOS workflow:** The project owner selected EAS cloud builds with a local iOS Simulator and local Metro, retaining Expo SDK 57 and the existing macOS installation. Reuse the team-owned project and `development` simulator profile. Native dependency/configuration changes require a new cloud build; JavaScript edits use local Fast Refresh. Reconsider host upgrades if native-build turnaround becomes disruptive. See the [mobile setup guide](../mobile/README.md) for commands and verification. Physical-device signing, store distribution, and the supported-device matrix remain open.
- **November 1, 2026 — D-12 generic GIS schema:** Project owner confirmed
  “lets do generic, we want to prioritize flexibility.” Use `gis_layer` and
  `gis_feature`, with text stable identifiers, SRID 4326 geometry, a layer FK,
  GiST geometry index and flexible JSON object properties. The implemented
  schema extends S1 with descriptions and provenance/demo metadata; pillar is
  nullable pending D-05. Separate tables in J6-12 are superseded by this decision;
  the ticket is not marked complete. See [data model](data-model.md) and
  [mobile handoff](../backend/GIS-HANDOFF.md). Synthetic development fixtures
  are authorized by this task; approved production datasets and pillar mappings
  remain open under D-05.

- **November 1, 2026 — D-10 local backend tooling:** Project-owner instruction
  authorizes the local Workers server, Docker PostgreSQL/PostGIS, and Drizzle
  foundation. Use nvm with the repository's existing Node pin and pnpm root
  lockfile. See the [backend setup guide](../backend/README.md) for implemented
  commands. This resolves the local development workflow only. Production
  Workers/Hyperdrive hosting remains proposed; database provider, staging,
  remote credentials, backups, budget, and deployment ownership remain open.
  This foundation did not resolve domain schemas; D-12 is resolved separately above.

- **October 11, 2026 — D-10 tooling only:** During the authorized development-environment setup, the project owner installed Node 24 through nvm. The repository pins the verified Node 24.21.0 and existing pnpm 10.26.2; see the [Expo setup guide](old-plans/expo-setup.md#3-establish-reproducible-tools). Expo SDK compatibility will be checked during scaffolding. Hosting, native device tooling, distribution, and deployment ownership remain open.
- **October 11, 2026 — D-10 EAS ownership and application identifiers:** To avoid the single-person-account trap flagged in [Expo setup section 10](old-plans/expo-setup.md#10-configure-native-builds-and-team-delivery-with-eas), the mobile project is owned by the shared Expo organization `cx3803jidcc6342tsa` rather than an individual student account. `eas init` created the team-owned project `@cx3803jidcc6342tsa/cascade-springs` (projectId `bca3cac0-3a82-45b8-9df3-3ad9186796ef`). The application identifier `com.cx3803team6342.cascadesprings` is set as both the iOS `bundleIdentifier` and Android `package` in `mobile/app.json`; these are baked into builds/signing and should be treated as stable. `mobile/eas.json` defines `development` (iOS Simulator development client — the only build the setup checklist hard-requires), `preview` (internal device distribution for team review), and `production` (reserved) profiles. **Still open under D-10:** signing ownership for physical-device/TestFlight builds (requires an Apple Developer account, ~$99/yr), supported-device matrix, EAS build budget, and whether the client expects device/store distribution. No `EXPO_TOKEN` or signing credentials are committed; CI build authentication remains a later step gated on these open items.
- **October 11, 2026 — S8:** Support guest reporting, including custom-recipient and offline submissions. No account or sign-in is required for these flows. Guest ownership/access implementation remains an engineering detail, not an open question about whether guests are allowed.
- **October 11, 2026 — S8:** Custom-recipient reports are private from park administrators. Deliver only to specified recipients and exclude the report and attachments from staff access and notifications. Neither category defaults, staff roles, nor delivery failures may override this choice. Applies to [security](security.md), [data](data-model.md), [API](api.md), [offline behavior](offline-gis.md), and [UI flows](design/user-flows.md).
- S2 proposed React Native or Flutter; S1 selects **React Native with Expo**. S3 says PostgreSQL with a possible ORM; S1 selects **PostGIS and Drizzle**. Use the detailed design's selected stack.
- S3 schedules 3D terrain and temperature history as stretch work. S1 specifies the 3D implementation if delivered; it does not establish a required release date. AR is consistently stretch.
- The sprint summary in S3 references story numbers inconsistently. Trace features using the actual story headings: reporting capture is story 6, staff routing is story 7, history is story 8, offline is story 9, and safety is story 10.
- S2's offline recommendations occasionally refer to R-03, while its requirements table identifies offline as R-07. The requirements table IDs are used throughout these specifications.
- Baseline report statuses describe staff workflow. Proposed queue and email delivery states describe transport; keep them distinct.

When resolving an item, add the chosen behavior, decision date, supporting client/team reference, and affected specification links. Update contracts and migrations together so future developers do not need to reconstruct the decision from discussion history.

Use the [existing Figma](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=0-1) for UI decisions and the [Jira backlog](https://gatech-team-f1s41wh9.atlassian.net/jira/software/projects/J6/boards/2/backlog) for implementation tracking. These documents supplement those artifacts; they do not establish a competing design or task board.

## November 4, 2026 — D-05 supplied source map

Project-owner instruction authorizes pulling the linked Google My Maps data into
the project as public GIS. The [snapshot inventory](../data/cascade-springs/README.md)
records the export, provenance, WGS84 coordinates, field mapping and limitations.
The import supplies one trail and eight landmarks; it does not resolve protective
boundaries, difficulty/surface attributes, pillar assignments, redistribution
licensing, surveyed alignment, or navigation tolerances. J6-22 and D-05 therefore
remain partially open. Source HTML is retained as inert metadata only.

## November 4, 2026 — D-05 full trail-network reference

The project owner supplied a park-sign photo as the eventual map-content target
and confirmed that its GIS will arrive later. Preserve the [reference and typed
structure](design/trail-network.md); retain generic GIS tables under D-12. The
planning inventory is not published GIS. Final field mapping, colors, source
geometry, licensing, current routing and safety alignment await provider data.

## November 4, 2026 — D-05 approximate trail-name assignments

The project owner explicitly authorized best-effort splitting of the current GIS
route and naming its sections from the physical sign, accepting incomplete coverage.
This supersedes the earlier prohibition on matching this route to sign names for
this limited task. Preserve source geometry; do not trace missing trails. Seven
identities are approximate; two connections remain unnamed. The
[section review table](../data/cascade-springs/README.md#approximate-trail-sections)
records evidence, uncertainty and reproducible vertex ranges. Full-network GIS,
official identity and navigation approval remain open. The owner confirmed
that the eight existing source points should be called landmarks in the app.

## November 11, 2026 — D-05 supplied GIS source foundation

The project owner requested integration of the supplied GIS folder and then
implementation of PR 1 from the [stack plan](tasks/gis-data-integration-plan.md).
The [source package](../data/cascade-springs-gis/README.md) retains the original
archive, loose map PDF and signal image, with hashes and reproducible inspection.
The [engineering ingestion contract](../data/cascade-springs-gis/INGESTION.md)
uses source GlobalID UUIDs for segment identity, separates raw/derived attributes,
records units and publication flags, and requires explicit ownership and atomic
replacement in later PRs. Generic tables under D-12 remain the selected schema.

This authorizes source preservation and the ingestion handoff, not a new source
license, survey certification or public safety claim. Source widths are inches;
blank difficulty and zero placeholders do not become normalized measurements.
Pillars, PDF difficulty precedence (including the Springs discrepancy and
conditional South Utoy guidance), terrain horizontal datum/alignment, hillshade
registration, signal units/registration and redistribution rights remain open.
No layer is imported or published by PR 1, and the current approximate data and
legacy commands remain unchanged until PRs 2 and 3 implement supersession.

## November 11, 2026 — D-05 supplied trail selection (PR 2)

The owner's request to implement PR 2 authorizes replacing approximate trail
sections with the supplied shapefile. Retain `cascade-map-trails`, use canonical
GlobalID feature IDs, preserve all 36 source segments and eight My Maps landmarks,
and leave the approximate boundary for PR 3. Both legacy source and new trail-only
commands select supplied trails under lock `(6342, 2)`; legacy conversion remains
archive-only. [The implementation record](../data/cascade-springs-gis/TRAILS.md)
defines field mapping, publication filtering, derivation and replacement checks.

Explicit source-name mapping groups Turkeyfoot and South Utoy for the app palette
while preserving their separate labels. Existing display colors remain, including
red West versus raw source `ORAN`. Source blank difficulty remains absent; only
Big Beech Spur supplies `easy`. Width units are inches and lengths are geodesic
segment measurements. This implements the engineering contract without treating
PDF difficulty observations as approval. Licensing, surveyed accuracy, safety
tolerances, pillars, PDF precedence and raster/signal registration remain open.

## November 12, 2026 — D-05 PDF context and difficulty policy (PR 3)

The owner requested PR 3 from the supplied GIS stack and explicitly selected
“Leave difficulty unchanged.” The supplied PDF therefore provides context and
15 landmark symbols, but no route-level difficulty fallback. Springs Easy in
the PDF conflicts with the prior Moderate sign transcription; South Utoy has
conditional uphill-to-Battle-Ridge guidance. These observations remain evidence,
not segment-level defaults. PR 2 colors/attributes remain unchanged.

[The extraction/reconciliation record](../data/cascade-springs-gis/PDF-MAP.md)
defines projected registration, per-layer ownership, shared lock (6342, 2),
legacy replacement and source IDs. The hand-drawn boundary is superseded,
Waterfall has one physical marker with both source records, and unmatched My Maps
annotations retain explicit source labels. Spring vs Frog Pond / Spring physical
identity remains unresolved. Generic `building` and polygon `road` kinds extend
the logical contract without new tables. Pillars, licensing, safety tolerances,
field accuracy and terrain/signal registration remain open.

## November 13, 2026 — D-05 approximate cell-signal recovery (PR 5)

The owner's request to implement the fifth stacked GIS slice authorizes a
reproducible approximate source-observation layer. The [signal record](../data/cascade-springs-gis/SIGNAL.md)
preserves 677 recoverable categorical samples, manual controls, fit/withheld
residuals, rejected components, exclusion masks and source pixels. It explicitly
retains the basemap boundary mismatch, extrapolation and unknown source GPS/class
accuracy. This is not approval of a unit such as dBm, an exact reading, carrier,
survey date, current connectivity, interpolation, field accuracy or safety use.
Pillar assignment, licensing and raw survey provenance remain open.

## November 13, 2026 — D-10 primary iOS simulator

The owner explicitly requested iOS 26 as the primary simulator target and asked
that development documentation reflect it. Use an iOS 26 iPhone for daily native
verification and screenshots; the existing `Cascade iOS 26` device is an iPhone 17
on iOS 26.3. Older runtime checks supplement this target and must retain their
actual runtime labels. This does not certify physical devices or replace Android
checks, JavaScript exports or native compilation evidence.

## November 13, 2026 — D-08 natural rendering order

The owner requested a stacked PR for natural GIS z ordering. The selected
[paint order](development/map-layer-order.md) puts ground and analytical overlays
below route strokes, place markers and labels above strokes, and GPS above GIS.
This refines the older J6-19 “trails always on top” title for marker legibility;
it does not change Jira ownership, palette, geometry, visibility defaults or access.
Stable empty terrain slots and explicit native placement remove mount-order
dependence. Hit priority follows landmark → trail → observation for crowded hits.

## November 13, 2026 — D-08 public visibility presets

The owner requested Visitor (basic trails), Staff (useful context) and Researcher
(more layers) as three chooser options in a PR above natural rendering order.
The [initial mapping](development/layer-presets.md) uses trail/boundary/landmark
for Visitor, adds water/roads/buildings/natural areas plus USGS elevation for
Staff, and adds signal observations for Researcher. Supplied elevation is the
fallback when USGS is absent; the Elevation source dropdown selects one alternative at a time. These are
engineering defaults for the current public catalog, not claims of client-approved
role permissions. Each fresh session starts in Visitor. Applied preset/overrides
survive in-session retry, choices stay editable, and unknown content
starts hidden. Persistence across restarts is not added. Existing access rules,
source caveats and report routing are unaffected.

### December 7, 2026 — Researcher soil survey default

The owner added Soil survey map units to Researcher alongside the soil key in
Map details. The default applies to the published SSURGO layer when available.
Visitor and Staff leave it off by default, and all presets retain the manual switch.

### Owner clarification — immediate layer changes

The owner requested that preset and switch choices always update filters and
that the separate Back button be removed. The chooser now applies each change
immediately. Done only returns to Map and remains available without a catalog;
system/swipe back also retains changes. This supersedes the earlier draft/apply/
cancel interaction for layer selection. Session-only storage and preset defaults
are unchanged.

## November 14, 2026 — PR stack integration

The restack reconciles the grouped elevation chooser from #32 with the immediate
preset changes from #40. Presets, individual switches and source choices all
apply immediately; Done and native back retain them. One Elevation switch and
its source dropdown display only one terrain source at a time. The dropdown
retains the matching chevron and stays open after source selection. Visitor
starts with elevation off; Staff and Researcher prefer USGS, falling back to the
supplied source. Selecting a preset resets custom visibility; turning Elevation
off retains its chosen source. This incorporates the already confirmed parent
behaviors and supersedes the earlier draft/cancel and dual-source switch wording.

## November 15, 2026 — J6-68 basemap source choices

The owner requested implementation from the uncommitted basemap plan, placed on
top of the native GitHub PR stack, with iOS development followed by Android
end-to-end checks. During implementation the owner explicitly selected immediate
basemap changes, matching current layers/presets. Done, swipe and system back
retain choices; this supersedes the original basemap draft/cancel plan.

Enable the five verified keyless OpenFreeMap styles and four USGS services.
No provider accounts or keys were supplied or activated. Keyed candidates remain
disabled under the existing zero-charge gate; no paid plan, account signup,
server cache or offline coverage is inferred. Preserve the separate offline
prototype as an explicit configured source. See the [implementation record](development/basemap-options.md).

## December 3, 2026 — D-05 City preserve boundary replacement

The project owner selected the City of Atlanta Parks polygon as the source for
the existing preserve boundary. Preserve the `cascade-map-boundary` layer ID,
visibility defaults and purple styling. Source and legacy import commands select
the City polygon, and the georeferenced PDF extraction retains the former
polygon as source evidence. See the [boundary source and verification](development/field-gis/atlanta-park-boundary.md).
