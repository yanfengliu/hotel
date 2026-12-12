# Review 0: integration

## Target

- Reviewed revision: `9a8dc041942f70da19120d3450cb5cde3acb6cbf` (hotel)
- Scope: diff against `d740dfb641f80facec37f4959fa1963830c7e004`

## Reviewers and coverage

Both reviewers were asked to check the annotated corners, door proportions, motion, lighting, privacy and clearance. Claude could not sign in.

- Tree mutation audit: PASS (git status and git diff HEAD unchanged)
- **claude** (ABSTAIN): effort=max · cost=$0.0000 · notes: result is_error=true (success); expected 1 model in modelUsage, got 0 (none)
- **codex** (KEEP): model `gpt-6.2-sol` · effort=max

## Reports

### claude (ABSTAIN)

Abstained: result is_error=true (success); expected 1 model in modelUsage, got 0 (none).

### codex (KEEP)

**Delivery approval withheld** for `9a8dc041` against `d740dfb6`. Read-only geometry probes confirmed two regressions. Gates were skipped as requested.

- **The kitchen pass return has a new 27.5 mm gap in its cornice.** The butt cut uses the cap’s depth even where it meets thinner plaster on the perpendicular wall. The gap reaches 1.06 m above the floor. The joint test samples the jambs only up to 0.58 m and checks for overlapping faces, so it misses the open seam. [src/world-architecture.js:58](/Users/yanfengliu/github/hotel/src/world-architecture.js:58) · [src/world-architecture.js:171](/Users/yanfengliu/github/hotel/src/world-architecture.js:171) · [tests/building-joints.test.js:63](/Users/yanfengliu/github/hotel/tests/building-joints.test.js:63)
- **The lobby entrance jambs float 83.5 mm above the interior floor.** Both faces of the new frame start at the exterior step’s height, but the step ends at the door centerline. The floor-height test omits the entrance. [src/door-joinery.js:8](/Users/yanfengliu/github/hotel/src/door-joinery.js:8) · [src/world-architecture.js:183](/Users/yanfengliu/github/hotel/src/world-architecture.js:183) · [tests/building-joints.test.js:95](/Users/yanfengliu/github/hotel/tests/building-joints.test.js:95)

## Findings and disposition

- F1 accepted. A trim course used its own thickness when cutting against an adjoining wall. The new fit uses both wall profiles at every change in height and handles both halves of a T junction separately.
- F2 accepted. The inside of each lobby jamb had no sill under it. One low slab now carries both full jambs. The mat sits on the outer apron and the floor model shares the visible geometry. The checks also exposed carpets extending under bathroom jambs. The cut edges now clear the walls.

## Verification

Pre/post `git --no-optional-locks status --porcelain` and `git diff HEAD` matched with zero mutations.

On the reviewed revision, the original 168 tests, production build and Chrome suite passed. New cross sections reproduced the gap at the kitchen and a support check measured 83.5 mm under the frame. After the fixes the joint, jamb, tread and carpet probes all pass, along with the competing-face checks for closed and open doors.

## Round outcome

Approval withheld for this revision. A single follow-up checks the two repairs and their tests.
