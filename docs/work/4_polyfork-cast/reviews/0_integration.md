# Review 0: integration

## Target

Hotel product tree `bf8dfecfb4c93e4bad375c720c3a3ce5129de6bb` against `2d6108e`, built from studio `82bfe04`. The complete pre-repair binary patch is retained locally in ignored `output/polyfork-cast/first-reviewed.patch`.

## Reviewers and coverage

The independent reviewer compared shipped model bytes, cast tags, posed surfaces, guest and staff payloads, the matched character comparison and a dining-room capture.

## Reports

### Independent reviewer

# Juniper House cast integration review

Reviewed Hotel tree `bf8dfecfb4c93e4bad375c720c3a3ce5129de6bb` against `2d6108e` and Form Foundry `82bfe04`.

- **P2 — Guests visibly carry room service without touching the tray.** `src/world.js` places the separate cloche at a fixed height and depth for every Guest and Diner. `src/assets.js` applies the generic carry rotations without targeting that payload. I sampled the shipped models through `poseModel` and measured the nearest hand vertices against the actual triangles. With the 1.706 m backpacker at 0.25 s of `walk-carry`, each hand is 13.0 cm from the closest triangle. The former backpacker missed by 11.8 cm. All five updated guest appearances miss by 11–13 cm. The waiter handoff test exercises a different, hand-mounted tray. Fit the room-service tray and both palms together and cover guest carry against the real prop.
- Rebuilding with the pinned SDK reproduced all 73 compressed GLBs, the manifest and license byte for byte. The seven staff and five guest recipes resolve to `hospitality-person@hotel-cast`; the listed wardrobe features match the source geometry. I checked the front comparison and the live dining capture, and sampled the actual skinned vertices for the tray, pack and sun hat through hide/restore transitions. The waiter’s moving tray stays level. The porter’s crate and housekeeper’s linen touch both hands.
- The bed changes derive support from the exported torso and head geometry, with bed-specific pillow placement. The suite test checks head and back contact for all guest appearances and both height extremes on all three bed styles. The coordinator owns the full unit, production build and browser gates.

## Findings and disposition

F0 accepted. The guest receives a separate cloche and requires its own contact test across the walk cycle.

## Verification

The original recipe reproduced all 73 asset files, the license and manifest. The owner passed 49 unit tests, the production build and the complete browser gate before this additional geometry check.

## Round outcome

Correct guest carry before release.
