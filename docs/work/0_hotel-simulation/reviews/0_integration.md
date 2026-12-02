# Review 0: integration

## Target

Hotel Git tree `ed5cba3316c9688002ce940801dd150f0453848e` against base `9219374505ef3ac11919d762ce0fbb507e1dcb55`. The full replayable patch is retained locally under ignored `output/review/first-pass.patch`.

## Reviewers and coverage

An independent Codex reviewer examined the operational engine, source and built interfaces, the catalog, financial reconciliation, paths and WebGL resource lifetime.

## Reports

### Independent hotel integration reviewer

Independent integration review by the Codex hotel integration reviewer, 2026-12-02

Reviewed Git tree ed5cba3316c9688002ce940801dd150f0453848e against base 9219374505ef3ac11919d762ce0fbb507e1dcb55. The first-pass verdict is changes requested for three reproducible defects.

1. Overlapping passengers at the shuttle curb. At Day 2 10:08 of the default run, Clara Singh and Luca Reyes are both waiting for a departure shuttle at (0, 10.85). They occupy precisely the same position for 6.4 simulated minutes. Checkout sends every guest to the same curb station, where they wait for a vehicle or a walking timeout. Give each waiting passenger a distinct reachable position. See src/sim-stays.js:111 and src/sim-stays.js:141.

2. Rendered character turnover accumulates WebGL textures. Cloning a cast member creates a private skeleton and rendering allocates its bone texture. The eviction path drops the scene object without calling the skeleton's dispose method. On a paused production page in headless Chrome, I drove seven shift-selection changes a day and counted WebGL2 texture creation and deletion at the same 08:10 checkpoint for six mornings. Allocations rose from 44 to 60, 76, 92, 109 and 124. The deletion count stayed at zero. Release each evicted character's private skeleton while preserving its shared geometry and materials. See src/assets.js:69 and src/world.js:165.

3. The route to the bar passes through a neighboring stool. The barFront to barSeat edge lies along the row of three 47 cm-wide stools. At minute 1040.783333, Day 1 17:20:47, I sampled diner Ravi Fox at (−6.5098, 0.9611), only 3 cm from the center of the unintended stool at (−6.5, 0.99). Place the walking aisle outside the stool footprints and turn toward the reserved seat on the last leg. See src/layout.js:50 and src/world-architecture.js:170.

The same issue affects the path from reception to an assigned room. A raycast of the furnished reception GLB at 101 centerline samples on the desk to deskSide segment hit the 0.913 m-high counter at 26 samples between (0.853, 0.991) and (1.413, 1.209). A wider west turn clears the counter. I sampled other normal guest and staff routes at 3 cm intervals against the placed GLBs and found no additional unintended intersections on those centerlines. See src/layout.js:55 and src/world-architecture.js:173.

I ran the Node 24 suite. All 18 simulation, layout and catalog tests passed, including multiday financial reconciliation and the six-week roster check. I also sampled 37,000 operational ticks for stationary guest overlaps, vehicle center overlaps and order completion, traced the production and study paths in source, and exercised the production build in Chrome. The six-week simulation check correctly bounds the logical roster. Its measurements do not cover the renderer's resources.

## Findings and disposition

| ID | Finding | Disposition | Repair |
| --- | --- | --- | --- |
| F0 | Departing guests could share the same waiting position for several minutes. | Accepted | Distinct curb reservations, single-door boarding and a real second-morning replay. |
| F1 | Departed guests kept private GPU bone textures alive. | Accepted | Release each departing rig's skeleton. Preserve shared catalog geometry and materials. |
| F2 | Guest approaches crossed the reception counter and an adjacent barstool. | Accepted | Route guests along public aisles and measure clearance against the furnished scene. |

## Verification

The first pass reproduced the defects on a deterministic hotel and exercised the browser through its ordinary entry points. The corrected state is checked in the subsequent round.

## Round outcome

Changes requested. The integration owner accepted all findings.
