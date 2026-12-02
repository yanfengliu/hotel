# Review 1: integration

## Target

Final hotel functional tree `f577b6fb9d482d3bf96985c2e2ffae43c8e53360`. The shipped source, asset, build and test files correspond exactly to this review. Subsequent changes only close the work record.

## Reviewers and coverage

The independent Codex reviewer rechecked all three prior findings in the built application, sampled the real geometry and repeated the deterministic suite.

## Reports

### Independent hotel integration reviewer

Independent integration recheck by the Codex hotel integration reviewer, 2026-12-02

I verified the working tree against Git tree f577b6fb9d482d3bf96985c2e2ffae43c8e53360 and checked the rebuilt production app. All three first-round findings are resolved. I approve this functional tree within the reviewed scope.

At the original Day 2 10:08 incident, Luca and Clara wait in distinct curb positions 1.2 m apart. Across 99,999 operational ticks, all 349 sampled pairs of stationary shuttle passengers maintained at least that separation. The real departure trace also passed the ordered boarding regression.

I raycast the placed GLBs at 3 cm intervals along representative reception, bar, dining, service, housekeeping, bedroom, curb and lounge routes. The unintended furniture crossings are gone. During Amara's check-in route her center remained at least 0.435 m from the reception furniture footprint. Ravi approached along the outside aisle and occupied the middle stool only after walking ended.

I instrumented WebGL2 texture creation and deletion in headless Chrome and repeated seven dashboard shift changes per day. Over six 08:10 checkpoints, live textures numbered 44, 46, 46, 46, 46 and 45. The unrepaired build reached 124. The dining, lounge and shuttle studies all initialized in Chrome on the final production bundle.

All 23 Node tests passed. They exercise the physical paths, clone disposal, multiday accounts, asset hashes, seats, room turnover and the six-week roster. Separately, seven 20-day simulation runs with varying rates, supply orders and room service reconciled working capital and profit at all 3,360 hourly checkpoints.

## Findings and disposition

| ID | Finding | Disposition | Verification |
| --- | --- | --- | --- |
| F0 | Overlapping shuttle passengers | Closed | Recorded boarding replay and 99,999 operational ticks. |
| F1 | GPU bone textures accumulating across shifts | Closed | Six mornings in Chrome plus a per-instance release regression. |
| F2 | Reception and bar paths intersecting furniture | Closed | Bounded mesh sweep, sampled approaches and clearance study. |

## Verification

The integration owner also ran all 23 tests, the production build, the four-page Chrome gate and both npm advisory checks. The browser round-tripped an active hotel shift with its changed rate, selected camera, paused state and room-service and supply decisions. The study replays use actual recorded states.

## Round outcome

Approved. All material findings are closed.
