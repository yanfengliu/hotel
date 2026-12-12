# Juniper House

Juniper House is a playable, eight-room hotel simulated in Three.js. It opens at 08:10 on a breakfast shift with guests in residence, a room turnover underway, and a supplier pulling in. The hotel, its shift journal and the guest replays fill the game window and follow the same people, orders and accounts.

## Run locally

Use Node 24 and a desktop browser with WebGL 2. From the hotel checkout run `npm ci`, then `npm run dev` and open the local address printed by Vite. To serve a production build, run `npm run build` followed by `npm run preview`. The bundle includes its models and geometry, uses the system sans-serif font and can be served under a subdirectory.

## Operate the hotel

- The hotel opens edge to edge. Press **F** or use the fullscreen button beside **View** to fill the monitor. Press **H** to hide or restore the HUD. Use the bottom commands for Operations, Rooms, Finance, Journal and Studies. **4** opens Journal and **5** opens Studies. **Esc** closes the active panel.
- Click and drag with one finger to pan. Slide two fingers sideways to rotate or vertically to zoom. Right-drag to rotate and tilt, or pinch, Ctrl-scroll or use the zoom buttons to change scale. Use the arrow keys to pan. Open **View** for camera presets, zoom and map labels. Click a person for their current task. Click a room on the floor or in the register to inspect its guest, status and folio.
- Press **Space** to pause or resume. Press **1**, **2** or **3** for **1×**, **2×** or **4×** speed. You can choose a speed while paused. Select the clock to change speed, advance fifteen minutes or jump to a shift. A paused shift can still be advanced and inspected. The simulation pauses while the tab is hidden.
- Use **Operations** to dispatch a room-service ticket or order a pantry delivery. The kitchen reserves portions, the chef prepares tickets, and a server carries each meal to its guest. The bar prepares drinks. Residents charge purchases to their room. Walk-in diners pay at the end of their visit.
- Under **Operations → People and shifts**, choose a person to follow their current goal, needs and activity. Higher readings indicate a stronger need. **Past 24 hours** lists the most recent activity first. The camera follows the person while they are on the property. Off-site plans appear in the record. Departed guests stay in the list for a day.
- Follow the shuttle, guest queue, room assignment, overnight stay, checkout and return journey. Vacated rooms need linen, cleaning and inspection before the front desk can sell them again. The porter receives stock at the loading dock. Laundry returns folded sets to the linen supply.
- Use **Finance** to change the nightly quote for new bookings. Existing guests retain their quoted rate. The midnight audit posts occupied room nights, payroll and overhead. Ingredient use and spoilage affect profit, supplier payments spend cash, and folio settlement moves receivables into cash. Opening folios come from the preceding night. **Commitments and stock** shows cash after unpaid wages, bills and orders. Negative cash incurs daily overdraft interest at an illustrative annual rate of 12%.

| Service | Local hotel time |
| --- | --- |
| Breakfast | 07:00–10:00 |
| Morning café | 10:00–12:00 |
| Lunch | 12:00–14:00 |
| Afternoon tea | 14:00–17:30 |
| Dinner | 18:00–21:00 |
| Bar | 17:00–23:00 |
| Room delivery | 07:00–21:30 |

An occupied room belongs to its registered traveler throughout their stay. Business guests leave for client calls, conferences and project visits. Leisure guests take walking tours, browse the market or visit the museum. Their itineraries change on later days and adapt to short arrival evenings and checkout mornings. Guests walk through the lobby onto the town pavement, spend time off the property, and return to eat, read or settle in for the night. The Rooms panel reports each guest’s plans and expected return. Outings also appear in the shift journal.

Each occupied room represents one registered traveler. The default run uses repeatable arrivals and guest preferences, and new bookings respond to vacancy, reputation and the nightly quote. Prices are illustrative US dollars. Dated food lots are tracked by ingredient, with four units per portion. The model keeps the staff and regular drivers on daily rotas and gives the 20 neighborhood diners routines between visits.

