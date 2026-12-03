# Give the hotel a quieter interface

Status: complete
Owner: Codex
Created: 2026-12-02
Updated: 2026-12-02

## Problem and outcome

Permanent controls, multiple clocks, badges, repeating labels and dark backgrounds covered the hotel. Give guests and their surroundings visual priority in the live game and all five behavior studies.

## Scope

Main hotel HUD, management drawers, replay headers, playback controls and the guest activity caption. Preserve the simulation, keyboard controls, camera gestures, fullscreen, study navigation and department actions.

## Approach

Use two warm paper surfaces in the opening hotel and guest replay. Move secondary time and view controls into keyboard-accessible disclosures. Keep room occupancy, cash and event history with their departments. Use shared type and colors, visible focus and active states, and mostly unboxed text inside the drawers.

## Acceptance criteria

The game and all studies fill the viewport. The hotel opens with a clock and a single toolbar. The guest replay shows the selected activity and timeline together. Operations, rates, room status, events, labels, camera controls and return from a study remain available through their visible entry points. Check the real render at fixed and freely moved camera positions, compact and large desktop resolutions, and compare matched captures.

## Implementation steps

The coordinator owns the hotel shell, interaction and integrated gates. One contributor owns the departmental drawers and one the shared study interface. A separate reviewer checks the integrated tree.

## Outcome

The opening hotel view has two paper surfaces with optional labels. At 1366 × 850 the opening controls cover 3.2% of the hotel, formerly 8.2%. The guest replay uses 5.7% of the view, formerly 10.5%. The Rooms, Finance and Journal drawers retain the occupancy, cash and event information.

The first hosted run exposed a pause button that followed digits of different widths. The final build keeps it in one position across 1,440 clock readings. The same stability check covers the timeline in every study. Both the local full Chrome run and 68 deterministic tests passed. [Interface review](reviews/0_integration.md) · [Clock review](reviews/1_integration.md).

Both hosted browser suites passed on product commit `67aa03a`. [Hosted checks](https://github.com/yanfengliu/hotel/actions/runs/47020145099).
