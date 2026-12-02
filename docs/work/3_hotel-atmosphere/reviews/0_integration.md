# Review 0: integration

## Target

Hotel product tree `62946e0db9e71df9a06a6001e6ebbe249502f1ce` against `f828c6d`. The integration owner kept the complete binary patch in the hotel's ignored output. The reviewer built a separate archive of the tree.

## Reviewers and coverage

An independent Codex reviewer exercised the production game and motion study in Chrome, checked the actual dining rigs and selected guest suites.

## Reports

### Independent Codex reviewer

I archived hotel product tree 62946e0db9e71df9a06a6001e6ebbe249502f1ce against f828c6d, built it separately and opened its production game and motion study in Chrome at 1380 × 900. The 08:13 screenshot now has four chairs facing four directions, distinct clothing, a croissant, a berry tart, a muffin and one guest reading while waiting. The study shows Theo drinking as Maya pauses. At 09:00 Noor and Felix sit opposite one another, each with a different breakfast. The hotel canvas fills the viewport, and selecting suite 103 then 104 revealed distinct bed frames, windows, furniture and textiles. No JavaScript exception occurred in those visits. I inspected the camera mappings and their browser coverage; I did not use a physical touchpad.

F0. At 18:48 Sam has the roast, Tess and Ada have nigiri, and Remy has greens. None can eat those dishes. The three dinner definitions in src/dining-menu.js:8–14 omit handheld, and src/dining-setting.js:39 forces a sip on every cycle when that flag is absent. The food at line 68 also stays full-size for the entire service. I sampled 1,000 phases over 250 seconds for a non-handheld meal and got 1,000 sips. The same defect reaches room service. Add a supported bite or utensil action for plated meals and cover it through dinner service.

F1. The close-up of Theo at seven seconds in the breakfast study shows dark triangular patches and wood protruding through the cream tablecloth around the front edge. The falling rings in src/dining-finishes.js:20–27 leave insufficient clearance for the full fold excursion around the rigid top. The crop is preserved at /private/tmp/juniper-verify.FbJjNO/tbl.jpg. Check the hem from both sides after allowing clearance.

F2. The first normal room-service order goes to Ada in room 101. During a rendered pickup at 57.33 s, the rising flute's foot is at (.184,.650,.778) in actor space while her left palm is at (.210,.783,.571), a separation of 24.7 cm. The poses were sampled at 30 Hz on the actual skinned guest after the order reached its eating state. The glass initially sits 80.3 cm ahead of the seat at src/dining-setting.js:13. The current breakfast grip test only measures at greater elevation, and the room geometry test checks static support rather than pickup. Keep the vessel on a supported surface within the entire moving reach, or move the body convincingly to meet it.

The meal and pose changes need another check after these repairs. Other user-visible changes sampled in this round matched the requests.

## Findings and disposition

| ID | Finding | Disposition and repair |
| --- | --- | --- |
| F0 | All plated dinner courses repeated drinking. | Accepted. Plated orders now have an edible portion, a separate bite and a table fork. The seated actor takes bites, drinks and looks up at a table companion. |
| F1 | Folds cut through the wooden and iron tabletops. | Accepted. The hem now clears the full tabletop perimeter and its deepest fold. |
| F2 | The first room-service flute started moving beyond the guest’s grasp. | Accepted. The glass now sits on the near edge of the table. The diner leans into the pickup and sits back during the lift. |

## Verification

The repaired candidate adds contact checks for the three real dinner courses, room-service pickup, visible portion depletion and cloth clearance. The suite tests probe the whole plate and glass footprint.

## Round outcome

All three findings were accepted for repair and submitted for independent re-inspection.
