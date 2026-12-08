# Map details opening height

The map panel opens at 42% of the available height, up to 340 points.
Short content uses its natural height. The header drag, fling, buttons, and
accessibility actions all use the same collapsed and open positions. The
panel body continues to scroll independently. On iOS, explicit font sizing
lets the panel and attribution reflow when Dynamic Type changes live.

## Native verification on December 7, 2026

Used the installed Cascade 1.0.0 development clients on iOS 26.3 and Android
16 (API 36). Both used the panel worktree's Metro and the same local PostGIS
API. Both captures use the Researcher preset with location off.

| Platform                         | Screenshots                                                                                                                                              | Observed                                                                                                                                      |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Cascade iOS 26 / iOS 26.3        | [Opening height](../images/map-panel-height/ios-opening-height.png), [Accessibility Medium](../images/map-panel-height/ios-large-text.png)               | Collapse and Expand returned to the opening height. Text reflowed during a live Dynamic Type change.                                          |
| Cascade_API_36_Perf / Android 16 | [Opening height after upward drag](../images/map-panel-height/android-opening-height.png), [Collapsed](../images/map-panel-height/android-collapsed.png) | A long upward drag left the header at the same height. A downward drag collapsed it and the next upward drag returned to the original bounds. |

The gesture tests check the cap during intermediate drag frames and after
release. They also cover flings, cancellation, resize, Reduce Motion,
accessibility actions, and camera and GPS continuity. An iOS coordinate-based
swipe and full screen-reader traversal remain unverified.
