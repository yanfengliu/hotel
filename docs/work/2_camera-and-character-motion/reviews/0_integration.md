# Review 0: integration

## Target

Hotel product tree `00d74daba25d3ba8c5709eb70916fd6353ee7782` against `8022e7c877f0d5d7f12109a05af4e3fe1738f464`. The integration owner retained the binary-capable patch in ignored output. The reviewer built the exact tree from a Git archive.

## Reviewers and coverage

An independent Codex reviewer inspected the production game and study in Chrome, measured the camera projections and posed real skinned vertices. The local Claude CLI abstained because it had no signed-in account.

## Reports

### Independent Codex reviewer

Reviewed product tree 00d74daba25d3ba8c5709eb70916fd6353ee7782 against 8022e7c877f0d5d7f12109a05af4e3fe1738f464. I built an immutable git archive of the reviewed tree and opened its production entry points in Chrome at 1280 × 840. The observations below were reproduced against that build. Later live worktree changes are outside this round.

F0. The guest activity is labeled “Reading in the room.” The snapshot says “Reading in room 101.” At 2.4 seconds in the Guest stay study, the seated guest looks out into the room, with bare hands above the knees and no reading material on the table. The shared seated pose gives the same result in the hotel. Show the original catalog's appropriate printed item and direct the gaze and hands toward it for room and lounge readers. Other seated guests should keep their own activity. Frozen screenshot: hotel-independent-guests.jpg.

F1. The waiting guest's shoes and the housekeeping attendant's shoes cast visibly detached shadows in the close-up. The study floor is at y=0. I posed both moments for each of the five stations at 1.5 s, applied all skinned vertex transformations and measured each character's minimum world-space y. All standing soles were exactly 0.04000 m above the floor. Seated soles were 0.04390 m. The copied actor height offset and the study ground elevation disagree. Align the plane with the soles and measure the gap to the rendered supporting surface. The main hotel's interior floors are at y=0.014–0.026 m with the same 0.040 m actor offset.

The active chef leans and grasps a copper skillet, the bartender controls a shaker, reception holds a folio, and the housekeeper reaches across the actual mattress. I exercised each station from its game entry point. Scrubbing paused the study, two frozen captures 300 ms apart were byte-identical, playing advanced from 2.4 s to 3.3 s and the return link restored the Studies menu. No JavaScript errors were reported.

The independent primary drag translated all four visible landmarks by (+40,+10) pixels and did not select an object. A diagonal two-finger-equivalent pixel wheel input changed their relative projections. A separate browser gate covers raw touch streams and pinch. I did not operate a physical touchpad in this review.

Disposition requested: repair the two visual defects and recheck the affected captures.

## Findings and disposition

| ID | Finding | Disposition | Repair |
| --- | --- | --- | --- |
| F0 | A seated reader looks away and holds nothing. | Accepted | Use an original catalog book for room and lounge reading, direct gaze toward it and preserve ordinary sitting for other activities. |
| F1 | Standing shoes float 4 cm above the study floor. | Accepted | Place actors and their support surfaces consistently in the floor and study renderers and measure the posed soles. |

## Verification

The reviewer measured all five initial stations, froze and replayed frames, and compared four projected landmarks during a camera drag. The integration owner separately drove both axes of pixel wheel input, true one- and two-contact drags, pinch and a round-trip drag over the floor.

## Round outcome

Changes requested for F0 and F1. The corrected product tree receives a separate recheck.
