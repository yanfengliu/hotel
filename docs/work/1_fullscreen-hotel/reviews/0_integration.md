# Review 0: integration

## Target

Hotel functional tree `5083b9404dad93784589a130f98cbf8e923772bf` against `1470495146b9fa7b55ef9fb3ea799cd7ba56bb60`. The initial patch is retained locally in ignored `output/game/first-pass.patch`.

## Reviewers and coverage

An independent Codex reviewer inspected the full-screen playfield, HUD, input handling, state restoration, replay presentation and pauses in Chrome.

## Reports

### Independent game-view reviewer

Independent integration review of product tree 5083b9404dad93784589a130f98cbf8e923772bf against baseline commit 1470495146b9fa7b55ef9fb3ea799cd7ba56bb60.

Finding P2. A paused jump advances the guests to their new stations but freezes the old facing direction partway through its interpolation. Pause at the opening 08:10 shift, choose Guest rooms and jump to Dinner at 18:45. The seeded simulation turns Maya Brooks in room 104, Luca Reyes in 105 and Amara James in 108 by 180 degrees. The zero-duration render in src/world.js moves each guest only 22 percent toward the new facing, leaving about 140 degrees of error. Further idle frames skip drawing. Two headless Chrome captures 750 ms apart were identical. Eighteen presses of Reset camera at the same preset and same paused time changed 1,021 pixels by over ten RGB levels. The changes cluster around the figures in the guest wing. A discontinuous time jump should present the final agent and vehicle orientations on its first rendered frame. Rendering the same paused snapshot with the same camera should leave the pixels stable.

Desktop interaction and replay coverage. Inspected the daylight overview, nighttime management drawer and all three study captures. Started Chrome at 1024 by 768, checked a 1024 by 768 WebGL drawing buffer and a 768-pixel document, verified a hit on Finance at the lower dock and visually confirmed all controls. A duplicated header in one earlier capture taken immediately after resize did not reproduce on a fresh 4:3 entry. Escape from a focused finance field returned focus to the Finance command. Arrow-key panning visibly changed the paused scene. H hid the HUD, and Escape restored it while preserving the label preference.

All three studies opened from the live management panel. Native fullscreen entered and exited on the dining, curb and lounge views. Each surface filled the 1024 by 768 viewport, and the details button and Escape worked. Each return restored the paused 08:25 shift, the edited nightly rate of $213, cash of $4,350, 120× speed, Guest rooms camera, disabled labels and the Studies panel. The three study captures show the seating markers, dining path and shuttle passengers with their transports clear of the subject. The reviewed tree contains no files under the ignored output directory. The integration owner runs the full build, simulation tests and production browser gate.

## Findings and disposition

| ID | Finding | Disposition | Repair |
| --- | --- | --- | --- |
| F0 | A paused shift jump left guests facing between their old and new headings. Resetting the camera moved them again. | Accepted | Apply destination headings on a time jump and preserve the current facing on camera-only frames. |

## Verification

The reviewer reproduced the issue with the default shift. The integration owner added a regression for the difference between a discontinuous shift jump and a camera redraw while paused.

## Round outcome

Changes requested for F0. The corrected tree receives a separate recheck.
