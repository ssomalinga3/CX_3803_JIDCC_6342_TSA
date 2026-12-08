# Data model

Baseline: S1 pp. 10–12, including Figure 2. The entity table below transcribes that ER diagram; the implemented GIS schema is described separately. `PK` means primary key and `FK` means foreign key.

Implementation references: [J6-12 spatial tables/indexes](https://gatech-team-f1s41wh9.atlassian.net/browse/J6-12), [J6-17 layer schema](https://gatech-team-f1s41wh9.atlassian.net/browse/J6-17), and [J6-22 trail geometry](https://gatech-team-f1s41wh9.atlassian.net/browse/J6-22). J6-12 names separate spatial tables, a `surface_type` field, and GiST indexes. D-12 now resolves this in favor of generic tables; feature types are logical classifications.

## Entities

| Entity | Fields in the source ER diagram |
| --- | --- |
| `role` | `role_id int PK`, `role_name varchar`, `description text` |
| `user` | `user_id int PK`, `name varchar`, `email varchar UNIQUE`, `password_hash varchar`, `role_id int FK`, `created_at timestamp` |
| `recipient` | `recipient_id int PK`, `name varchar`, `email varchar`, `agency varchar` |
| `category` | `category_id int PK`, `pillar varchar`, `name varchar`, `default_recipient_id int FK` |
| `status` | `status_id int PK`, `status_name varchar` |
| `observation` | `observation_id int PK`, `user_id int FK`, `category_id int FK`, `status_id int FK`, `assigned_recipient_id int FK`, `location geometry`, `note text`, `created_at timestamp` |
| `observation_image` | `image_id int PK`, `observation_id int FK`, `image_url varchar`, `exif_lat float`, `exif_lng float`, `captured_at timestamp` |
| `gis_layer` | `layer_id int PK`, `pillar varchar`, `name varchar`, `layer_type varchar`, `is_public boolean` |
| `gis_feature` | `feature_id int PK`, `layer_id int FK`, `geometry geometry`, `properties jsonb` |

## Relationships and meaning

- One role has many users; each user references one role. The source roles are **Visitor**, **Worker**, and **Administrator**.
- Signed-in users and guests submit observations. S8 requires a nullable user reference or equivalent guest-submitter representation; no account is required. Category/status relationships remain, but destination relationships must distinguish park routing from private custom recipients.
- A category references its default recipient; many categories may share a recipient. The observation's assigned recipient records where that report was routed, separately from the category default.
- An observation has attached image records; S1 describes one or more photos. The maximum count and whether a text-only report is allowed are open (D-04).
- Each GIS feature belongs to one layer in S1. Trails, preserve boundaries, and landmarks are feature geometries in that ER diagram; D-12 confirms generic physical tables.

The four pillar values are **Human**, **Social**, **Environmental**, and **Economic**, used consistently by layers and categories. The exact catalog and assignment of base layers to pillars are unresolved. Status examples are **Submitted**, **In Review**, and **Resolved**; the complete transition/reopening policy is not specified.

The existing [Figma layer screen](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=32-40) uses a “Cultural” history badge; map that label explicitly in D-05 rather than silently extending the four-pillar enum. The [recipient screen](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-260) already supports multiple email destinations, so D-03 must extend or reconcile the single-recipient model to support the designed flow.

## Spatial and media constraints

- S1 specifies PostGIS geometries using **SRID 4326**. `observation.location` is a point. GIS features may be points, lines, or polygons as appropriate to the dataset.
- Exchange layer data as GeoJSON `FeatureCollection` objects; use longitude then latitude in coordinate arrays. Preserve the source coordinate system during ingestion until data is correctly transformed into the storage SRID.
- Keep flexible non-spatial GIS attributes in `properties`. Trail surface/difficulty, interpretive content, and emergency access information need agreed property schemas before ingestion (D-05).
- `note` is optional. EXIF is supplemental: reports must not depend solely on an image containing GPS/time metadata. Do not invent EXIF values when they are absent.
- Store image bytes in private S3, not the database. S1 calls the persisted reference `image_url`, but access is through expiring presigned URLs. Persist a stable object reference and generate temporary access URLs on demand; the exact column representation is open in D-04.

## Schema details to finish before migrations

### Confirmed additions required by S8

The ER table above remains a transcription of S1. The implementation schema must additionally support:

- Guest submission without a `user` account, while distinguishing each guest's ownership/access context. Do not treat all rows with a null `user_id` as one owner.
- A persisted delivery/access mode distinguishing park-routed from custom-recipient reports. Proposed field: `delivery_mode` with `park` and `custom` values. Custom mode denies park-administrator access to the report and all image records.
- One or more explicit custom destinations, separate from the category's default recipient. A custom report must not acquire a park recipient through a default or fallback; `assigned_recipient_id` cannot remain an unconditional required park-staff reference.
- Ownership and duplicate-submission identity for both guest and account-based reports, including offline retries. An observation ID or recipient email alone is not an access credential.

These are confirmed behavior/schema requirements, while column names, recipient relations, and guest access credentials remain implementation choices under D-01/D-03/D-07.

The J6-28 persistence draft uses a unique client submission UUID, an account
identifier or report-scoped guest digest, a request digest, and ordered private
object references. The accepted row keeps the effective routing mode and
recipient addresses together. The internal repository records the report and
its image references in one transaction, and returns only receipt fields on a
matching authorized replay. The development-only J6-30 custom API now adds
`report_submission` owner/payload reservations, `report_upload_attempt` object
intents/leases and `report_notification` work unique per observation/recipient.
Acceptance writes reports, ordered images and pending notifications in one
transaction. Failed/expired attempts retain object intent for reconciliation.
See [current behavior and limits](development/custom-reports.md); production
routing, retention and scheduled cleanup remain open.

The diagram does not define all nullability, lengths, deletion rules, timestamp timezone semantics, or indexes. Proposed constraints are foreign-key integrity, controlled pillar/status values, valid spatial geometries, and spatial indexes for viewport queries. Record the final constraints in migrations and shared contracts.

S3 introduces requirements not fully modeled in S1: duplicate-safe submission identity, durable notification delivery, history/safety content, and report exports. S4 additionally requests report follow-ups and multiple/custom recipients. Do not imply that the nine-table diagram already supports these. D-03, D-05, and D-07 track the needed schema decisions; no additional entity is approved by this document alone.

## Implemented GIS schema (November 1, 2026)

D-12 is resolved by project-owner instruction in favor of flexibility. Drizzle
migration `0001_public-gis-layers` creates only `gis_layer` and `gis_feature`.
Unlike S1’s illustrative integer IDs, stable text primary keys support explicit
seed identifiers and future dataset identifiers without depending on insertion order.

`gis_layer` has `layer_id`, `name`, `description`, `layer_type`, nullable `pillar`,
`is_public` (default false), `source`, and `is_demo` (default false). A non-null
pillar must be Human, Social, Environmental, or Economic; production assignments
remain D-05. `is_demo` is a guard flag only: synthetic demo data was removed on
December 3, 2026, migration `0005_remove-demo-gis` deletes any flagged rows, every
importer writes false, and the API never serves a flagged layer.

`gis_feature` has `feature_id`, required `layer_id` FK (no cascading deletion),
required `geometry(Geometry,4326)`, and required JSON object `properties` (default
`{}`). Geometry must be valid and nonempty. A GiST index covers geometry and a
B-tree index covers the layer FK. Feature types and JSON attributes are flexible;
production ingestion must define and validate dataset-specific properties under
D-05. Trail attributes such as `surface_type` live in properties rather than
trail-specific columns. This does not implement trail safety.

See the [handoff](../backend/GIS-HANDOFF.md) for fixture IDs, geometry types,
extent, and the exact public contract. Reports and private recipient information
must never be imported as public GIS features.

The [November 4 source-map import](../data/cascade-springs/README.md) uses these
existing tables without migration: two public layers with nullable pillars, and
nine features retaining source names, inert `description_html`, `source_url`,
`source_style_url`, and `isDemo: false` properties. Stable source IDs are derived
from the original placemark name/type. No surface/difficulty/boundary attributes
are inferred.

## Future full trail-network attributes

The [November 11 supplied-source foundation](../data/cascade-springs-gis/README.md)
preserves the incoming shapefile, map PDF, terrain and signal image without
changing the database or public catalog. Its [ingestion contract](../data/cascade-springs-gis/INGESTION.md)
defines the next import's UUID-based segment identity, allowlisted raw properties,
normalized fields with units, publication flags and per-value derivation evidence.
PR 2 now implements runtime validation/type extensions and atomic trail replacement;
see [the supplied-trail integration](../data/cascade-springs-gis/TRAILS.md). Source
UUID identity, allowlisted raw properties, `average_width_in`, `roughness`,
geodesic `length_m` and derivation evidence stay in existing JSON properties.
Unassigned source segments omit `trail_id`; named families use an explicit map.
No new physical tables, inferred pillars, or empty placeholder layers are added.

The [trail-network contract](design/trail-network.md#storage-and-exchange) defines
shared typed properties for named route segments, difficulty, color, landmarks,
preserve/protective boundaries, water, natural areas, roads and buildings. These fit the
existing generic geometry/JSON tables without migration. Supplied trails, PDF context, two-source terrain and approximate signal observations are integrated; see the implementation contracts below.
The planning catalog does not publish empty layers or create inferred geometry.

The later owner-authorized [approximate trail sections](../data/cascade-springs/README.md#approximate-trail-sections)
use existing JSON properties and LineStrings without a migration. Named sections
share `trail_id` where appropriate; unique section IDs replace the combined source
route ID during re-import. `name_assignment`, `name_source`, `source_feature_id`,
`source_name`, and inclusive source vertex ranges record derivation and uncertainty.
Unassigned connections keep the generic source-property contract without a guessed
trail identity. Original source artifacts and point IDs remain unchanged.

## Supplied PDF map properties (PR 3)

The [PDF extraction contract](../data/cascade-springs-gis/PDF-MAP.md) uses existing
JSON/geometry columns. Logical `building` supports Polygon/MultiPolygon, and
`road` additionally supports polygon footprints; no physical table or migration
is required. PDF-derived features retain source hash, content group, source
path references or symbol anchor/bbox, and positional limitations.
`landmark_kind: source_annotation` distinguishes unmatched My Maps information.
The matched Waterfall stores its original My Maps feature intact in inert
`source_annotations`. Explicit per-kind collections replace six owned layers
atomically under the same lock as supplied trails. Null pillars and unchanged
segment difficulty remain intentional.

## Terrain source properties (PR 4)

Two `terrain` catalog layers use existing generic GIS tables. Each owns Polygon
features with `feature_kind: elevation_band` or `hillshade`. The former records
20 ftUS lower/upper display bounds; the latter is a versioned bundled-image
footprint, not a property boundary. Source/dataset hashes, dataset version,
vertical reference and horizontal-registration assumptions remain separate from
trail source attributes. No trail geometry or `ELEV_GAIN` values are changed and
no ascent is inferred. Pillars stay null. The
[terrain contract](../data/cascade-springs-gis/TERRAIN.md) documents source identities,
clipping, nodata, source selection and transactional replacement of both options.

## Approximate cell-signal recovery (PR 5)

`cascade-cell-signal` uses existing generic GIS tables with `layerType: cell_signal`,
nullable pillar and 677 Point features of kind `signal_observation`. The
[signal contract](../data/cascade-springs-gis/signal-contract.json) fixes five
transcribed legend classes, source hash/version, class counts and allowed fields.
Properties retain source half-pixel coordinates and positioning uncertainty; IDs
encode the extraction version and source pixel, independently of fitted map position.
No exact reading, measurement unit, carrier, device or survey date is inferred.
See [registration/extraction evidence](../data/cascade-springs-gis/SIGNAL.md).


## Installed My Reports storage

The existing nullable `observation.account_id` reserves future account linkage;
no schema migration or account DTO is needed for guest history. Owner reads match
`observation_id` and `guest_secret_digest`, with no account authorization fallback.
Photo positions map to existing private `observation_image` references and email
states come from `report_notification`. The device stores an encrypted receipt
index plus submitted metadata, scoped to its exact API URL and submission ID.
Ownership secrets remain separate in SecureStore. See [My Reports](development/my-reports.md).
