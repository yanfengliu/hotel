# Give Juniper House natural light, richer materials and believable daily life

Status: complete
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

- [x] Check the live floor, characters, grounds, day and night and native typography in Chrome.
- [x] Test changes to simulation behavior and rendering. Pass Node tests, build, browser checks and work document checks.
- [x] Record independent review, scope any repairs and follow CI.

## Implementation steps

- [x] Integrate the grounds, interior and people changes with the shared lighting and UI.
- [x] Trace complete shifts and overnight stays. Check guest needs and preferences, staff and driver continuity, movement, kitchen and linen flows, wages, folios and supplier costs.
- [x] Compare pictures and interactions, review the integrated revision and verify delivery.

## Outcome

The live eight-room hotel uses the selected naturalistic light, finishes and grounds with native system type. Operations follows guests, workers, drivers and regular diners through their day. Finance accounts for earned wages, invoices, purchases, ingredient use, spoilage, folios, upkeep and interest. Needs, off-site travel, rates and costs are simulation estimates. People and vehicles retain their stylized models. Very close passes remain possible.

The two [initial integration reviewers](reviews/0_integration.md) abstained. The [repair review](reviews/1_integration.md) found no blockers in the kitchen, lounge, snack and title fixes. Three runs of two days each checked diary and cash consistency every minute. The automated suite includes a separate six-week turnover test.

The [first hosted run](https://github.com/yanfengliu/hotel/actions/runs/48923267309) caught slow software WebGL startup and slider movement with wider digits. After the rendering and clock changes, 159 Node tests, the production build, the full Chrome suite and work document checks passed locally. I also checked the shadow probes on SwiftShader, the clock across five font settings and full-size morning, evening, night and free camera views on Metal.

All three [hosted jobs](https://github.com/yanfengliu/hotel/actions/runs/48924354005) passed on the shipped code at `a4f86674edbb4810eaeba4c89cdab0685224e9e0`. The check covered the hotel, camera and people suites.
