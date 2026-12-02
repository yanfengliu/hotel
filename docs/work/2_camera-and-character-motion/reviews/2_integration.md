# Review 2: integration

## Target

Hotel product tree `41ac2ca13b7004ae78158e10b7b3806227a21987` against `c22289f`. The changes affect camera preset restoration and the production browser gate.

## Reviewers and coverage

The independent Codex reviewer built the exact product revision and drove short and long drag gestures, reset and picking in Chrome.

## Reports

### Independent Codex reviewer

Approved tree 41ac2ca13b7004ae78158e10b7b3806227a21987 against c22289f. I inspected the complete delta, built the exact Git tree in isolation and ran its production camera browser checks at 1024 × 768. All gesture, picking and preset assertions passed.

The bounded capture still measures four camera-rendered landmarks. Every original travel, uniform scaling and rotation-shape threshold remains in the checks. Primary and secondary pointer drag, horizontal, vertical and diagonal pixel-wheel input, Ctrl-wheel, one and two direct contacts, spreading and round-trip picking remain covered. The added reset check compares the preset against its stored projected geometry while rotation inertia is still active.

I also tested a separate 116 × 53 pixel drag, using two input steps, for each of the left and right buttons. Both displaced the landmarks. Reset restored all four CSS projections byte-for-byte to the original values on the first rendered frame and again after sixteen frames, to 0.1 screen pixel precision. The camera consumes the outstanding pan and spherical deltas before applying its preset, then continues with damping enabled. No blocking findings. Hosted runtime is for CI to measure.

## Findings and disposition

The first CI run exhausted its ten-minute job budget while the gate waited for full camera damping after every gesture. Sampling the first four frames instead exposed lingering camera motion after resetting a preset. The production control now drains the old motion before applying the new preset.

## Verification

All 34 tests and the full desktop production browser gate passed. Software-rendered Chrome completed the camera checks locally in 21 seconds. The immediate reset test reproduced over seven pixels of shape error before the repair.

## Round outcome

Approved. All gesture and selection assertions remain active.
