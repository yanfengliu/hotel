# Give Juniper House natural light, richer materials and believable daily life

Status: active
Owner: Codex
Created: 2026-12-11
Updated: 2026-12-11

## Problem and outcome

The owner selected the naturalistic breakfast concept. Bring its dappled grounds, furnished interior, depth and warm directional light to the running simulation, make people behave more naturally, and replace the decorative type with a simple native sans.

## Scope

The integration owner handles lighting, rendering, typography, verification and delivery. Parallel work covers outdoor scenery, room finishes and behavior. Retain the eight-room plan, desktop controls, catalog provenance, seeded replays and booking rules. The concept guides the look of the live geometry across views and shifts.

## Approach

Use the existing Three.js renderer and catalog with procedural materials, local lighting and depth cues. Check the opening shot against the reference, then inspect from the dining room, lobby, suites and freely chosen angles. Preserve visible actions at play speed and during replay.

The owner expanded the request to cover each person's full day. The guest work covers room routines, outings, regular diners and decisions driven by needs. Staffing covers relief, staff and driver shifts. The accounts work connects receiving, ingredient expiry, minibar use, laundry costs, wages and nightly overdraft charges. Integration covers the shared clock, off-site travel, the public roster, diary, accounts, paths, props, contacts and verification. All run in the existing seeded simulation.

## Acceptance criteria

- [ ] Check the live floor, characters, grounds, day and night and native typography in Chrome.
- [ ] Test changes to simulation behavior and rendering. Pass Node tests, build, browser checks and work document checks.
- [ ] Record independent review, scope any repairs and follow CI.

## Implementation steps

- [x] Integrate the grounds, interior and people changes with the shared lighting and UI.
- [x] Trace complete shifts and overnight stays. Check guest needs and preferences, staff and driver continuity, movement, kitchen and linen flows, wages, folios and supplier costs.
- [ ] Compare pictures and interactions, review the integrated revision and verify delivery.

## Outcome

Work started from hotel main at 0501c7b4f40725512b6d848d76773c1822a12405.
