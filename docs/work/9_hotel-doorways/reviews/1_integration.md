# Review 1: integration

## Target

- Reviewed revision: `ef0b8f0eda746cde4650ba14d663aba36597eaf2` (hotel)
- Scope: diff against `9a8dc041942f70da19120d3450cb5cde3acb6cbf`

## Reviewers and coverage

The repair review covered F1, F2, the nearby carpet clearance and their regression checks.

- Tree mutation audit: PASS (git status and git diff HEAD unchanged)
- **codex** (KEEP): model `gpt-6.2-sol` · effort=max

## Reports

### codex (KEEP)

- **F2 still has a 4.5 mm foot-height mismatch.** At `(0, 9.08)`, a pavement stripe protrudes through the welcome mat. The downward ray hits 36.5 mm and `groundHeight` returns 32 mm. The test stops at `z=8.381`, short of the mat’s street edge. [src/world-architecture.js:89](/Users/yanfengliu/github/hotel/src/world-architecture.js:89) · [src/actor-floor.js:60](/Users/yanfengliu/github/hotel/src/actor-floor.js:60) · [tests/building-joints.test.js:146](/Users/yanfengliu/github/hotel/tests/building-joints.test.js:146)
- **Entry jamb support is fixed.** The 27 mm sill supports all eight upright footprints, including the interior casing. The test samples each upright at its X midpoint, so it could miss a lateral overhang. [src/layout.js:30](/Users/yanfengliu/github/hotel/src/layout.js:30) · [tests/building-joints.test.js:132](/Users/yanfengliu/github/hotel/tests/building-joints.test.js:132)
- **F1 is fixed.** At the marked return `(-10.25, .58)`, the cornice meets the plaster at `x≈−10.34 m`. The test checks both halves through the profile changes. [src/world-architecture.js:166](/Users/yanfengliu/github/hotel/src/world-architecture.js:166) · [tests/building-joints.test.js:95](/Users/yanfengliu/github/hotel/tests/building-joints.test.js:95)
- **Bath rugs clear the partitions and pocket frames.** The test checks the full rug footprint in every suite. [src/suite-design.js:35](/Users/yanfengliu/github/hotel/src/suite-design.js:35) · [tests/building-joints.test.js:153](/Users/yanfengliu/github/hotel/tests/building-joints.test.js:153)

Read-only review with targeted geometry probes. Gates skipped as requested.

## Findings and disposition

F1 closed. F2 jamb support confirmed. The owner reproduced the remaining F2 mat overlap, removed the raised joint strips already present in the paving texture and matched foot height to the stone. The frame test now probes each corner and midpoint on both faces.

## Verification

Pre/post `git --no-optional-locks status --porcelain` and `git diff HEAD` matched with zero mutations.

The extended walk failed at the centre of the mat near the road. It now passes through the far edge, including the reported point at z = 9.08 m. Geometry probes also check both sidewalks. The entrance was inspected from outside, inside and a free orbit.

## Round outcome

The bounded repair review is complete. The owner fixed and tested the remaining paving issue locally after the review.
