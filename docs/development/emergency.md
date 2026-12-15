# Emergency help — first release

J6-48 defines the contract; J6-49 supplies the Hub/location display; J6-51
supplies confirmed phone handoff. On December 15, 2026 the owner confirmed:
open Emergency help, optionally view local coordinates, and explicitly continue
to the phone to call 911. No incident alert goes to a server or organization.

## Contract

- Emergency is a bottom tab beside Map, Report and Submitted reports. Layers
  and submitted-report detail have shortcuts into the same surface.
- Opening the Hub does not request permission, acquire GPS, send data or call.
  Call 911 works independently of GPS, GIS, API and location permission.
- Only Use my location starts the existing foreground location hook. Existing
  map/report consent and stored report coordinates do not authorize sharing.
- The owner approved the existing 30-second map freshness rule for display.
  Show decimal latitude/longitude, device-reported accuracy and update time;
  hide expired/invalid fixes. Five decimal places are formatting, not a precision
  guarantee. Unknown accuracy remains unknown. No geocoding/landmark inference.
- Coordinates stay in memory. Leaving the active tab, backgrounding or turning
  location off stops the watcher and clears the display. Distinguish denied,
  blocked, services-disabled, acquisition failure and stale location.
- Call 911 opens confirmation. Only Continue to phone invokes the fixed
  `tel:911` URI, containing no coordinate/message/report payload. Cancel/back
  never invokes it. Repeated taps coalesce; navigation invalidates late results.
- Report only that phone handoff was requested, never that a call connected or
  help was dispatched. Call availability depends on the phone and network.

Figma high-fidelity contexts, screenshots and prototype destinations reviewed:
[Hub](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-271),
[Exact Location](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-273),
[Unavailable](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-281),
[confirmation](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-275),
[handoff](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=66-285).
Native status indicators and the existing system font replace prototype system
chrome; no decorative assets occur outside that status bar. Responsive native
stacks retain white cards, 14-point radii, 16-point padding and blue/orange actions.

Prototype ranger numbers, coordinates, landmark directions and preview controls
are not production records/actions. The owner simplified this first release to
calling with optional coordinates. Park contacts, nearest extraction sites and
site-specific guidance are deferred broader J6-11/J6-48/J6-49 scope, not completed
requirements. One-time location sending (J6-50) and live sharing (J6-52) remain
separate work requiring recipient/transport/retention decisions. This slice adds
no emergency API, incident table, migration, server adapter or native dependency.

The [National 911 Program](https://www.911.gov/calling-911/) identifies the US
emergency number and explains callers may be asked for location and the nature
of the emergency. Handoff uses [React Native Linking](https://reactnative.dev/docs/0.86/linking).

## Safe testing and acceptance

The owner explicitly instructed that testing must **never actually call 911**.
The adapter blocks simulators/browsers before invoking Linking. All automated
physical-device branches completely mock Linking. Do not test Continue to phone
on a real device. No hidden test switch or substitute telephone number ships.

Regression coverage: no location/call on entry; confirmation/cancel; repeat taps;
late handoff results; simulator/browser blocks and redacted native failure;
explicit location enable; denied/disabled services; valid/unknown-accuracy/stale/
invalid fixes; focus cleanup. Existing map tests cover the reused GPS lifecycle.

iOS 26 is primary. Verify Hub → Confirm → Cancel; Exact → denial/retry; synthetic
simulator GPS → fresh coordinates → expiry; tab changes preserving report drafts;
and safe simulator Continue → Phone unavailable. Check large text and screen-reader
labels, stack shortcuts and back navigation. API outage with Metro reachable is
not all-network-disabled cold launch, which requires embedded JavaScript. Native
compilation, JavaScript export, Jest and native interaction are separate evidence.

## Verification record

December 15, 2026, branch `feat/j6-48-emergency-foundation`, based on main
`40c9cf4`. Full mobile Jest passed **388 tests / 48 suites**. After stabilizing
the shared location enable/disable callbacks and disabling Emergency location on
tab blur, all **62 focused emergency/map-location tests** passed. Mobile lint,
typecheck, repository formatting and `git diff --check` passed. iOS and Android
Hermes exports passed separately from native checks; no native dependency/configuration changed.

Native smoke used iPhone 16e / iOS 26.3 with existing EAS client
`3e079f0e-8fc4-4059-beb5-e5927c9bd266` and Metro on 8082. The GIS API was
unavailable; saved Map data still rendered and Emergency worked independently.
Verified the tab, inert Hub, confirmation/cancellation, explicit GPS acquisition
using the simulator's synthetic default position, reported accuracy/time, expiry
replacing coordinates with the stale fallback, Turn location off, and blocked
simulator Continue returning Phone unavailable. No call or location transmission
occurred. Actual physical-phone handoff is intentionally untested.

- [Hub](../images/emergency/ios-26-hub.png)
- [Location surface](../images/emergency/ios-26-location.png)
- [Expired location](../images/emergency/ios-26-stale.png)
- [Confirmation](../images/emergency/ios-26-confirmation.png)
- [Simulator phone block](../images/emergency/ios-26-phone-blocked.png)

Native Android, large-text/screen-reader traversal, permission-denial/Settings
interaction on a device, stack-shortcut navigation, native report-draft retention
and all-network-disabled cold launch remain unverified. Unit tests cover several
of these failure/lifecycle semantics. J6-48/J6-49/J6-51 remain In Progress for
review and remaining acceptance; broader reference/share requirements are
explicitly deferred rather than inferred complete.
