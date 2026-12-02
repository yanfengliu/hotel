# Play the hotel in a full-screen world

Status: complete
Owner: Codex
Created: 2026-12-02
Updated: 2026-12-02

## Problem and outcome

The original dashboard reserved most of the interface for the website around the hotel. The user wants the 3D simulation to fill the screen and read as a game.

## Scope

Replace the hotel dashboard with a full-viewport playfield and management HUD. Place the property in a continuous landscape. Give the three existing behavior studies a matching full-screen view and retain their original evidence and controls.

## Approach

The landscape owner fits the cutaway and integrates the road, water and vegetation at the property boundary. The replay owner adapts the three focused views. The integration owner builds the game HUD, display controls and verification.

## Acceptance criteria

- The hotel and all three replays fill the browser viewport immediately on entry.
- Management panels, time controls, navigation and display controls work over the running scene.
- Camera framing keeps the hotel usable at widescreen and 4:3 sizes, in daylight and at night.
- The existing simulation tests and cross-view production browser gate pass.

## Implementation steps

Inspect the live render and interaction controls at desktop resolutions, then review the integrated changes and deliver the final source. Keep screenshots outside Git.

## Outcome

Independent review approved functional tree `786637b66acfc176b887a990133aa4c9e129fa3d`. All 24 deterministic tests, the production build and the Chrome gate passed. The hotel and the three replays cover the browser viewport; desktop controls open their panels over the scene. Verification included native fullscreen, hidden HUD, 4:3 and widescreen framing, orbit, night lighting and a paused dinner-shift regression. See review rounds 0 and 1.
