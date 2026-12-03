# Review 0: integration

## Target

Hotel product tree `4930baab6b05edafb22356cfb956f2270e8ce08c`, released as commit `0fb7810` against `42379cc`.

## Reviewers and coverage

Independent review of guest plans, public routes, traffic, booking and folio integrity, the room register and the real-simulation study.

## Reports

### Independent reviewer

# Independent acceptance review for hotel guest routines

Base 42379ccc6421e71d424e6fb6ce6455b51e7189d5. Reviewed staged product tree 4930baab6b05edafb22356cfb956f2270e8ce08c, subsequently frozen as commit 0fb7810. Before running the independent tests I checked that staged files matched the product tree, and that unstaged files outside docs/work matched it too.

## Verdict

Pass. I found no actionable issue in scope that requires a repair.

## Behavior and lifecycle

I traced planning, travel, arrival, local evening activities and checkout for the same guest through sim, physical routes, render, rooms register, journal and the replay study. Five daily archetypes share a stable business or leisure purpose within each stay. Time windows change by traveler and stay day, accommodate late check-in, and leave checkout morning on property. Offsite activities advance independently of room occupancy. Return trips lead through reception without triggering a duplicate check-in. Making the hotel the boundary of the 3D scene is consistent throughout the UI.

## Independent deterministic evidence

All nine focused tests passed via node --test tests/guest-day-replay.test.js tests/guest-days.test.js tests/town-paths.test.js. These include both route directions, public lobby and door, shuttle body clearance, driveway and supplier-van conflict resolution, stable accounting, late arrival and checkout, day-to-day variation, unordered seek and continuous replay equivalence.

Separately I simulated five full days for each of seeds 2, 17, 72, 430 and 100001, sampled every minute, and requested supplies every 287 minutes and room service every 97 minutes. In 36,000 snapshots and 41,391 away resident-minutes, every absent guest retained the same room, guest ID, name and folio as at their first sampled away minute, the room stayed occupied, they had no rendered avatar or open meal ticket, and on-property residents had a corresponding visible actor. I observed 188 trip completions after an away phase. Every lobby arrival was within 1.15 simulation minutes of the displayed estimate at minute sampling resolution.

## Visual evidence

I inspected the midday register and the four-point sequence for Isla Grant at the uncommitted output paths under /Users/yanfengliu/github/hotel/output/guest-days and guest-routines. The register clearly distinguishes three guests in town out of five occupied rooms and gives their destinations and expected returns. The sequence shows the same guest crossing reception outbound, her held room during the client lunch, her return through reception, and her evening visit to the hotel restaurant. I did not repeat the coordinator's full Chrome gate.

## Findings and disposition

The reviewer found no defect requiring a change. The hotel is the boundary of the rendered world.

## Verification

The complete local suite passed 68 tests and the production Chrome gate passed. The independent test run also sampled 25 simulated days and 188 completed outings.

## Round outcome

Accepted.
