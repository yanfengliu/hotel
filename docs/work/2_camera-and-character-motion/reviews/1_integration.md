# Review 1: integration

## Target

Hotel functional tree `2d40b696356b59de6287f021056936f15ff2e8c0`. Final changes outside this target close the work record.

## Reviewers and coverage

The independent Codex reviewer archived and built this exact tree and rechecked the repaired reading and grounding behaviors, the bartender, camera gestures and study transport.

## Reports

### Independent Codex reviewer

Approved functional tree 2d40b696356b59de6287f021056936f15ff2e8c0, compared with baseline 8022e7c877f0d5d7f12109a05af4e3fe1738f464 and review round 0 on tree 00d74daba25d3ba8c5709eb70916fd6353ee7782. I built the exact repaired tree from its Git archive, entered the study through the running hotel, and captured all five station pairs independently at 1280 × 840.

F0 resolved. At 2.4 s, the seated guest holds the open original catalog book by opposite sides and looks down at its page spread. The waiting guest has empty hands. Across eight independent sample times, the head's forward direction had a vertical component of −0.77 to −0.78. The guest stayed seated throughout. The activity regression confirms both room and lounge reading show the book and that eating, walking, sleeping and waiting put it away.

F1 resolved. I independently skinned all vertices weighted to each foot, located each shoe's lowest vertex, and raycast to the actual visible study ground below it. Across eight sample times from 0.23 to 20.18 s, for both poses of the chef, bartender, housekeeper and guest, the largest absolute sole-to-floor separation measured 0.0000 mm to the precision reported. This includes both the standing shuttle guest and the seated reader. The broad interior-floor and contact regressions also pass.

The bartender's idle shaker rests on the worktop. Both arms visibly support the same shaker during mixing. The contact regression for the hands and work surface passed. All seven targeted motion and replay tests passed. The browser preserved a frozen frame across 300 ms, resumed from 2.4 s to 3.3 s, and returned to the hotel's Studies menu without a JavaScript error. A primary drag translated the four inspected map labels equally and a diagonal pixel-wheel gesture changed their relative projection without picking a room. Input was driven through Chrome; physical touchpad hardware was unavailable. No additional blocking findings.

## Findings and disposition

| ID | Finding | Disposition | Verification |
| --- | --- | --- | --- |
| F0 | Room and lounge reading was empty-handed. | Resolved | A real open book, downward gaze and two hand contacts are visible; the book is put away for other activities. |
| F1 | Feet and the rendered support surface were separated. | Resolved | Independent sampling of both skinned shoes matched the visible ground for standing guests, seated readers and working staff. |

## Verification

The full local suite passed all 34 tests. The production Chrome gate passed at the normal hotel and study entry points. Separate geometry tests cover both mattress heights, stove and bar contacts, tray handoff, and the room and lounge reading states.

## Round outcome

Approved. Physical trackpad hardware was unavailable to the reviewer. The browser exercised the native pointer, wheel and direct-touch inputs.
