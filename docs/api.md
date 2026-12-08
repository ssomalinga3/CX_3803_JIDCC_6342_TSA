# API and interfaces

Baseline transport: S1 pp. 9 and 12. Required workflows: S3 stories 1–3 and 6–10. S1 does not specify URL paths, payload field names, error envelopes, or authentication transport. Public GIS reads are implemented. A development-only custom-recipient reporting API is available; remaining production reporting, tiles and additional filters remain proposed.

Use [J6-13](https://gatech-team-f1s41wh9.atlassian.net/browse/J6-13) for trail/boundary/landmark GeoJSON endpoints and [J6-18](https://gatech-team-f1s41wh9.atlassian.net/browse/J6-18) for cached read-only layer catalog/features. Reporting must support the existing [Figma recipient/review flow](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-260), including multiple explicitly listed recipients and recoverable validation failures; its payload and authorization rules still require D-03.

## Implemented operational endpoints

The local Worker foundation exposes `GET /health` for process liveness and
`GET /ready` for a Drizzle/PostGIS readiness query. Readiness returns `200` with
`{"status":"ok","database":"ok"}` or `503` with a generic
`DATABASE_UNAVAILABLE` error envelope. It uses `Cache-Control: no-store` and
never returns database error details. Public GIS endpoints are documented below; other domain endpoints remain proposed.

## Implemented request-error responses

Application error middleware returns the same `{ error: { code, message, fields: {} } }`
shape with `Cache-Control: no-store`. Malformed JSON returns `400 INVALID_JSON`,
the existing JSON parser's body limit returns `413 PAYLOAD_TOO_LARGE`, unsupported
charset/content encoding returns `415 UNSUPPORTED_MEDIA_TYPE`, other malformed
requests (including undecodable route parameters) return `400 INVALID_REQUEST`,
and unexpected handler failures return `500 INTERNAL_ERROR`. Messages are fixed;
raw bodies, URLs, parser messages, stack traces and dependency errors are not
echoed or passed to Express's default error logger. A failure after headers are
sent closes the response connection rather than emitting another response.

The existing JSON size limit is unchanged. The opt-in local reporting API has
its own bounded multipart parser.

## Development custom-recipient API (November 18, 2026)

The owner selected custom recipients first. `reports:dev` enables
`GET /api/v1/report-options` and `POST /api/v1/observations` with development
categories, report-scoped guest authorization, private S3 objects and pending
SMTP work. Production/default startup does not enable reporting. See the
[implemented contract and startup](development/custom-reports.md) and
[request/receipt examples](reporting-contract.md). Other reporting routes in
the proposed surface below are not implemented. The owner confirmed this
custom-only development release as the current acceptance scope. Unknown-route
404 responses are generic and no-store even when reporting is disabled.
The [mobile form](development/mobile-reporting.md) uses a network-only metadata
type from `reports/report-contract.ts`, with independent runtime validation and
SDK-compatible File multipart parts; no Node/image/database runtime is imported
into the mobile bundle.
Readiness/GIS failures keep their existing `503 DATABASE_UNAVAILABLE` responses.
Reverse-proxy, Wrangler development request logs and hosting/access-log policies
are outside this application handler and require separate review before deployment.

## Required interface behavior

| Boundary | Baseline contract |
| --- | --- |
| Mobile → GIS API | HTTPS GET; layer/trail data as GeoJSON or vector tiles; public read-only layers use caching headers |
| Mobile → reporting API | Guest or signed-in HTTPS POST using `multipart/form-data`, containing report text/metadata and JPEG/PNG file(s); no account required |
| GIS/reporting → data access | Drizzle operations and parameterized spatial SQL over the [source entities](data-model.md) |
| Reporting → S3 | Upload validated/sanitized images into private object storage; retain stable references |
| Reporting → email adapter → SES | Route using category/recipient configuration; SES API v2 notification over HTTPS |
| Staff UI → API | Authorized park-routed report filtering, status updates, and exports; exclude all custom-recipient reports |

## HTTP surface (public GIS reads implemented; other entries proposed)

| Method/path | Input and result | Access |
| --- | --- | --- |
| `GET /api/v1/layers` | Implemented public metadata catalog; pillar/type filters remain proposed | Public results limited to `is_public=true`; restricted access policy open |
| `GET /api/v1/layers/{layerId}/features` | Implemented: optional `bbox=west,south,east,north`; return a GeoJSON `FeatureCollection` | Same access check as parent layer |
| `GET /api/v1/layers/{layerId}/tiles/{z}/{x}/{y}` | Vector tile for a published tiled layer | Same access check as parent layer |
| `GET /api/v1/report-options` | Return approved categories and reporting choices | Guest-accessible; exclude private recipient details |
| `POST /api/v1/observations` | Multipart metadata plus `images`; return server observation ID and status | Guests or signed-in reporters; no client-assigned role/status |
| `GET /api/v1/observations` | Staff filters; proposed owner filter for personal report history | Staff see park-routed reports only; owner access requires valid account/guest ownership proof |
| `GET /api/v1/observations/{id}` | Authorized report detail and temporary media access | Park staff cannot access custom reports; owner/recipient access requires its own authorization |
| `PATCH /api/v1/observations/{id}` | Authorized status/recipient changes; return saved report | Authorized staff for park-routed reports only; cannot mutate custom reports |
| `GET /api/v1/observations/export` | Export authorized filtered records | Staff export excludes custom reports; format and researcher permissions open |

Static export routing must be distinguished from `/{id}` if these paths are adopted. History and safety data delivery remain open in D-05; they may use GIS feature properties or dedicated content interfaces. Authentication endpoints cannot be finalized until D-01 is resolved.

## Proposed report payload and processing

The December 7 mobile destination dropdown uses the existing explicit-recipient
contract: DPR or CSNC supplies its single approved email in `custom_recipients`;
Other supplies the reporter's entered addresses. All three keep `delivery_mode:
custom`, the existing ownership rules, and the private outbox. The API must not
infer an additional organization, category destination, or staff access from an
email address. Automatic park/category routing below remains a separate proposal.

The [guest reporting contract proposal](reporting-contract.md) collects the decisions for J6-27 and provides request and receipt examples for team review.

Use a JSON `metadata` multipart field containing `client_submission_id`, `category_id`, a GeoJSON Point `location`, capture time `captured_at`, `delivery_mode` (`park` or `custom`), and optional `note`, plus one or more `images` parts. Custom mode additionally requires a nonempty `custom_recipients` list. Field names are proposed; guest support and exclusion of custom reports from park administrators are confirmed by S8. These additions extend the source ER model and need migrations. Server receipt time and capture time must remain distinct when sending queued reports.

1. Accept guest or signed-in submissions. Validate category, coordinates, text, delivery mode, recipients, and image content/size. Derive account identity from the authenticated context when present; guests use a separate ownership mechanism, not a fabricated account or trusted client `user_id`.
2. For park mode, resolve category-based routing. For custom mode, validate and use only the reporter's listed recipients and persist the private access mode before any notification. Do not add category-default recipients or route failed/invalid custom submissions to staff. Recipient verification/delivery mechanics remain in D-03.
3. Save sanitized images and the observation/image records. Define recovery for partial S3/database failure; no success response may represent an incomplete accepted report.
4. Return the accepted report identity and status. Trigger a notification for the selected recipient. A stored report and a delivered email are different outcomes; email delivery failure must not silently lose the report.
5. Reconcile retried offline submissions without duplicate observations. Proposed implementation: scope a stable client submission ID to a verified account or guest submission context, enforce uniqueness, return the original result only to that context for identical retries, and reject conflicting reuse. Do not group all unauthenticated reporters into one owner or use an idempotency key alone to authorize report reads. Preserve custom mode/recipients across retries. D-07 must also define notification retries so report retries do not multiply emails.

The custom-only Worker queues an email job before committing a new report. If
the queue publish fails, the submission returns a retryable `503`; the mobile
client can retry with the same submission ID. The consumer sends only after
commit. Identical replays return the original receipt without publishing another
job. Each message carries the accepted report's category, capture
and acceptance times, shared coordinates or location-unavailable reason, note,
reference, and sanitized photos as inline attachments. The receipt confirms
durable report acceptance. Email delivery has its own
[outbox states](development/report-notifications.md#delivery-outcomes).

## Proposed response rules

Use `201` for first creation, `200` for a recognized identical replay/read/update, and `304` for valid conditional GIS requests. Return a structured error such as `{"error":{"code":"INVALID_REPORT","message":"…","fields":{}}}`. Distinguish invalid input (`400`), unauthenticated (`401`), forbidden (`403`), missing resource (`404`), conflicting replay/state (`409`), oversized upload (`413`), unsupported media (`415`), and temporary server failure (`5xx`).

The client retains a queued report until server acceptance is confirmed. Retry temporary connection/server failures and preserve validation failures for correction. Account-based authorization may require renewed sign-in; guest capture/submission/sync must remain available without an account. Guest credential recovery must not expose reports or silently convert their ownership. Exact retry limits, pagination, payload bounds, cache validators, and export format are open. These examples are a proposed contract, not an existing API.

## Implemented public GIS reads (November 1, 2026)

- `GET /api/v1/layers` returns `{ "layers": [...] }` with public metadata only.
  Each entry has `layerId`, `name`, `description`, `layerType`, nullable `pillar`,
  `source`, `isDemo`, and origin-relative `featuresUrl`. Ordering is by layer ID.
  `isDemo` is always `false`: synthetic demo data was removed on December 3, 2026,
  and demo-flagged layers are never listed or served (their features requests
  return the same 404 as an unknown layer).
- `GET /api/v1/layers/{layerId}/features` returns an RFC 7946 GeoJSON
  FeatureCollection with string feature IDs, object properties, SRID 4326
  longitude/latitude coordinates, and deterministic feature-ID ordering.
  Empty public layers return `200` with `features: []`.
- Optional `bbox=west,south,east,north` selects intersecting features via
  parameterized `ST_Intersects`; it returns full geometries, not clipped shapes.
  Four finite decimal values are required, longitude within [-180,180], latitude
  within [-90,90], west < east and south < north. Wrapped antimeridian boxes,
  repeated bbox parameters, missing values and zero-area boxes return `400`
  `INVALID_BBOX` with `fields.bbox`. Other filters/pagination are not implemented.
- Unknown and non-public layers return the identical structured `404 NOT_FOUND`.
  Visibility is checked in the same SQL statement as feature retrieval. Database
  failures return generic `503 DATABASE_UNAVAILABLE`; SQL and connection details
  are not returned or logged.
- Successful GIS reads use `Cache-Control: public, max-age=60`. Errors use
  `no-store`. A public response may remain in caches for up to 60 seconds after
  a visibility/data change; only publish data suitable for this policy. No
  application cache, custom validators, or Hyperdrive SQL caching is enabled.

[Mobile handoff](../backend/GIS-HANDOFF.md) contains exact requests/responses and
local addressing. [Contract types](../backend/src/modules/gis/types.ts) are
exported for client reuse without importing runtime database code. Native HTTPS
production transport remains required; local HTTP is development only.

## Approximate source trail names

This is the historical November 4 behavior, superseded by the supplied-trail
selection below. The KML snapshot and section mapping remain archival evidence.

The historical approximate import published ten derived LineStrings and eight
landmark Points through the same endpoints and stable layer IDs. Seven trail
identities are approximate sign matches. Named sections include `feature_kind:
trail`, shared `trail_id`, `name_assignment: approximate`, and `name_source`.
All derived lines retain `source_feature_id`, `source_name`, and inclusive
`source_vertex_start`/`source_vertex_end` for the unchanged source route.
Unassigned connections have `name_assignment: unassigned` and no `trail_id`;
clients must not infer missing names, difficulty or route completeness. Existing
source description/provenance fields remain intact. See the
[review table](../data/cascade-springs/README.md#approximate-trail-sections).

## Supplied trail selection (PR 2)

`cascade-map-trails` now returns 36 supplied shapefile segments under stable
GlobalID-based IDs, replacing approximate sections. Endpoints, visibility, bbox
semantics and cache headers remain unchanged. GeoJSON serialization now uses
up to 15 decimal places so converted vertices survive the PostGIS/API round trip.
PR 3 supersedes the old eight-landmark/boundary handoff as described below.

Properties distinguish allowlisted `source_properties` from normalized values
and `derived_values` provenance. They include source segment/UUID identity,
surface, roughness, available width in inches and geodesic `length_m`. Only one
segment supplies difficulty; blank/zero placeholders do not become measurements.
See the [implemented field, publication and import contract](../data/cascade-springs-gis/TRAILS.md).

## Supplied PDF context selection (PR 3)

The [selected layer/identity contract](../data/cascade-springs-gis/PDF-MAP.md#layer-and-identity-handoff)
adds water, natural-area, road and building polygons, replaces the guessed boundary,
and publishes 13 of the 22 archived landmark/source-annotation points. The seven
trail and PDF-derived layers have 60 published features. The separate Battle of
Utoy Creek layer adds one landmark. Routes, public access, bbox intersection and cache
headers use the existing endpoints unchanged. `building` is a new logical feature
kind; `road` also supports polygon footprints.

PDF properties retain `source_dataset`, `source_file`, `source_sha256`,
`source_group`, `source_paths` or `source_symbol`/page anchor/bbox, and positioning
limits. Waterfall retains the complete old My Maps feature in inert
`source_annotations`. Published My Maps annotations keep original IDs, coordinates and
HTML with explicit source labels. Clients must render descriptions as text and
never execute source markup or fetch linked media. Difficulty remains unchanged
by owner decision; no PDF fallback or safety semantics are added.

## Two-source terrain selection (PR 4)

The [terrain contract](../data/cascade-springs-gis/TERRAIN.md) adds public catalog
IDs `cascade-terrain-supplied` and `cascade-terrain-usgs`, both `layerType: terrain`.
Each returns Polygon `elevation_band` features plus one `hillshade` image-footprint
feature. The selected total becomes nine layers/131 features. Bbox, privacy,
content type and cache headers remain unchanged; there is no raster HTTP route.

Band properties include `elevation_min_ft_us`, `elevation_max_ft_us`,
`vertical_datum`, `source`, `source_dataset`, `source_sha256`,
`horizontal_registration` and `dataset_version`. Heights describe 20 ftUS display
intervals, not measured ascent. A hillshade adds `raster_key` and
`raster_sha256`; its ring defines ordered image corners. Clients supporting this
contract must match dataset version, source/image hashes and exact footprint to
their bundled descriptor before rendering. Arbitrary image URLs are not supported.
Metadata and app assets must be released together. The API does not serve files
under `data/` or turn bundled image availability into an offline catalog.

## Approximate cell-signal selection (PR 5)

The catalog adds `cascade-cell-signal` (`layerType: cell_signal`), with 677 public
Point observations of kind `signal_observation`. Five categorical `signal_class`
values and `source_pixel`, source/version and `positioning` metadata follow the
[signal contract](../data/cascade-springs-gis/SIGNAL.md). No exact reading or unit
is supplied. Full selected source data totals ten layers / 808 features. Existing
GeoJSON endpoints, bbox filtering, public/private restrictions and caching remain
unchanged; no new endpoint or live connectivity API is introduced. Failed or
incomplete signal snapshots use mobile's visible GIS error/retry path.


## Owner-authorized report reads

The active reporting configuration exposes `GET /api/v1/observations/:id` and
`GET /api/v1/observations/:id/photos/:position` (zero-based positions 0–2).
Both require `Authorization: Bearer <64 hexadecimal characters>`. Malformed or
missing tokens return 401 before storage access; unknown records, wrong owners
and missing photos return the same generic 404. Responses use `Cache-Control:
no-store` and `Referrer-Policy: no-referrer`.

Details return receipt IDs, accepted status/time, category ID/name, capture time,
note, location or absence reason, explicit recipients, per-recipient notification
states and photo positions. They never return digests, object keys or image URLs.
The photo endpoint rechecks ownership and private-object metadata before issuing
an HTTPS S3 URL with a 60-second lifetime and `expires_at`. A valid URL is itself
a temporary bearer capability. Acceptance and provider acceptance are distinct
from inbox delivery. There is no unauthenticated or cross-report guest list.
See [My Reports](development/my-reports.md).
