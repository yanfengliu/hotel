# Juniper House

Juniper House is a playable, eight-room hotel simulated in Three.js. It opens at 08:10 on a breakfast shift with guests in residence, a room turnover underway, and a supplier pulling in. The hotel, its shift journal and the guest replays fill the game window and follow the same people, orders and accounts.

## Run locally

Use Node 24 and a desktop browser with WebGL 2. From the hotel checkout run `npm ci`, then `npm run dev` and open the local address printed by Vite. To serve a production build, run `npm run build` followed by `npm run preview`. The bundle includes its models, fonts and geometry and can be served under a subdirectory.

## Operate the hotel

- The hotel opens edge to edge. Press **F** or use the corner fullscreen control to fill the monitor. Press **H** to hide or restore the HUD. Use the bottom commands or **1–5** for Operations, Rooms, Finance, Journal and Studies. **Esc** closes the active panel.
- Click and drag with one finger to pan. Slide two fingers sideways to rotate or vertically to zoom. Right-drag to rotate and tilt, or pinch, Ctrl-scroll or use the zoom buttons to change scale. Use the arrow keys to pan or switch to the lobby, dining room, guest wing or service area. Click a person for their current task. Click a room on the floor or in the register to inspect its guest, status and folio.
- Use Space or the clock’s pause button to pause, choose a speed from 1× to 480×, advance fifteen minutes or jump to the next occurrence of a shift. A paused shift can still be advanced and inspected. The simulation pauses while the tab is hidden.
- Use **Operations** to dispatch a room-service ticket or order a pantry delivery. The kitchen reserves portions, the chef prepares tickets, and a server carries each meal to its guest. The bar prepares drinks. Residents charge purchases to their room. Walk-in diners pay at the end of their visit.
- Follow the shuttle, guest queue, room assignment, overnight stay, checkout and return journey. Vacated rooms need linen, cleaning and inspection before the front desk can sell them again. The porter receives stock at the loading dock. Laundry returns folded sets to the linen supply.
- Use **Finance** to change the nightly quote for new bookings. Existing guests retain their quoted rate. The midnight audit posts occupied room nights, payroll and overhead. Ingredient use affects operating profit, a supplier delivery spends cash, and folio settlement moves receivables into cash. Opening folios come from the preceding night.

| Service | Local hotel time |
| --- | --- |
| Breakfast | 07:00–10:00 |
| Lunch | 12:00–14:00 |
| Dinner | 18:00–21:00 |
| Bar | 17:00–23:00 |
| Room delivery | 07:00–21:30 |

Each occupied room represents one registered traveler. The default run uses repeatable arrivals and guest preferences, and new bookings respond to vacancy and the nightly quote. Prices are illustrative US dollars. Food uses a common pantry unit and the shift roster represents staffed positions with relief.

## Study a guest behavior

[People in motion](motion.html) compares two moments from the hotel side by side. Choose the kitchen, bar, front desk, housekeeping, a guest stay, the room-service tray handoff, or diners during the 08:13 breakfast and 18:48 dinner services. Pause and scrub the clock to inspect foot placement and hand contact, or orbit both views together.

[The reading lounge](study.html) isolates one hour of the same seeded simulation. Scrub between 10:40 and 11:40 to see two seats reserved on approach, occupied and released. At 11:08 Jules and Maya occupy separate sofas. At 11:23 Luca has taken Jules’s place.

[The dining route](routes.html) follows a guest from a breakfast table to her room and illustrates the separation between guest circulation and the kitchen pass. [The shuttle queue](curb.html) follows checked-out guests as they wait for a curb pickup on the second morning. Opening a study from the game preserves the current shift for the return trip in that browser tab.

## Models and verification

[The local model manifest](public/models/catalog.json) records the exact Form Foundry source revision, search tags, recipes for the human cast, part attribution and file hashes. The hotel bundles 73 assets, including 12 staff and guest appearances of the original Form Foundry model `hospitality-person@hotel-cast`. Its square-faced cast, stepped hair and layered uniforms were built after studying PolyFork’s Bellhop, Waiter, Arriving Hotel Guest, Carving Chef and Lounge Bartender. Staff handle an original copper skillet, cocktail shaker, room-key folio and receiving ledger. Guests open a book or menu, order individual dishes, and eat or drink at their own pace. The hotel catalog includes fourteen tagged single-serving food and tableware exports with their original source components and reproducible service finishes, including the house dinner fork and individual bites. The furniture, appliances, fixtures and vehicles also come from the Form Foundry catalog. To regenerate the compressed GLBs, run `npm run assets -- /absolute/path/to/3d-maker` against a checkout containing the recorded revision. [Model license](public/models/LICENSE.txt)

When the hotel needs a new model, study the closest actual PolyFork GLB from several angles, document the construction choices, and add the resulting original to Form Foundry with its role tags before baking it into the hotel. [Form Foundry model-authoring workflow](https://github.com/yanfengliu/3d-maker/blob/main/.agents/skills/author-3d-model/SKILL.md)

Run `npm test` for deterministic simulation, path, finance and catalog checks. Run `npm run build` and `npm run check:browser` to exercise the production app and the guest studies in Chrome. Set `CHROME_BIN` if Chrome is outside its standard location. Browser captures go to the ignored `output/browser/` directory.
