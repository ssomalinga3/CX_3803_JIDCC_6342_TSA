# User flows and acceptance

## Emergency help — December 15 first-release scope

Open Emergency from the tab bar (or Layers/report-detail shortcut) → Hub →
Call 911 → Confirm → Cancel or explicit Continue to phone → truthful handoff/
unavailable feedback. No call or location request occurs on entry; permission
denial never blocks calling. Exact location → Use my location explicitly asks
for foreground permission, displays only a valid fix younger than 30 seconds
with reported accuracy/time, and hides it on expiry/blur/background. Back to Map
retains GIS selection and report drafts. No emergency backend alert is sent.
Use only mocked or simulator-blocked phone handoff in testing; never call 911.
Broader contact/access-point and sharing scope remains deferred in the
[contract and verification plan](../development/emergency.md).

## 3D terrain and trails (J6-54)

GIS Layers → **Map appearance → Map view → 3D terrain** replaces Map in place with the existing
USGS ground model, covered public trails and optional foreground location.
Pan, zoom, rotate/tilt/recenter/follow; dragging stops follow. Location controls
retain permission denial, Settings recovery, off/stale behavior; a fix outside
terrain coverage cannot recenter the bounded model. Switching modes alone never
requests GPS. **2D map** restores its camera, basemap and overlay choices.
Blur/background releases WebView and its rendering worker; return recreates its
last camera. Default 2D startup does not evaluate the large 3D asset modules. Saved trails
and bundled assets support offline restart after a successful GIS load; the
session starts in 2D. Missing/unsupported/render failure has return/retry within 15 seconds.
See [acceptance and native evidence](../development/terrain-3d.md).

