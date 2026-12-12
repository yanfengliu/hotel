# Resolve overlapping surfaces and restore full-height hotel doors

Status: active
Owner: Codex
Created: 2026-12-12
Updated: 2026-12-12

## Problem and outcome

The owner marked the kitchen partition end where trim flickered through plaster, and the entrance to room 102 where a door appeared about one metre high. The building should present stable finishes while orbiting and recognisable doors at human scale.

## Scope

The shared architecture, floors, operable doors and the way people pass through them. Preserve the cutaway, sunlight, room numbering, corridor, serving routes and management controls.

## Approach

Fit architectural layers to their physical extents and measure actual rendered surfaces. Use full-height leaves with jambs, appropriate hardware and enough clear opening for guests and staff. Retain batched geometry for repeats. Validate the close views as well as the player overview.

## Acceptance criteria

- [x] No competing exposed wall finishes or overlapping floor materials at adjoining boundaries.
- [ ] Full-height doors fit their openings, swing or slide clear and respect privacy and handoffs.
- [ ] Check the annotated views, an orbit and the full hotel. Pass project checks and follow the hosted run.

## Implementation steps

- [x] Reproduce the joins, correct them and test the shared geometry.
- [ ] Fit full-height doors and exercise them from both sides.
- [ ] Verify, review and deliver on main.

## Outcome

Started from `d740dfb641f80facec37f4959fa1963830c7e004`.

The new tests reproduced the marked overlap and six pairs of floor faces. After fitting the courses and floor boundaries, the tests pass and the kitchen return is clean in close views from the restaurant and kitchen.
