# Give each hotel role a working day and a personal routine

Status: active
Owner: Codex
Created: 2026-12-02
Updated: 2026-12-02

## Problem and outcome

At the start of this work a single desk actor changed names during a shift, ingredients were a number the chef could spend at the stove, and linen returned to stock when a machine timer expired. Give the people on the property a reason to move, a place to go and a consequence when they are unavailable. Show what happened when a player follows the person, vehicle, order or room.

## Scope

The playable world is an eight-room inn, its loading dock, gardens and street frontage. Track residents, walk-in diners, desk staff and relief, porters, chefs, servers, bartender, housekeeper and visiting drivers. Home, supplier depot and town destinations are off-map. Hotel work consumes simulated minutes. A person cannot be in two places or perform two jobs at once.

## Approach

- [x] Trace the original guest, ticket, delivery, linen, shift and accounting loops. Identify invisible transfers and missing people.
- [ ] **Employees and front desk.** Give each named employee a stable identity; walk to and from the post, hand over after the current job, pay actual time, cover breaks, queue arrivals when the desk cannot serve.
- [ ] **Kitchen and receiving.** Follow a supplier load to the dock, check it with the porter, carry crates into receiving, sort chilled and dry goods, fetch a dish's ingredients, prepare and plate a ticket. Reserve stock once and keep the bill and guest charge separate.
- [ ] **Dining and bar.** Put the order, named worker, guest, table or room door and actual handoff in the same chain. Make shortages, a busy pass, used tables and the server's return affect the next guest.
- [ ] **Housekeeping.** Collect fresh linen, strip the vacated room, clean its bathroom, remake and inspect the bed. Carry used sheets to the laundry; someone loads, unloads, folds and shelves them before they are available.
- [ ] **Travelers and neighbors.** Give residents short tasks around sleep, travel, meals and checkout. Give walk-in diners a purpose and a time budget; preserve companions, reservations, public routes and separate checks.
- [ ] **Drivers.** Give the hotel shuttle and supplier a driver, route and stop duties. Keep the van parked until its driver returns. Represent passing motorists by their actual journey through the visible street.
- [ ] **Observation.** Use existing catalog props where appropriate, expose each person's recent activity on selection, and make a focused, seekable study of a real shipment and a dish it supplies. Keep the resting HUD quiet.
- [ ] **Acceptance.** Test personal continuity and claims on work, stock and cash conservation, actual handoffs, occupancy and time-step independence. Exercise normal and busy days. Inspect the full game and the focused study through their real controls.

## Implementation steps

The kitchen owner handles food stock, tickets and service. The staff owner handles identities, breaks, coverage and pay. The rooms owner handles guest routines, room turnover and the laundry. The coordinator owns the world, drivers, history, inspection, the focused study and end-to-end evidence. Review the integrated revision independently.

## Acceptance criteria

An observer can name the person doing each handoff, identify where its payload came from, and see what delays the next person. A day can be advanced in small or large increments with the same results. Returning from a study preserves the player's current shift. Existing camera controls, financial reconciliations and guest outings still work.

## Outcome

Implementation in progress. The checkboxes above track verified work.
