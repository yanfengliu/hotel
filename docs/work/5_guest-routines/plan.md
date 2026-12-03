# Give residents a daily routine beyond the hotel

Status: complete
Owner: Codex
Created: 2026-12-03
Updated: 2026-12-03

## Problem and outcome

Between meals most residents sat in their rooms all day. A business or leisure stay should have a reason to leave, a physical trip through the hotel and a credible evening return.

## Scope

The simulation owns daily plans, meals, stays and physical routes. The room register and guest inspector expose destinations and expected times. An interactive study follows real simulation snapshots through a full outing.

## Approach

Fit plans around actual check-in, checkout, meals and sleep. Keep the booking and folio while the guest is away. Route departures and returns along the public sidewalk. Reuse the existing cast, rooms and entrance.

## Acceptance criteria

- Business and leisure guests have different activities and times, including on successive days and abbreviated arrival days.
- A registered resident walks out, disappears only off the property, and returns under the same booking. Away guests never receive hotel meals or cause room turnover.
- The room register, inspector, journal and interactive study agree with the simulation. Normal camera controls and existing hotel service remain usable.

## Implementation steps

The coordinator owns routines and integration. Separate owners handle the register, the narrow visual study and public pedestrian access. Inspect the complete result independently and follow hosted checks.

## Outcome

The opening day contains eight round trips. Isla leaves for the Merchant Exchange at 08:37, spends a little over eight hours away and reaches the hotel lobby at 16:55. Jules takes lunch in the River Quarter and returns at 16:19. All offsite guests retain the same booking and folio, and an occupied room stays off the market. Town destinations are simulated outside the rendered property.

The register and inspector follow a selected traveler across their absence. The study renders the real cast and hotel, records public entrance crossings and compresses time spent in town. The two sidewalk routes reach 154 metres east or west, clearing the shuttle queue and using the dropped kerbs at the service drive.

The complete local release check passed all 68 tests, the Vite production build, native fullscreen and touchpad checks, five browser studies and the six-morning graphics resource check. The source study, matched captures and intermediate measurements are kept outside Git.

Product commit `0fb7810` passed both hosted browser checks. The independent review followed 188 completed outings across 25 simulated days. [Independent review](reviews/0_integration.md) · [Hosted checks](https://github.com/yanfengliu/hotel/actions/runs/47015013915).
