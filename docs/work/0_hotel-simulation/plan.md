# Operate an eight-room hotel

Status: complete
Owner: Codex
Created: 2026-12-02
Updated: 2026-12-02

## Problem and outcome

Turn the hotel repository into a working eight-room property with a furnished 3D floor and visible guest, staff, traffic, housekeeping, supply and financial activity.

## Scope

The simulation owns its deterministic clock, guest stays, staff jobs, service tickets, stock and accounts. The renderer uses Form Foundry originals. The model author maintains the natural-faced human in Form Foundry and the cast recipes in the hotel. The integration owner connects controls, shift journal and behavior replays.

## Approach

Run a single operational state machine and interpolate motion between ticks. Use seeded, bounded replays of actual production behavior to study lounge reservations, circulation around furnishings and departures at the shuttle curb. Keep visual evidence outside Git.

## Acceptance criteria

- Follow a complete stay, checkout settlement and housekeeping turnover.
- Reconcile cash, revenue, expenses and receivables over multiple simulated days.
- Exercise meal services, bar, room delivery, laundry and replenishment with human and vehicle paths.
- Check the furnished scene, camera and management controls, the three focused studies and source-tagged catalog models.

## Implementation steps

The simulation and layout owners verify event and position invariants. The model author checks anatomy, poses and provenance. The integration owner verifies the production browser experience, obtains an independent review and delivers the final files.

## Outcome

The integration review approved functional tree `f577b6fb9d482d3bf96985c2e2ffae43c8e53360`. All 23 deterministic tests, the production build and the Chrome gate passed with 46 local assets pinned to Form Foundry `eef001e5b78282ccaa37ac0219dd761afa23aa2b`. The browser checks cover four pages, management controls, state restoration and GPU lifetime. The ledger reconciled in multi-day runs. Review rounds 0 and 1 record corrections for passengers, rendering resources and clearance around furniture. The working model uses one registered traveler per occupied room and a shared pantry unit.
