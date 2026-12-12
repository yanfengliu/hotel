# Resolve overlapping surfaces and restore full-height hotel doors

Status: active
Owner: Codex
Created: 2026-12-12
Updated: 2026-12-12

## Problem and outcome

The owner marked the kitchen partition end where trim flickered through plaster, and the entrance to room 102 where a door appeared about one metre high. The building should present stable finishes while orbiting and recognisable doors at human scale.

## Scope

The shared architecture, floors, operable doors and the way people pass through them. Preserve the cutaway, sunlight, room numbering, corridor, serving routes and management controls. A close view of the entrance also exposed lights floating above the paving next to the shuttle.

## Approach

Fit architectural layers to their physical extents and measure actual rendered surfaces. Use full-height leaves with jambs, appropriate hardware and enough clear opening for guests and staff. Retain batched geometry for repeats. Validate the close views as well as the player overview.

## Acceptance criteria

- [x] No competing exposed wall finishes or overlapping floor materials at adjoining boundaries.
- [x] Full-height doors fit their openings, swing or slide clear and respect privacy and handoffs.
- [ ] Check the annotated views, an orbit and the full hotel. Pass project checks and follow the hosted run.

## Implementation steps

- [x] Reproduce the joins, correct them and test the shared geometry.
- [x] Fit full-height doors and exercise them from both sides.
- [ ] Verify, review and deliver on main.

## Outcome

Started from `d740dfb641f80facec37f4959fa1963830c7e004`.

The new tests reproduced the marked overlap and six pairs of floor faces. After fitting the courses and floor boundaries, the tests pass and the kitchen return is clean in close views from the restaurant and kitchen.

The original visible guest leaves failed at eye height and a loaded server waited inside the swing. All suites now have panelled doors, lit numbers and adjoining plaster returns. Room service stops outside until answered. The clearance checks also exposed the cart's shortcut through the kitchen and the way it pivoted across a jamb. Luggage now takes the public hall and the cart follows the turns. The traffic tests cover both legs for every suite, the handoff, simultaneous motion of people and doors, and privacy at the basin.

The [integration review](reviews/0_integration.md) identified a gap at the kitchen cornice and a floating entrance frame. Fitting the intersecting wall profiles and carrying the sill through the whole frame resolved both. The [repair review](reviews/1_integration.md) confirmed those fixes and found an old paving strip protruding through the welcome mat. The paving now uses its existing textured joints. The regression tests measure wall contact, the full jamb footprints and the level of the mat and walking surface.

At the curb, the initial heading of each vehicle had changed the interior and lamp measurements. The fitted local dimensions and measured mounting positions now keep the lights on the vehicle at every heading. Brake and rear lights use one pair of lenses. The test casts rays against the real geometry of all five vehicles at three headings.
