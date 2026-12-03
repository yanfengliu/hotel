# Bring the reference-studied character cast into Juniper House

Status: complete
Owner: Codex
Created: 2026-12-03
Updated: 2026-12-03

## Problem and outcome

The hotel needs the recognizable faces, clothing, furnishings and food of the model catalogs, with poses and clearances that work in the actual game.

## Scope

Use existing PolyFork or Form Foundry models throughout the game. Assess direct publisher characters, food and furnishings at actual scale and pose. Preserve hotel operations, camera controls, animation and contacts, and keep the source and license of every adopted model.

## Approach

Compare the original cast, the publisher’s characters and the revised cast at the same framing. Pin and bake the verified studio revision, then inspect posed hotel characters and the live restaurant.

## Acceptance criteria

- Each guest and staff role uses a fitting existing model, with correct human and wardrobe tags, source identity and working poses.
- Detailed and game-distance views reflect the observed reference construction.
- The game passes the catalog, geometry, animation, operations and production-browser gates.
- Use existing assets for suitable gameplay objects, including food and fixed furnishings. Verify publisher bytes, credits, fixture clearances and in-game use.

## Implementation steps

- Capture the original cast and identify any change in shading introduced by export.
- Bake the shared source revision and check the hotel poses and study scenes.
- Inspect the visual result independently and follow the hosted checks.

## Outcome

The release at `28deaf8` ships twelve adapted PolyFork characters, five unmodified PolyFork props, 41 complete Form Foundry models and 19 components. The manifest records all 77 outputs. The authoring workflow starts with the existing catalogs across every class of asset.

The isolated room-service study covers the waiter offering a tray and the guest taking it inside. The 08:13 breakfast keeps each guest’s ticket, table, orientation and stage of service. The Library and Indigo suites use distinct catalog bookcases. Night lights align with the Harbour Lamp Posts and both approaches meet the Moat Bridge deck.

The final product revision is `f75bd1d`. A side-view study on three beds showed some heels floating above the quilt. Across five guests and four heights the corrected head, torso and leg poses put both heels within 1 mm and heads within 2 mm of their supports. The [sleep review](reviews/3_integration.md) verifies the entire pose after a change of room. Guests retain their daytime clothes during sleep.

All 59 tests and the unsharded production Chrome gate passed, including fullscreen, two-finger camera gestures, six simulated mornings and eight paired motion scenes. Regenerating against source `b0c29be` reproduced all 79 catalog, credit and model files byte for byte. Source images, matched scene captures and geometry probes were kept outside Git. See the [direct reuse review](reviews/2_integration.md).

Both hosted jobs passed on the [catalog integration](https://github.com/yanfengliu/hotel/actions/runs/47008986490) and the [final gameplay revision](https://github.com/yanfengliu/hotel/actions/runs/47010071872). The primary local preview loaded the same catalog and was checked through the restaurant camera.
