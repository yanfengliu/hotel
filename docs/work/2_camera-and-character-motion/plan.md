# Control the camera by touchpad and animate hotel work

Status: complete
Owner: Codex
Created: 2026-12-02
Updated: 2026-12-02

## Problem and outcome

The owner wants one-finger click-drag to pan and two fingers to orbit. Idle people appear stiff and staff repeat generic movements that do not reach their work. Make the gestures predictable and make each action recognizable in the hotel and at close range.

## Scope

The hotel camera and 3D behavior studies share touchpad controls. The character work covers idle, stationary work and their transitions, the furniture and original catalog accessories staff interact with, and a user-accessible close-up replay. The existing floor, simulated services and live guest selection remain playable.

## Approach

The integration owner verifies the camera through projected landmarks in Chrome. The motion owner works with real catalog rig joints and station surfaces. The study owner builds a paired view of actual simulation snapshots, rendered by the same pose code as the hotel.

## Acceptance criteria

- Primary press-drag pans. Two-finger translation orbits on both axes. Pinch and the zoom controls change scale. Dragging or using two contacts does not accidentally inspect a room or person.
- Idle movement keeps feet planted. Each staff action matches its job and takes place in reach of the relevant object. Paused views hold the current pose.
- The full-screen study supports playing, pausing, scrubbing and inspecting idle and active poses from an alternate angle.
- The simulation tests and production browser gate pass. Capture visual evidence outside Git.

## Implementation steps

Map and measure the camera inputs. Inspect the original joint hierarchies and station layouts, implement the poses and compare actual hotel snapshots at close range. Review the integrated result and run the production gates.

## Outcome

The shared controls passed horizontal, vertical and diagonal two-finger rotation, primary drag, secondary drag, pinch, and room-picking checks in Chrome. Staff now work with original catalog props, readers hold an open book, and standing and seated feet meet the rendered floors. The suite passed 34 tests, including 160 shoe-to-floor samples and measurements of actual hand and prop geometry. The production browser gate exercised all four studies and six hotel mornings. Independent review approved functional tree `2d40b696356b59de6287f021056936f15ff2e8c0` after the reading and foot-contact fixes. The first hosted run timed out while measuring full camera settling. Round 2 approved the follow-up integration tree `41ac2ca13b7004ae78158e10b7b3806227a21987`, which measures the first four frames of each gesture and restores the exact preset during an ongoing drag. The full local gates passed again. See review rounds 0, 1 and 2. The local captures remain outside Git.
