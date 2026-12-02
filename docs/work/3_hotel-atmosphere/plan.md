# Give Juniper House a lived-in atmosphere

Status: complete
Owner: Codex
Created: 2026-12-02
Updated: 2026-12-02

## Problem and outcome

At 08:13 all four dining guests faced the same direction and repeated a resting pose beside identical food. The guest wing and interface also read as repeated units. Make the difference observable during ordinary play and in a close-up of the actual guests.

## Scope

The hotel integration covers real orders and service, seated actions, suite layouts, landscaping, lighting, play controls and the game HUD. The simulation keeps its existing room, stock, finance and traffic contracts.

## Approach

Use the pinned originals for furniture, food and cast. Anchor each served place to its real order and chair, and drive the hand and held item from one continuous action. Share the same layout and rig between the game and the studies. The suite, garden and interface passes have distinct owners; the integration owner checks the combined game.

## Acceptance criteria

- At 08:13, occupied seats have distinct headings, the three served diners have different tickets and food, and the waiting guest has a bare place and menu.
- The breakfast study shows the actual first-shift diners; their feet, grips and dishes maintain contact during scrubbing.
- Each suite can be selected and has a distinct arrangement and finish; overnight lighting follows actual furnishings.
- The fullscreen HUD permits room inspection and interaction at desktop sizes. One-finger drag pans, horizontal two-finger motion orbits and vertical motion zooms.
- The hotel passes its simulation, build and real-browser gates. Captures stay in ignored output.

## Implementation steps

- Capture the original restaurant, lobby, overview and guest wing using the game controls.
- Implement dining, rooms, landscape, lighting and interface in the isolated hotel worktree.
- Exercise the live and isolated scenes, review the integrated revision, then run local and hosted gates.

## Outcome

The final product tree is `a3c9ad7adf9a0bfb9cde093944b2cfa8dfd8b31b`. All 47 tests, the production build and the Chrome gate passed locally. The three review rounds document the repairs, independent remeasurement, and final model inspection. The game used the requested fullscreen and gesture controls in browser tests; a physical touchpad was unavailable. The delivered product commit is `021e77224edb20baf18cb8291983c61ff3158700` on main. The hosted tests, production build and Chrome gate passed in [hotel checks run 46933831028](https://github.com/yanfengliu/hotel/actions/runs/46933831028). The live local preview was also inspected at 08:13 on the restaurant camera.