The game advances in six-second steps. Between steps it interpolates travel along measured routes, allows room to pass and keeps contact points at handoffs. The WebGL scene covers the hotel, grounds and approach roads. Travel beyond the scene uses timed itineraries. Needs are gameplay values, and the one-time travelers' onward journeys are estimates. The simulation does not render the wider town or solve collisions between every moving object.

## Study a guest behavior

[People in motion](motion.html) compares two moments from the hotel side by side. Choose the kitchen, bar, front desk, housekeeping, a guest stay, the room-service tray handoff, or diners during the 08:13 breakfast and 18:48 dinner services. Pause and scrub the clock to inspect foot placement and hand contact, or orbit both views together.

[From delivery to breakfast](kitchen.html) follows the first guest ticket that uses the morning delivery. Seek from the signed manifest to the dry pantry, prep bench, pass and guest table. In the game, open Operations to inspect dated pantry stock and follow a resident, worker or driver. Selecting a person shows recent activities. Employees travel to their posts, cover breaks, hand over open work and accrue pay on shift. Housekeeping inspects the room before release, then washes, dries, folds and shelves its linen.

[A guest’s day](guest-day.html) follows one of the opening day’s business or leisure travelers. Jump to the departure, time in town, return or evening. The study uses the same simulation and 3D hotel as the game. The room stays booked while the guest is off the map.

[The reading lounge](study.html) isolates one hour of the same seeded simulation. Scrub between 10:40 and 11:40 to see two seats reserved on approach, occupied and released. At 11:08 Jules and Maya occupy separate sofas. At 11:23 Luca has taken Jules’s place.

[The dining route](routes.html) follows a guest from a breakfast table to her room and illustrates the separation between guest circulation and the kitchen pass. [The shuttle queue](curb.html) follows checked-out guests as they wait for a curb pickup on the second morning. Opening a study from the game preserves the current shift for the return trip in that browser tab.

## Models and verification

The game bundles 81 catalog assets. All seven staff and five guest appearances use existing PolyFork character meshes and colors on Form Foundry’s Hotel Cast rig. The apron, gown and work props follow the hotel’s service, seated and walking poses. The croissant, muffin, harbour lamp, alcove bookcase, creek bridge, stainless prep table, wire pantry rack, espresso machine and coffee grinder use the publisher’s original GLBs. The other 60 exports use 41 complete Form Foundry models and 19 components from its existing models. Room layouts, paths and service lighting place these objects around the simulation. [Hotel catalog](public/models/catalog.json)

The catalog records the Foundry revision, recipes, tags and output hashes. Each PolyFork entry also identifies its publisher, source, license, checksum and adaptations. The complete source credits ship with the game. To regenerate the models, run `npm run assets -- /absolute/path/to/3d-maker` from the hotel checkout. The bake builds the recorded Foundry revision from Git and reads the checked-in, compressed PolyFork sources. [Model credits and licenses](public/models/LICENSE.txt)

Start every hotel asset search in the PolyFork and Form Foundry catalogs, including available variations. Apply this to people, vehicles, food, furniture, planting, buildings and fixtures. Test a suitable model at play distance and in its working pose. Use existing geometry whenever it fits. For a genuine gap, record what the closest candidate lacks, study its construction from several angles, then add the needed recipe, variation or original to Form Foundry with accurate tags. Use PolyFork’s silhouettes, scale, planar color and material treatment to guide the rest of the scene. [Form Foundry model-authoring workflow](https://github.com/yanfengliu/3d-maker/blob/main/.agents/skills/author-3d-model/SKILL.md)

Run `npm test` for deterministic simulation, path, finance and catalog checks. Run `npm run build` and `npm run check:browser` to exercise the production app and the guest studies in Chrome. Set `CHROME_BIN` if Chrome is outside its standard location. Browser captures go to the ignored `output/browser/` directory.
