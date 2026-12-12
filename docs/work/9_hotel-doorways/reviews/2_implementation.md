# Review 2: implementation

## Target

- Reviewed revision: `575d69b435326eef0031e46165a2c4dd23218dec` (hotel)
- Scope: diff against `8dfcda4ae9992e1c65bd7edcb90e77da0a640554`

## Reviewers and coverage

This check was limited to the newly discovered curbside vehicle issue. It covered the dimensions, lens mounts, complete traffic roster and the lamp regression test.

- Tree mutation audit: PASS (git status and git diff HEAD unchanged)
- **codex** (KEEP): model `gpt-6.2-sol` · effort=max

## Reports

### codex (KEEP)

The turning-shuttle fix looks sound on inspection. The rig sizes the lamps from the fitted local pivot and parents both lamp groups to the vehicle, so they turn with the body. The fit table covers all five models the simulation spawns. [src/assets.js:91](/Users/yanfengliu/github/hotel/src/assets.js:91) · [src/living-props.js:82](/Users/yanfengliu/github/hotel/src/living-props.js:82) · [src/living-props.js:39](/Users/yanfengliu/github/hotel/src/living-props.js:39) · [src/sim-operations.js:29](/Users/yanfengliu/github/hotel/src/sim-operations.js:29)

The regression test raycasts all four lens centers against the model geometry at three headings. One coverage gap remains: the daytime brake assertion checks opacity and could pass with the rear lamp group hidden. This was a static review. [tests/vehicle-lights.test.js:20](/Users/yanfengliu/github/hotel/tests/vehicle-lights.test.js:20) · [tests/vehicle-lights.test.js:38](/Users/yanfengliu/github/hotel/tests/vehicle-lights.test.js:38) · [tests/vehicle-lights.test.js:52](/Users/yanfengliu/github/hotel/tests/vehicle-lights.test.js:52) · [src/living-props.js:140](/Users/yanfengliu/github/hotel/src/living-props.js:140)

## Findings and disposition

F3 accepted. The daytime check now traverses the visible vehicle and requires two illuminated rear lenses when stopped and none while driving.

## Verification

Pre/post `git --no-optional-locks status --porcelain` and `git diff HEAD` matched with zero mutations.

The original lamp test reproduced the shuttle fault at 90 degrees. It passed after the fix on all five moving models. The owner verified the visible lights in a close orbit of the parked shuttle. The reviewed code passed 172 tests, the build and production Chrome.

## Round outcome

The reviewer found the placement sound. The owner strengthened the visibility assertion without changing the running application.
