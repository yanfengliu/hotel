# Review 1: integration

## Target

- Reviewed revision: `21bd404108b679c49af27244c85208c7ffe861a5` (hotel)
- Scope: diff against `337aadb90e3483ac23de3874bd5c0a6ede2085c9`

## Reviewers and coverage

One bounded repair check of F0 through F3 and the new regression tests. The full integration attempts remain recorded in [round 0](0_integration.md).

- Tree mutation audit: PASS (git status and git diff HEAD unchanged)
- **codex** (KEEP): model `gpt-6.2-sol` · effort=max

## Reports

### codex (KEEP)

No blocking findings in F0–F3 between `337aadb` and `21bd4041`. I inspected the tests without running them.

- **F0:** Expired roast and rice tickets let replacement batches start. The test checks plating and the shortage flag for both dishes. Delivery coverage is indirect because the fixture starts below the normal reorder threshold and bypasses dispatch. [src/sim-kitchen-work.js:81](/Users/yanfengliu/github/hotel/src/sim-kitchen-work.js:81), [tests/supply-chain.test.js:103](/Users/yanfengliu/github/hotel/tests/supply-chain.test.js:103), [src/sim-operations.js:152](/Users/yanfengliu/github/hotel/src/sim-operations.js:152)
- **F1:** Workspace claims include employees still approaching. The seed-429 test requires lounge work and checks for duplicate claims. [src/sim-staff-duties.js:331](/Users/yanfengliu/github/hotel/src/sim-staff-duties.js:331), [src/sim-spatial.js:39](/Users/yanfengliu/github/hotel/src/sim-spatial.js:39), [tests/people-and-space.test.js:53](/Users/yanfengliu/github/hotel/tests/people-and-space.test.js:53)
- **F2:** The overnight replay checks that both diners snack before arrival and stay below 99 hunger. [src/local-life.js:170](/Users/yanfengliu/github/hotel/src/local-life.js:170), [tests/local-life.test.js:62](/Users/yanfengliu/github/hotel/tests/local-life.test.js:62)
- **F3:** The opaque sticky heading spans the content width. The owner verified scrolling in Chrome. [src/game-panels.css:20](/Users/yanfengliu/github/hotel/src/game-panels.css:20)

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F0 | The chef could be blocked by an order that needed fresh cooked stock. | Resolved. The reviewer's note on dispatch coverage is correct. | Tested both recipes above the reorder threshold with and without raw ingredients in a separate dispatch check. |
| F1 | Two workers could tidy the same lounge spot. | Resolved. A worker reserves a station while approaching. | The second-day regression and three seeded runs covered the affected period. |
| F2 | A late breakfast could follow an excessively long fast. | Resolved. Hunger can prompt a small snack before leaving. | The overnight test follows both regulars through arrival. |
| F3 | A panel let scrolled text peek through the header. | Resolved. The heading now spans the drawer. | Inspected the open, scrolled staff diary at full size in Chrome. |

## Verification

Pre/post `git --no-optional-locks status --porcelain` and `git diff HEAD` matched with zero mutations.

All 158 tests, production build and Chrome checks passed locally. For the extra F0 check, the pantry began with 20 portions. Each of the two recipes reached the pass without a delivery when the raw ingredients were available. With those ingredients absent and the same total stock, a single truck left after 35 simulated minutes per case.

Seeds 147, 53 and 429 covered 48 hours each. At one-minute intervals, 408,591 individual readings agreed with the active diary entry. Cash after commitments reconciled to the cent. No stationary pair was closer than 32 cm at those samples. A separate three-second sampling of the first day caught one brief 31 cm pass between two moving employees. Movement uses route offsets, so tight passes are still possible.

## Round outcome

No blocking findings in the repair check. No additional review requested.