These flows follow the [existing Figma prototype](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=0-1), supplemented by S3 stories and S4 scenarios. Use the [UI specification's direct frame links](ui-spec.md#screens-and-interactions) for screen structure and the [Jira backlog](https://gatech-team-f1s41wh9.atlassian.net/jira/software/projects/J6/boards/2/backlog) for implementation tracking. They describe expected behavior, not completed functionality.

S8 confirms that all capture/submission flows below support guests without account creation or sign-in. Custom-recipient reports are private from park administrators, including their photos, metadata, and recipient lists.

The December 7 recipient dropdown lets the reporter choose **DPR**, **CSNC**, or
**Other** before review. Each organization sends only to its listed address;
Other requires an explicitly entered email. Changing the selection must remove
the previous organization's address. Verify both presets, switching to Other,
invalid/empty custom email feedback, exact recipient review, and restoration/
retry without adding the unselected organization or a fallback recipient.

The [November 18 backend slice](../development/custom-reports.md) verifies custom
submission, explicit missing-GPS reasons, accepted replay, owner conflicts and
upload/outbox failures. The [mobile form](../development/mobile-reporting.md) now
implements capture/review and session retries, with iOS 26.3 evidence. Durable
offline restart/retry remains separate; API tests do not establish device paths.

| Flow | Steps and observable outcome | Exceptions / decisions |
| --- | --- | --- |
| Navigate a trail | Open app → shared map with trails/boundaries → permit location → see moving blue dot → pan/zoom/recenter. Trail boundaries remain clear with other layers enabled; off-trail indication follows the agreed tolerance. | Denied permission preserves map browsing. Missing GPS and missing network have distinct feedback. Tolerance remains open. S3 stories 1, 3. |
| Explore sustainability | Open Choose GIS Layers → read descriptions/badges → independently toggle rows → Done → return to map → select a feature. Trails stay above other layers. | Use Figma scenario 2 layout; reconcile Jira's drawer wording and the Cultural badge in D-08/D-05. Full catalog/performance threshold remain open. J6-19–J6-21. |
| Submit a field report | Report tab → choose issue/destination → Add Details with photos, optional commentary, and consented GPS/time → Submit Report → Sending → Sent or Failed. | Follow Figma scenario 3's route-first order; D-08 records S3's camera-first discrepancy. Preserve details for retry. Server acceptance does not mean an email was delivered. |
| Report offline | Capture report → submit while offline → see pending state → close/reopen app → report and photos remain → reconnect → automatic upload → see accepted state. | Interrupted/replayed uploads produce one observation and preserve delivery mode/recipients. Guest sync requires no sign-in. A local draft is never labeled sent. S3 story 9; S8. |
| Route to self/team | Custom Destination → Geotagged Report Details → Recipient Emails → Review & Send → Sent or Recipient/Send Failure. Allow one or more removable addresses and show who will receive the report. | Guests supported. Send only to listed addresses; park administrators cannot view the report. Failure retains the private draft for correction, never park fallback. D-03 covers schema/delivery mechanics. |
| Review personal reports | Open own-report list → select a report → see saved status and any supported follow-ups. | Use installation-scoped receipts and per-report ownership secrets; cross-device recovery and follow-up storage remain open. A null user ID or report ID does not authorize access. Do not promise a messaging thread absent a design. |
| Learn site history | Enable history layer → select landmark → read text/images → return to map. Proximity may offer a small prompt without preventing manual selection. | Location and content must match. Proximity behavior is open; AR is stretch and is not required for normal historical content. S3 story 8; S4 scenario 4. |
| Manage a report | Authorized staff opens park-routed report table/map → filters by pillar/category/status/date → inspects report → updates permitted status/routing or exports selected records. | Custom-recipient reports are excluded from all staff views, direct access, media, exports, and mutations, even for administrators. Remaining Worker permissions, status transitions, and export format require decisions. S3 story 7; S8. |
| Access safety information | Emergency Hub → Exact Location or Confirm Location Share → review location/recipients → Confirm & share → shared/failure state. Calling follows Confirm 911 Call → Phone Handoff. | Follow Figma scenario 7. Calling, sharing, and reports are separate; no data is sent before confirmation. Reference content works offline; show location-unavailable fallback. The live emergency-report frame remains stretch. |

For release verification, exercise the normal and exception paths on iOS, then the supported Android targets. Cover permissions, poor/no connectivity, app restart with queued photos, duplicate retries, restricted records/media, and overlapping map layers. Use approved client GIS/content fixtures and simulated GPS positions; validate geographic alignment during field testing. The exact device matrix and numeric tolerances are D-05/D-10 decisions.

### Collapsible map panel acceptance (J6-73)

1. Open Map with location off or denied. Drag the panel header down to reveal
   more map, then up to its original opening height. Confirm a further upward
   drag or fling stays at that height. Use the Expand and Collapse buttons and
   accessibility actions to reach the same two positions.
2. Pan/zoom the map, choose layers/basemap and repeat the panel gestures. Camera,
   mounted renderer, selections and GIS requests must remain unchanged by the
   panel. Repeat while following fresh GPS; no new permission/watch or camera
   command should be caused by the panel itself.
3. Scroll the Map details content and the horizontal trail legend. Neither gesture
   should move the panel or pan the map. Access retry, settings and layer actions
   after expanding. Open reporting from the Report tab. Hidden collapsed controls
   must not receive touches or screen-reader focus. Map controls/attribution remain usable.
4. Interrupt a drag, background/resume, revisit Map, change text size and enable
   Reduce Motion. Check predictable settling, retained session state, scrollable
   content and non-gesture accessibility actions. Repeat in 3D without restarting
   its WebView because of panel movement. Check iOS 26 and Android.

### Field overlay key acceptance

1. In Choose GIS Layers → More layers, enable canopy change, Atlanta streams,
   and Utoy Creek water-quality stations. Find each key by its layer heading
   in Map details. Use the key to identify a polygon, line, and marker, then
   tap each feature to read its source record.
2. Enable the flood, wetland, and soil layers. Check distinct flood and stream
   styles and verify that shared wetland symbols and the soil palette point to
   feature details. Increase system text size and scroll to the last key.
3. Turn off layers and confirm their geometry and keys disappear together.
   Switch to 3D to see the terrain and trail key, then return to 2D to restore
   the enabled overlays and their keys. Repeat with saved GIS after an API
   outage and use Retry layers when the API is available.

### Public feature detail acceptance (J6-20)

1. With public GIS loaded and location off or denied, tap a landmark, trail and
   boundary. Confirm details match the selected snapshot record; no new location
   prompt or network request should occur. Overlaps prefer points, then lines,
   then polygons. Tapping basemap content or the device position alone does not
   open a public feature record.
2. Check source descriptions containing HTML/images: show readable inert text,
   without fetching images, executing markup or activating URLs. Missing names
   and descriptions have fallbacks; unavailable domain attributes are omitted.
3. Close with Done, iOS dismissal, accessibility escape or the Android system
   back action as applicable. Confirm browsing and an enabled GPS session remain
   available without selecting a new camera target. On Android, the entire Done
   hit area must sit below the status bar/display cutout, including after safe-area
   inset changes (J6-70).
4. Open another feature; confirm content is replaced. Leave Map or replace/fail
   the GIS snapshot; confirm obsolete details disappear and do not reopen on
   return. Repeat with large text and assistive technology on supported devices.

5. For a landmark with a bundled story (Springhouse, Boilerhouse and Greenhouse
   Ruins, Cascade Falls, Frog Pond / Spring, Battle of Utoy Creek), turn off
   networking and tap it.
   The story text, photos, captions and credits appear without a network
   request, and the source attributes remain under Map details. No page opens
   until a link is tapped. Read more is the last item and opens the original
   Conservancy page when online. On the Battle of Utoy Creek sheet, scroll to
   Map details and read the full positioning caveat. Points without a story
   keep the plain sheet.

6. With the battlefield layer available, open the Battle of Utoy Creek story and
   tap **View battlefield**. Confirm the sheet closes, the 2D map frames both
   historical boundaries and location stays off. Disable the layer in **Choose
   GIS Layers → More layers** and confirm the camera stays put. With an older saved snapshot
   that lacks the layer, the original maps still appear in the story.

7. Reopen the map with networking off and a snapshot saved before
   [landmark curation](../../data/cascade-springs-gis/PDF-MAP.md#public-landmark-selection).
   The nine retired pins have no markers or detail sheets. Trailhead and all
   five story pins remain available if present in the saved snapshot.

Implementation evidence and explicit device/design limits are recorded in
[feature details](../development/feature-details.md) and
[point-of-interest stories](../development/poi-stories.md). Proximity prompts
remain separate from public feature details.

### Compact picker acceptance (J6-81)

1. Start with Visitor on a normal text-size phone and the full public catalog.
   Open **Choose GIS Layers**. Confirm the current Base map and map view are at
   the top, Presets is next, and Layers shows its selected count and common
   switches. Open
   **More layers** and check that optional switches, descriptions, source
   credits and any supplied badges are reachable. Open a source link, then
   return to the picker and confirm the disclosure and selections remain.
2. Toggle a common or optional layer. Check the section count and customized
   preset summary, close with Done or native Back and reopen. Confirm the
   changed switch and browsing camera are retained without a GIS request or
   location prompt. The More layers disclosure starts collapsed on reopening.
3. Expand Base map under **Map appearance** and Elevation source under
   **Layers**. Select an option in each and verify its list stays open. Collapse it and confirm the
   current value is visible. Switch to 3D and verify Base map stays usable while
   the 2D layer, preset and elevation controls are disabled. Return to 2D and
   confirm those choices are restored.
4. Exercise first-load loading and failure, then Retry. With a validated cached
   catalog and the GIS API unreachable, reopen, toggle cached layers and retry
   after reconnecting. Compare before and after screenshots with the same
   catalog, preset, phone width and text setting. Repeat at larger text and
   check wrapping and hit targets. With VoiceOver and TalkBack, check switch
   values, checked radio options and disclosure states.

### Public layer selection acceptance (J6-19)

1. Tap the stacked-layers button beside the header in 2D or 3D with location off
   or denied. It is the sole Map entry point and stays available during GIS
   loading or failure. At narrow widths and larger text sizes, the title and
   subtitle wrap, Layers stays on the top edge of the row, and the compass and
   off-trail warning clear the header. Show current
   public catalog names, type descriptions, independent native switches and
   supported pillar badges only when metadata supplies them. Do not infer pillar
   assignments or fetch features again just to open the screen.
2. Toggle one or several rows or choose a preset: changes apply immediately.
   Done closes the chooser; there is no separate Map back button. System/swipe
   back also retains changes. Reopen to see the current choices. Pan/zoom must
   survive changes without an automatic refit.
3. Hidden features disappear from rendering, hit-testing, counts and the trail
   key. Re-enable repeatedly without duplicate geometry or legend entries.
   With everything off, show the all-hidden explanation and retain basemap,
   zoom, return-to-preserve and independent location controls.
4. Keep trails above ground/context/analytical overlays, with place markers and labels above routes. The device position is unaffected by
   public layer switches. The existing location lifecycle still pauses GPS while
   Map is blurred and resumes an enabled session without an automatic prompt.
5. Without a catalog, keep Done enabled to return to Map; distinguish loading,
   unconfigured and failed reads, with Retry for a failed read. Preserve applied
   choices across catalog replacement and in-session retry. New catalog entries
   follow the selected preset; unknown content starts hidden.
   Choices reset on a full application restart; durable offline GIS is separate.

See [layer selection evidence](../development/layer-selection.md) for automated
checks, iOS smoke results and remaining design/device verification.

The current map GPS slice uses one **Follow my location** icon button. From location
off, tapping requests native foreground permission and follows the first fresh fix
without a second tap. Acquisition shows a spinner and temporarily disables repeat
taps. Denial preserves browsing and allows a deliberate retry; blocked permission
offers Settings from the icon and an explicit recovery action in the status area.
Recenter uses the latest fix, zooms in to at least 15.5 while preserving
a closer zoom, and follows fresh fixes at the chosen scale. Dragging or pinching
the viewport ends following; another recenter tap resumes it. Zoom buttons keep
following and preserve the GPS anchor immediately, even without a new fix.
Return to preserve, loss of a fresh fix, map failure, blur/background,
or disabling location also ends following. Recovery does not resume it automatically.
Denial does not block the map. On blur/background or
explicit disable, subscriptions and the displayed fix are cleared. On return,
permission is checked again without a new automatic prompt. A 30-second display
freshness default removes expired dots/recentering until GPS recovers. The local
[simulator walking panel](../development/macos-android.md#walk-with-spoofed-gps)
provides joystick/keyboard movement, speed and custom starting coordinates through
the native iOS/Android GPS feeds for manual checks, separately or together. It
does not bypass app permission or establish the open off-trail tolerance. See the
[mobile GPS acceptance checklist](../../mobile/README.md#acceptance-checks) for
permission, Settings recovery, simulated movement, lifecycle and network cases.

The following approximate-name/color checks are historical. For the current
supplied-trail slice, import the selected sources and verify 36 segments and eight
landmarks, plus the separate approximate boundary when imported. Check the nine
named route families and one unnamed legend entry; source names remain distinct
even where Turkeyfoot and South Utoy share a family. With location off/denied,
open details and verify width in inches, roughness, source segment and supplied
notes without inventing missing difficulty. Hide/show trails and confirm counts,
legend, hit testing and camera remain consistent. See
[verification and screenshots](../../data/cascade-springs-gis/TRAILS.md#verification-and-limits).

For the historical approximate-name slice, opening the map after re-import showed named
sections on the existing partial route and an approximate-name notice. Pan/zoom
reveals labels as room permits; ambiguous connections remain drawn without name
labels. Permission denial preserves both browsing and the notice. Full-network
coverage and field identity checks remain pending; see the
[section mapping](../../data/cascade-springs/README.md#approximate-trail-sections).

For the trail-color slice, verify all seven loaded identities use the
[display palette](trail-network.md#approximate-trail-display-palette), both Gateway
sections stay visible with dark casing, and the two unnamed connections are
dashed gray. Pan/zoom across junctions and light/dark basemap content; labels,
landmarks and the approximation notice must remain readable. The scrollable
legend must match the strokes, deduplicate Gateway and omit Bigleaf Magnolia and
Spur Trails while their geometry is missing. Unknown or malformed trail IDs must
render safely as solid gray. Check legend scrolling, text scaling and browsing
with location denied on iOS and supported Android targets. Retry after a failed
GIS read must repopulate the legend from the recovered data; this change adds no
durable offline restart/retry behavior.

For PR 3, import the selected source collection and verify seven layers/69
features. With location off/denied, browse context and open details. Confirm
blue water/green natural areas/gray roads/brown buildings and a single purple
boundary; trails remain legible. At detail zoom, named POIs and source annotations
are readable. Waterfall must have one marker retaining its My Maps note; Spring
remains explicitly unmatched. Hide/show each context layer immediately: its features,
hits and key entries change without refitting the map or adding trail-key entries.
Difficulty stays unchanged. See [PR 3 evidence](../../data/cascade-springs-gis/PDF-MAP.md#verification-and-limits).

For PR 4, verify the API catalog contains nine layers/131 features. The default
map shows eight layers/102 features with USGS terrain. The chooser has eight
switches, including one Elevation switch and a source dropdown. Expand it to
read the similarity note and both sources' concise limitations; detailed source
caveats remain in Disclaimers. Choosing a source updates its radio selection
and leaves both descriptions and the similarity note open. Tap the source button
to collapse it. Choose Supplied DTM and Done: the map changes to
eight layers/98 features with only that source's bands/relief. Back cancels drafts.
At detail zoom, select elevation bands and confirm a 20 ftUS range, NAVD88
reference and correct source. Trails/POIs take priority where hits overlap.
Switch sources and hide/show Elevation repeatedly: its bands/labels and relief change
together, without duplicate images, altered trail key, GPS changes or camera
refitting. An off switch remembers the source, refresh retains choices and an
unavailable selected source falls back to the remaining public option. Trails stay
above relief. Hide all layers and retain basemap/location controls. Retry after an API
failure; an asset/version mismatch must be unavailable, not successful empty
terrain. Nodata/outside-preserve pixels are transparent. Bundle checks and existing
iOS execution are separate from Android/native-build/field-accuracy evidence;
see [PR 4 verification](../../data/cascade-springs-gis/TERRAIN.md#verification-and-handoff).

The PR 4 instructions above record its original default/draft behavior. With the
later presets, start in Visitor and choose Staff to enable elevation; source
changes apply immediately and leaving the chooser retains them.

## Approximate signal layer acceptance (PR 5)

Use an iOS 26 simulator as the primary native target. Load all selected sources:
ten layers / 808 features, including 677 recovered signal samples. Compare
close-zoom class dots with landmarks, trails and both terrain sources. The five
legend labels must remain categorical, without inferred units. Tap a sample for
its class/source pixel/positioning; crowded landmarks retain hit priority.

With all ten layers enabled, switch signal off in Choose GIS Layers: samples
and their key disappear immediately, leaving nine layers / 131 features without
moving the zoomed camera. Done or system/swipe back retains that change. Restore
repeatedly: exactly 808 features
return, without duplicates or location requests. Exercise all-hidden, location
denial, API failure/retry and catalog replacement using the existing flows. A
missing, reclassified or incompatible signal snapshot must fail visibly. Choice
persistence across a process restart is not implemented. Check the dedicated
Disclaimers entry; no wording should promise service. Record device and automated
evidence separately in the [signal handoff](../../data/cascade-springs-gis/SIGNAL.md).

## Map order acceptance

On iOS 26, review all ten source layers together at overview and close zoom.
Relief/area fills must stay below physical context, observations and routes;
landmark markers must remain intact above route casing. Labels remain readable
and device position stays above GIS. Hide both terrain sources, restore them
in either order, hide all GIS, then restore: relative order and the zoomed camera
must remain stable. Repeat after GIS retry and map-style retry. Feature selection
prefers a landmark over a coincident trail/sample and a trail over a sample;
device position never becomes a public detail sheet. Record native, automated
and unverified paths separately in the [ordering record](../development/map-layer-order.md).

## Layer preset acceptance

Use the iOS 26 [preset acceptance checklist](../development/layer-presets.md).
Verify a fresh Visitor view and switch to Staff and Researcher. With the
soil layer in the catalog, check that Researcher enables its geometry and
key, and that Visitor and Staff leave it off by default. Turn the soil
layer off in Researcher and reselect the preset to restore it.
Check immediate updates, Done and gesture exit, customization, stable
camera, unchanged location and GIS requests, API retry, catalog replacement,
and fresh-session reset.
Unknown content remains manually selectable but starts hidden. One terrain source
is selected by advanced presets, with a supplied fallback if USGS is unavailable.
Data access and private-report exclusions remain server-enforced in every preset.

## Multiple basemap acceptance (J6-68)

1. Open Choose GIS Layers with GIS ready, loading, empty, failed or unconfigured.
   Expand Base map, read the provider overviews and individual style descriptions,
   select a style and confirm the menu stays open with the selected radio checked.
   Choose another style without reopening, then tap the source button to collapse
   and reopen it; the selection remains checked. Elevation follows the same
   stay-open behavior. Return with Done or native Back. The choice applies
   immediately and is retained when reopening;
   a fresh session resets to Standard. No provider thumbnails/previews load.
2. Exercise all nine keyless styles at overview and close zoom. Check preserve
   trails/landmarks, label contrast, legal credits and 44-point source rows. Pan,
   zoom and switch repeatedly without camera refits, duplicate sources, extra GIS
   loads or GPS prompts. Staff / Researcher and both elevation sources retain
   their choices; all GIS can be hidden independently.
3. Exercise native load failure and mocked HTTP 401/403/429, glyph and tile
   failures. The 20-second timeout stops loading; failed-provider sources are
   removed. Retry makes one deliberate attempt, and Use Standard map explicitly
   selects Liberty. No automatic provider loop occurs. Camera/GPS state survives.
4. Verify feature taps and location denial/recenter/blur behavior on iOS first,
   then Android. Cached GIS remains independent of online provider availability;
   this feature adds no offline pack or durable basemap choice. Record device,
   compilation, JavaScript exports and automated evidence separately in the
   [implementation record](../development/basemap-options.md).


## My Reports acceptance path

1. Submit a report to a dummy recipient in local development with sending disabled.
2. Leave acceptance through Back to Map. Open Submitted reports → saved card.
   Confirm capture/acceptance times, content, recipients and authorized photo.
3. Force quit/reopen; the encrypted history survives clearing the active draft.
4. With the API unavailable, retain the list/submitted metadata and show a refresh
   error; do not claim live delivery state or show a persisted photo URL.
5. Reject malformed tokens before storage; another guest, unknown ID and claimed
   administrator receive no report/photo data. Optional account fields grant no
   guest access.
6. Expire a photo grant, then explicitly reload for fresh authorization. Leaving
   the detail screen/backgrounding clears temporary grants.
7. Fail a local history save after server acceptance: retain the receipt, retry
   saving and never create a second report. Empty history offers Create a report.

See [evidence and remaining checks](../development/my-reports.md).
