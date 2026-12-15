# UI specification

UI baseline: the existing Figma prototype (S6), supported by S1–S4 and the Jira implementation backlog (S7). See the [source index](../README.md#sources).

## Design direction and references

On December 7, 2026, the owner approved a dropdown on the Recipients step with
**DPR — Department of Parks and Recreation**, **CSNC — Cascade Springs Nature
Conservancy**, and **Other**. Each organization selects only its client-provided
email; Other shows the existing removable custom email entries. The form starts
with Other and no recipients. Changing organizations replaces the prior list;
switching to Other clears the organization address. Show the exact effective
email addresses before submission. Restoring a saved draft derives the dropdown
selection from its saved recipients rather than assigning a new default.
See [confirmed destinations and privacy](../decisions.md#december-7-2026--client-provided-park-report-destinations).

Prioritize a smooth iOS experience using React Native/Expo and familiar native components; Android is secondary. The shared interactive map is the main screen. Keep visitor reporting brief and automatic metadata capture in the background after permission is granted.

S8 confirms guest reporting: capture, submission, and offline sync must work without registration or sign-in, including self/organization recording. In custom-recipient review, clearly state that the report goes only to the listed recipients and is not visible to park administrators. Keep this mode private if delivery fails; offer correction/retry without switching to park routing. The My Reports ownership/recovery mechanism for guests remains an implementation detail, not a reason to require an account for reporting.

Use the team's existing [mid-fidelity Figma prototype](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=0-1&p=f&t=6Aj9ZpRWAzGsIdCs-0) as the source for screen structure, controls, visual hierarchy, and interaction states. Implement the linked frames below rather than designing replacement screens from this prose. Page/frame metadata and six representative screen renders were reviewed on October 11, 2026; every prototype connection has not been interaction-tested.

The reviewed screens use 390 × 844 iPhone frames, iOS-style back navigation and toggles, light gray backgrounds, white rounded cards, blue primary actions, and orange pending/warning messages. Preserve this direction and use the live Figma components for measurements and styling; the reference size is not a fixed device constraint. Example photos, addresses, coordinates, timestamps, and destination names are prototype content, not production records. Controls labeled “Preview Failure State,” “Test invalid email,” or similar demonstrate states and are not production actions.

The app always uses this light appearance, even when the device is set to dark mode (owner decision, November 19, 2026). `userInterfaceStyle: "light"` in `mobile/app.json` pins native system UI, and `useColorScheme()` in `mobile/src/hooks/use-color-scheme.ts` always returns `light` so JavaScript-styled screens match. Do not add device-following dark styles unless that decision changes.

Use the [J6 Jira backlog](https://gatech-team-f1s41wh9.atlassian.net/jira/software/projects/J6/boards/2/backlog) for implementation tasks, ownership, sprint placement, and current status. Map UI work is tracked in [J6-14](https://gatech-team-f1s41wh9.atlassian.net/browse/J6-14), layers in [J6-19](https://gatech-team-f1s41wh9.atlassian.net/browse/J6-19), feature details in [J6-20](https://gatech-team-f1s41wh9.atlassian.net/browse/J6-20), and trail styling/indication in [J6-23](https://gatech-team-f1s41wh9.atlassian.net/browse/J6-23) and [J6-25](https://gatech-team-f1s41wh9.atlassian.net/browse/J6-25).

S2 examined Trailforks, ArcGIS Field Maps/Survey123, Avenza Maps, and SeeClickFix. Their status colors, automatic metadata, offline downloads, and short reporting flows are inspiration, not independently approved product requirements.

## Screens and interactions

The December 15 emergency slice adds an **Emergency** tab and shortcuts in Layers
and submitted-report detail. It follows the Figma Hub, Exact Location,
Unavailable, Confirm 911 Call and Phone Handoff surfaces with real permission
states. Opening the Hub is inert; location is an explicit action and calling
requires confirmation independently of GPS. See the [confirmed first-release
scope and prototype-content exclusions](../development/emergency.md).

The [J6-31 mobile form](../development/mobile-reporting.md) implements the
route-first reporting frames for the approved custom-only development scope.

J6-72 exposes this same form through the Report bottom tab on Android and iOS.
The updated December 7 navigation has **Map**, **Report** and **Submitted reports**;
Explore and Disclaimers are removed from native and web tab controls. Their
source screens remain for development. Open the form from the Report tab. Tab changes keep
entered content and submission state, and permission prompts remain action-based.
Recipients are explicit/removable; denial preserves details, review precedes
submission, and accepted storage is distinguished from email delivery. The owner
selected measured taps instead of claiming the older three-tap target. See the
[reporting verification](../development/mobile-reporting.md) for iOS and Android.

The two-tab bar was visually verified on the iPhone 16e / iOS 26.3 simulator
using the existing development client and local Metro
([demo navigation](../images/demo-navigation/ios-26-map-report-tabs.png)).
Mobile lint, type checks and the report/disclaimer suites (19 tests) passed.
The iOS and Android JavaScript bundle exports also passed.
Android native interaction and web browser interaction were not rerun for this
navigation-only change; no native dependencies or configuration were changed.

| Surface / Figma frame | Implementation behavior |
| --- | --- |
| [Location permission](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=17-4), [active navigation](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=17-26), [trail safety](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=17-61) | Native permission request; map/trails, position, pan/zoom/recenter, and trail-boundary warning. Denial preserves map browsing. |
| [Choose GIS Layers](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=32-40), [layers applied](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=32-116) | Dedicated selection screen with descriptive rows, pillar badges, individual toggles, and Done. The owner’s immediate-filter clarification removes Map back; Done only closes. Follow Figma's screen layout; Jira's “drawer” terminology needs reconciliation in D-08. J6-19 requires trails above other layers. |
| [Route the Report](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=51-91), [Add Details](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=51-93) | Choose issue/destination first, then photos, commentary, automatic GPS/time, and Submit Report. Show the destination. Preserve [sending](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=51-95), [sent](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=51-97), and [failed](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=51-99) states. |
| [My Reports](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=51-101) | Use the existing personal-report surface; use installation-scoped bearer ownership for read-only details/photos; cross-device recovery and follow-up storage remain open. |
| [Recipient Emails](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-260), [Review & Send](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-262) | Custom flow allows one or more removable email recipients and review before sending, only to listed addresses. [Recipient/send failure](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-266) retains the draft. D-03 covers backend enforcement and schema. |
| [Nearby History Prompt](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=52-186), [History Detail](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=52-188) | Preserve prompt and manual marker/detail entry. [AR Reconstruction](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=52-190) remains stretch. |
| [Offline GIS Availability](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-245), [Report Queued](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-249), [Connection Restored](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-251) | Show offline availability, locally retained photos/location/text, waiting-to-send status, automatic sending, Check connection, and Edit draft. Pending is distinct from sent. |
| [Emergency Hub](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-271), [Confirm Location Share](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-277) | Keep emergency entry reachable; show location/recipient preview and confirm before sharing. Include [location unavailable](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-281), [call confirmation](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-275), and [phone handoff](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-285). Calling, sharing, and reporting are separate actions. |

Staff administration, 3D terrain, and a temperature timeline still have requirements in S1/S3, but no dedicated screen for them was identified in the reviewed page inventory. Do not invent a completed design or remove the feature on that basis.

S3 specifies camera-first reporting and a three-tap target; Figma explicitly shows route-first reporting followed by details. This specification follows the existing Figma screens for UI implementation and records the discrepancy in D-08. Do not claim the multi-screen prototype meets the tap target without measuring the agreed path.

The layer screen labels Historical elements as “Cultural,” while S1/S2 specify Human, Social, Environmental, and Economic. Record the label-to-domain resolution in D-05 before coding the category contract; do not silently introduce a fifth persisted pillar. Prototype layer examples do not establish that each dataset is available.

## Public GIS feature details (J6-20 draft)

PR 2's [supplied trails](../../data/cascade-springs-gis/TRAILS.md) use this existing
detail sheet. Its allowlist now includes source roughness, segment ID and mean
tread width with an explicit `in` unit; unknown/zero width remains omitted.
Source notes remain inert text. The trail key includes Bigleaf Magnolia and Spur
when supplied, and one unassigned segment remains dashed gray. Existing palette,
Gateway casing, chooser interactions and camera behavior remain in place. The
Disclaimers tab now describes supplied data and missing attributes instead of
claiming all trail names are approximate. The boundary disclaimer stays separate.

Tapping a loaded landmark, trail or polygon opens a scrollable native detail
sheet with a Done action; closing returns to the existing map. Where a hit
contains overlapping features, point features take priority over lines, then
polygons, with stable feature-ID ordering for equal geometry priority. Only
public GIS snapshot IDs can open details; the device-position dot and basemap
features are not detail records. Missing descriptions show a plain fallback;
absent pillar/difficulty/surface/length values are omitted, not inferred.

The sheet presents name, readable description, type, layer, available supported
attributes and source attribution. Source HTML is converted to bounded native
text; embedded images, links and scripts are not loaded or activated. Source
URLs are inert text.

Selected landmarks also carry a bundled visitor story (December 3, 2026). It
replaces the plain description with a lead, photo and optional sections, keeps
the source fields under **Map details**, labels the map marker with the story
title, and ends with a tappable **Read more on
the Cascade Springs Nature Conservancy website** link. Story images are local
assets with alt text, caption and credit. External pages open only on tap. See
[point-of-interest stories](../development/poi-stories.md). Standing caveats remain in Disclaimers. No additional API
request or location permission is needed to open details. Selection is discarded
when Map loses focus or the public snapshot changes/becomes unavailable.

The Battle of Utoy Creek story shows **View battlefield** when the public overlay
is available. It enables the layer and frames the core and study areas in 2D.
The layer is off by default and has an independent switch in **Choose GIS Layers**.
See the [battlefield overlay](../development/field-gis/utoy-battlefield.md).

The draft uses the app's existing theme, rounded cards and native modal styling.
Figma could not be fetched in this session and browser/Chrome access was
unavailable or denied; exact alignment with the live design remains for owner
review. This implementation does not claim to reproduce the History Detail
screen or deliver the history/proximity flow. See the
[implementation and acceptance record](../development/feature-details.md).

## Feedback and fallback requirements

Denied location access must leave map browsing usable with a clear notice. Report submission must distinguish success, failed transmission, and offline pending state. Historical content should open from a selected marker; proximity prompts are requested in S4 but the trigger distance and repeated-prompt behavior remain open.

Proposed implementation guidance: use text/icons as well as color for states, label controls for assistive technologies, support readable native text sizes, and keep primary actions reachable without precise map gestures. Show loading/empty/unavailable states instead of a blank screen. Preserve entered report content after a recoverable failure. Specific accessibility and performance acceptance targets must be recorded with the final prototype.

## Disclaimers

The December 7 demo-navigation decision removes Disclaimers from the bottom
tabs. The content and source screen remain for development. The earlier
presentation policy below is retained as historical context and does not require
restoring that tab or adding new visitor-facing caveat controls.

Disclaimers and standing caveats — such as approximate/partial trail names,
"not for navigation," and "location stays on this device" — must not be rendered
inline in feature UI (map dock, panels, reporting screens). Place all disclaimer
copy in the dedicated **Disclaimers** tab so wording stays consistent, reviewable,
and discoverable in one place.

Feature UI may still show transient, state-specific status messages (for example,
loading, permission-denied, offline-pending, or error-and-retry notices) because
those communicate the current state rather than a standing caveat. New disclaimer
copy is added to the shared disclaimers source (`mobile/src/data/disclaimers.ts`)
and surfaced by the Disclaimers tab (`mobile/src/app/(tabs)/disclaimers.tsx`), not by
adding inline text to other screens.

Owner-requested exception for PR 4: the Elevation source dropdown includes a
short explanation of why both sources look similar and concise source limits.
The explanation belongs beside the source choice, not in a new Disclaimers entry.
Existing detailed terrain caveats remain in Disclaimers.

## Implementation progress — November 1, 2026

The mobile Map tab now implements the native online basemap foundation of J6-14:
pan/zoom, return to the initial preserve viewport, floating header, attribution,
and loading/unavailable/retry states. It uses the existing active-navigation frame
for layout while explicitly showing location off and the limits of the preview.
At this initial slice, GPS, approved GIS overlays, layers/report/emergency actions,
and offline coverage were unimplemented; later progress is recorded below. See
[mobile map setup and dependencies](../../mobile/README.md#native-map-preview-j6-14-first-slice).
OpenFreeMap Liberty is used for development only; D-05/D-06 remain open for
production data/provider approval and offline policy.

## API integration progress — November 1, 2026

The combined integration branch connects the existing map layout to the public
GIS catalog and GeoJSON collections. It renders polygon fill/outline, trails
above polygons, and landmark points, fitting the returned extent. The information
panel distinguishes unconfigured/loading/empty/unavailable states and includes
Retry layers plus explicit synthetic-data labeling. At this initial slice,
layer selection, GPS, report, safety, and offline flows remained future work. The
[integration guide](../development/integration-branch.md) records setup,
verification and limitations; this is an online development slice using synthetic
fixtures, not approved navigation or a completed J6-14/J6-19 flow.

## Layer selection progress — November 5, 2026

J6-19 implements the documented Choose GIS Layers screen in a route above the
map tabs with descriptive rows, individual switches and Done. Presets and switches
apply immediately; Done only closes the chooser. No separate Map back button is
shown. Leaving by any route retains applied choices in memory for this app
session. Public layers are independently selectable, including trails; the two
alternative terrain sources share one Elevation switch and source dropdown.
Names come from validated public metadata; short descriptions explain the layer
type. Human, Social, Environmental and Economic
badges appear only when supplied; today's source catalog has no pillar values.
No Cultural mapping or unavailable dataset is invented.

The map filters geometry, selectable details, counts and legend together and
keeps trails above the other GIS overlays. All-off explains the empty overlay
while preserving basemap and device-location controls. This follows the screen
structure already recorded for Figma rather than Jira's older drawer wording;
exact visual alignment remains unverified because the live Figma frame could
not be retrieved for this implementation. See [verification and screenshots](../development/layer-selection.md)
and [acceptance paths](user-flows.md#public-layer-selection-acceptance-j6-19).

### Compact layer picker (J6-81)

**Map appearance** is first, with the current base map provider and style and
the 2D/3D map view choices. **Presets** follows, with the active Visitor, Staff
or Researcher choice or “Customized from …” next to all three options.

**Layers** shows the selected count, followed by trails, the preserve boundary,
landmarks, interpretive points and Elevation. Elevation counts once and has a
single switch with its current source shown below. **More layers** shows the
selection count for additional overlays and opens their independent switches,
descriptions, source credits and supplied pillar badges. HTTPS addresses in
source credits open the browser and retain picker choices.

Base map and Elevation source start collapsed and stay open after a choice.
When 3D is selected, saved 2D layer, preset and elevation controls are
read-only and Base map remains selectable.

Done stays in the safe-area header. Text wraps and rows grow, and preset and
map view options stack when larger text or a narrow viewport needs the space.
Interactive targets are at least 44 × 44 points on iOS and 48 × 48 dp on Android.
Switches expose their on/off value, radio choices expose the checked state, and
disclosures expose their value and expanded or collapsed state. Loading, a
failed fetch with Retry, and cached layers remain usable independently of Base
map. Opening and closing the route retain the browsing camera and do not
request GIS or location. [J6-81](https://gatech-team-f1s41wh9.atlassian.net/browse/J6-81) ·
[Figma picker reference](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=32-40) ·
[Apple layout](https://developer.apple.com/design/human-interface-guidelines/layout) ·
[Apple buttons](https://developer.apple.com/design/human-interface-guidelines/buttons)

The matched comparison used Visitor, OpenFreeMap Standard and 22 layer choices
from 23 GIS records, including Battle of Utoy Creek. Before, both platforms
showed Base map, presets and the first optional layers. Common switches were
further down and Map view came after the full list. After, both show Base map,
the 2D/3D choices, presets, the selected count and all four common switches
before scrolling. A short scroll reaches the end at the collapsed More layers
row, below Elevation source. At larger text, the map view and preset options
stack. Scroll to reach Layers and its wrapping switches.

| Simulator | Default text | Larger text |
| --- | --- | --- |
| iOS 26.3, 402 pt | [Before](../images/j6-81/ios-before.png) · [After](../images/j6-81/ios-after.png) | [Before](../images/j6-81/ios-before-large.png) · [After](../images/j6-81/ios-after-large.png) (Accessibility Medium) |
| Android 16, about 411 dp | [Before](../images/j6-81/android-before.png) · [After](../images/j6-81/android-after.png) | [Before](../images/j6-81/android-before-large.png) · [After](../images/j6-81/android-after-large.png) (1.5× font scale) |

### Map entry point (J6-80)

In both 2D and 3D, the stacked-layers button at the top right beside the compact
map header opens the chooser. Its accessibility label is “Choose GIS layers.”
It remains available while the map or catalog loads and when the bottom map
panel is collapsed. [J6-80](https://gatech-team-f1s41wh9.atlassian.net/browse/J6-80)

The floating row uses 16-point side gutters and an 8-point gap below the top
safe area. The title card and separate 52-point Layers button share a top edge.
The card uses the available width on phones. The title and subtitle wrap and
scale up to twice their default size to preserve room for map controls. The
compass clears the measured header, and the off-trail warning appears below the
row. [Apple layout guidance](https://developer.apple.com/design/human-interface-guidelines/layout)

Verified with local development clients on December 3, 2026. On iOS 26.3, the
header wrapped at the largest Dynamic Type setting and Layers opened from 2D
and 3D. On Android 16 (API 36), Layers opened at default text size and Done
returned to the map. [iOS screenshot](../images/ios-map-header-spacing.png) ·
[Android screenshot](../images/android-map-header-spacing.png).

## Collapsible map panel (J6-73)

The map panel inherits the white surface, 20-point upper corners and 18-point
horizontal padding from the active-navigation Figma frame (17:26). The panel
contains map information and actions. Reporting opens from the Report tab (J6-72).
The November 28 owner request adds an Apple Maps-style vertical interaction;
the owner explicitly excluded a search bar or additional panel content.

Map details opens at 42% of available height, capped at 340 points. Short
content uses its natural height, and the measured header can grow with text
size. Drag the grabber or header down to collapse, or up to reopen at the
opening height. That height is the upper limit for dragging, flinging and
accessibility expansion. Scroll within the panel for more content. The
Expand and Collapse actions and accessibility expand/collapse/escape provide
alternatives to dragging.

Only a single-finger predominantly vertical header drag controls the panel.
Content scrolls vertically and the trail key scrolls horizontally independently.
The installed Gesture Handler/Reanimated modules track the header and animate
the panel/controls on the UI thread, using a translated fixed outer surface.
React receives only settled-state updates, not every drag frame. Small slow
drags return to the nearest stop; bounded velocity projection prevents noisy
releases from jumping unpredictably. An interrupted spring starts its next
gesture from the current displayed position.
Drag cancellation/backgrounding returns to the last settled position; Reduce
Motion disables spring settling, including a preference change during animation.
Collapsed content remains mounted but is excluded from touches and accessibility.

The native map/WebView is not resized or replaced by panel movement. Camera
fitting and location-follow padding reserve the initial details height and do
not change during a drag; explicit recenter and later GPS fixes retain that
padding. Controls and attribution move with the panel, with scrollable controls
when vertical room is limited. Panel state is session-only and shared by the
current 2D/3D map screen; GIS/reporting/permission state is unchanged.

The original three-stop panel passed 305 mobile tests across 41 suites, mobile
lint and types, formatting, and iOS JavaScript export. Tests included native gesture-event
streams, short/long drags, cancellation, content scrolling, resize/text geometry,
live Reduce Motion changes and camera/GPS preservation. Jest uses the installed
Gesture Handler adapter and retains shared-value identity across rerenders,
matching native Reanimated behavior.

The refreshed [EAS simulator client](https://expo.dev/accounts/cx3803jidcc6342tsa/projects/cascade-springs/builds/3e079f0e-8fc4-4059-beb5-e5927c9bd266)
compiled and was installed on iPhone 16e / iOS 26.3; Metro served the final panel
code. This refresh includes the previously merged native modules; the panel adds
no dependencies or native configuration. Compact/expanded rendering and tap
alternatives were observed. The owner manually exercised slow/quick swipes and
confirmed the revised UI-thread version is smoother and accurate. Automation
translated drags into taps even on the pre-existing map, so native swipe evidence
is the owner's manual check. [Compact](../images/j6-73-panel-collapsed-ios26.png)
and [expanded](../images/j6-73-panel-expanded-ios26.png) captures show that
earlier panel with public/demo GIS and location off. The current two-position
panel has a separate [verification record](../development/map-panel-height.md).

### Field overlay keys

Map details groups keys by visible layer in 2D. Each group has a heading,
symbols and text labels that wrap at larger text sizes. The panel uses its
vertical scroll for the field keys. Trail colors and cell-signal classes keep
their existing keys. In 3D, the panel describes USGS elevation and the trails
drawn in the terrain view.

The field keys use the same visible GIS snapshot and style inputs as the
geometry. Saved public GIS provides the same keys offline. Repeated symbols
share a key entry. Tap a feature for its specific source class, soil unit or
station identifier. See the [layer coverage and verification record](../development/field-gis/map-keys.md).

## Foreground GPS progress — November 4, 2026

J6-14 now adds an explicit Follow my location action, foreground permission, a moving
blue dot, reported accuracy, recenter-to-user, and a separate return-to-preserve
control in the existing map layout. The November 16, 2026 owner clarification
changes recenter into an explicit follow action: zoom in to level 15.5 if farther
out, preserve closer zoom, then follow fresh fixes without resetting zoom.
The single location control requests permission on tap when location is off, then
centers and follows its first fresh fix without another tap. Remove the separate
Use my location button. Use `expo-symbols`: iOS `location` / `location.fill` and
Android `near_me`, neutral while browsing and blue when following. The selected
button also has a blue background and accessible selected state. Acquisition shows
a spinner with busy/disabled state; denial retains status text and deliberate retry,
and blocked access opens Settings from the icon or the visible recovery action.
Dragging, returning to preserve, disabling location or leaving the active Map
session while waiting for the first fix cancels pending follow.
Center the visible glyph optically inside the circular control: the asymmetric
iOS outline/filled arrows have individual offsets, while Android centers its
glyph layout inside the symbol box. The spinner and touch target stay centered.
Other map controls also use native symbols: `map` for Return to preserve,
`plus` / `minus` on iOS and `add` / `remove` on Android for zoom. Trail legend
overflow uses native chevrons. Base map and Elevation source rows use the same
drawn radio indicator as presets, with selection announced by the parent radio
control; no text-circle glyphs or duplicate accessible icon labels remain.
Dragging or pinching returns to manual browsing; zoom buttons retain following.
While following, both zoom buttons center on the latest fix in the same camera
animation; a stationary fix needs no new GPS update to restore its on-screen anchor.
Switching basemaps pauses camera commands while the style loads, retains follow
intent and resumes at the newest fix when rendering and health checks are ready.
Return to preserve, stale/missing location, map failure, blur/background or location
disable ends following, requiring another recenter tap after recovery.
Denial preserves browsing; permanent denial offers Settings. Device
services disabled, waiting/missing/stale GPS, and network/map errors remain
distinct. Location can be turned off and is paused when leaving Map/backgrounding.
An engineering 30-second display freshness default hides expired fixes and
prevents recentering on stale coordinates; the location control can retry GPS
acquisition. It does not define J6-24's trail tolerance. The user asked us
to assume GIS correctness for this implementation, without changing provenance or
production data approval. See [GPS setup and acceptance](../../mobile/README.md#foreground-map-gps-j6-14)
for native rebuild instructions and verification status. Off-trail warnings are
described in [off-trail indicator](../development/off-trail-indicator.md);
offline downloads and the other map flows remain separate work.

## Full trail-network content reference — November 4, 2026

The owner-supplied [park sign](trail-network.md) establishes the future map-content
direction: distinct named/color-coded trails, difficulty labels, landmark symbols,
preserve context and legend. Figma remains the application-layout reference. The
photo and planning catalog are retained; full-network GIS and corresponding
rendering/legend work are pending.

## Approximate trail names — November 4, 2026

At the owner's request, the existing partial source route is split into sections
with seven best-effort sign identities. Native line labels use readable dark text
with a white halo, sit horizontally at section centers at zoom 14 and above,
and allow collision handling to hide labels that do not fit. Unassigned connections have no name
label; missing routes are not drawn. The approximate/partial-network caveat is
stated in the Disclaimers tab (see [Disclaimers](#disclaimers)), not inline on the
map. The eight existing blue source points
are called landmarks, following the owner's latest clarification. See
[section evidence and omissions](../../data/cascade-springs/README.md#approximate-trail-sections).

## Approximate trail colors

The existing map now uses the [sign-inspired display palette](trail-network.md#approximate-trail-display-palette)
for identified trail sections, including dark casing around white Gateway strokes.
Unnamed connections are dashed gray; other unknown lines are solid gray. On-map
trail labels remain visible under the existing collision rules; the approximate-name
caveat itself is stated in the Disclaimers tab (see [Disclaimers](#disclaimers)),
not inline on the map.
The GIS panel replaces the fixed orange-trails description with a compact,
horizontally scrollable strip. Smaller swatches and labels omit the repeated
“Trail” suffix; accessible names retain the full name and descriptive color.
The full-width swipe area is at least 44 logical points high; the small swatches
and decorative chevrons are not separate buttons.
The heading sits inside that area to reduce visible vertical padding, with its
measured height keeping larger text from overlapping the color row.
Small gray edge chevrons appear only in directions with more content; the cue
disappears at each end. The scroll hint remains available to assistive technology
without instructional text in the visible heading. Repeated
sections share one row; missing routes are omitted. Boundary and landmark styling
is unchanged. Figma remains the reference for the surrounding app layout.

## PDF context progress — November 12, 2026

PR 3 retains the existing map/chooser/detail structure, with independent water,
natural-area, road and building layers plus reconciled landmarks. Context uses
distinct colors and cannot enter the trail key. Landmark labels appear at detail
zoom; source annotations are gray and explicitly labeled. The existing Disclaimers
tab explains cartographic positions and the unresolved spring identity. No pillar
assignments or PDF difficulty defaults are added. The Figma chooser frame was
reviewed for structure; this does not claim complete visual matching. See the
[extraction and evidence record](../../data/cascade-springs-gis/PDF-MAP.md).

## 3D terrain and trails — November 18, 2026

The owner confirmed 3D terrain/trails using existing USGS data, then requested
foreground user location and an in-place map replacement through **GIS Layers →
Map appearance → Map view → 2D map / 3D terrain**. In 3D, preset, overlay and
2D elevation controls remain visible and disabled. Selecting
2D re-enables their saved choices. Base map stays available in both modes. The
owner requested 3× model width/height, the currently selected map tiles draped
over the surface, and natural terrain shading. Elevation-derived hillshade sits
below labels/trails/GPS without changing the true height scale. The mode
selector and Done remain active in both modes.
Terrain uses true vertical scale. Pan, zoom, tilt/rotation, shared location
follow/recenter, Return to preserve and Tilt controls operate on the active
renderer. Location permission/denial/off/staleness semantics remain shared;
outside-coverage fixes have an explicit message. Other GIS layers are excluded
from 3D and their 2D choices/camera remain. Errors have retry and Use 2D controls.
New contours are deferred. See [implementation](../development/terrain-3d.md).

## Two-source terrain progress — November 12, 2026

The owner authorized approximate supplied terrain and requested a separately
attributed national public elevation option. The chooser has one Elevation switch
and a source dropdown containing USGS 3DEP and Supplied DTM, with USGS selected
by default. Only one source's generalized 20 ftUS bands, labels and regenerated
relief renders at a time. Switching elevation off remembers the source; Done
applies the draft and Back cancels it. An unavailable source falls back to the
remaining public option. Expanding the dropdown reveals source limitations and
“Why they look similar”: sampled differences are small relative to the bands,
and shared survey origins remain unconfirmed. Choosing a source leaves the
dropdown open; tap the source button to collapse it. This explanation is in the dropdown;
the original two detailed source caveats remain in Disclaimers.
Terrain renders below context/trails, never enters the trail key, and cannot take
priority over a trail/landmark hit. Bands are labeled at zoom 17; camera/GPS semantics are unchanged.
The live Figma chooser frame `32:40` was reviewed for screen structure. See the
[terrain evidence](../../data/cascade-springs-gis/TERRAIN.md); no 3D view is added.

## Cell-signal observations (PR 5)

A normal chooser row controls the recovered screenshot layer, with the existing
session-only behavior; current preset defaults and immediate changes supersede
the older new-layer-visible and draft/Done/Back rules. Small dark-outlined
red/orange/yellow/light-green/dark-green samples render below trail strokes and
landmarks. Samples are excluded from blue landmark styling, landmark names and
the trail legend; a horizontally scrollable five-class key appears only while the
layer is visible. Details show the transcribed class, source pixel and source
positioning metadata, as required by the signal integration plan. Standing
uncertainty and unknown units/carrier/date remain in the Disclaimers tab. No
heatmap, current-connectivity claim or device signal collection is added.
See [evidence and screenshots](../../data/cascade-springs-gis/SIGNAL.md).

Use iOS 26 as the primary simulator for acceptance and visual review, per the
owner's November 13 instruction. Earlier runtime screenshots remain dated evidence.

## Natural rendering order — November 13, 2026

The owner requested natural z ordering after signal integration. Ground relief
and area fills sit below water/roads/buildings, boundary edges, signal samples
and trail strokes. Landmark markers sit above strokes; elevation, trail and
landmark labels form the text tier, with device position above GIS. This refines
J6-19's older “trails above other layers” wording so route overlays cannot be
covered by analytical data and place markers are not cut by route casing.
Crowded taps follow landmark → trail → sample priority. See the
[ordering policy and verification](../development/map-layer-order.md).

## Layer presets — November 13, 2026

The owner requested Visitor, Staff and Researcher starting sets. The chooser adds
three radio options under Presets. Visitor is the fresh-session
default: trails, boundary and landmarks. Staff adds physical/natural context and
one elevation source. Researcher also enables cell-signal observations and
Soil survey map units when available. The soil key appears with the soil
geometry in 2D. See the [preset contract](../development/layer-presets.md).
Preset selection and manual adjustments apply immediately. Done only closes the
chooser; the separate Back button is removed. Native iOS edge-swipe and Android
system back retain changes. The iOS stack gesture is explicitly enabled.
Manual differences show “Customized from …” with no radio checked; selecting a
preset again resets those differences. All public layer switches remain available
in every view. Refresh retains applied choices, while a fresh provider starts in
Visitor. Preset labels do not assert an authenticated role or promise private data.
This supersedes the older all-new-layer-visible policy for default selection.

## Base map source menu (J6-68)

The first Map appearance row shows the current base map provider and style.
The row expands to show the available styles, like the Elevation source row.
Each provider heading includes a short overview of its map data. Single-choice
rows show a style name and description explaining its appearance or content,
with descriptions in accessibility hints and the picker’s platform hit-target minimums.
Selecting a row applies immediately and keeps the menu open, matching Elevation;
tap the source button to collapse it. The owner confirmed this behavior on
November 16, 2026; Done, swipe and system back
retain choices. Start a fresh app session with OpenFreeMap Standard (Liberty).
The menu is scrollable, works independently of GIS availability and does not
change overlay counts, presets, elevation, camera or location consent.

Only eligible configured styles appear. Source loading/failure stays separate
from GIS and GPS status. Failed loading offers explicit Retry and Use Standard
map, preserving camera and overlays. Provider attribution remains readable and
accessible above the map dock, with complete source credits in the native map
attribution control. Basemap age/accuracy/privacy caveats live in Disclaimers.
The original Figma layer chooser and current Elevation control are the interaction
references; no new Figma basemap frame is claimed.


## My Reports implementation

Submitted reports has its own bottom tab, with shortcuts from Report’s header
and acceptance screen. The history root has no back button. Follow Figma 51:101 for the title, descriptive text, rounded cards
and status badges. Cards show accepted receipts or the active saved draft; select
an accepted card for read-only submitted content, recipient email state and
individually authorized photos. Empty, unavailable, offline and expired-photo
states offer clear recovery actions. No staff messaging thread is promised.
See [My Reports](../development/my-reports.md).
