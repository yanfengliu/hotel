# Review 0: integration

## Target

Hotel product tree `d874aec05d9d9e63ed5792a6ec8fc27135f8fa5e` against `41faf11`.

## Reviewers and coverage

Independent acceptance review of the room, staffing, supply, service, finance, entrance, personal history and replay changes. I inspected the corresponding implementation and regressions, three full-size visual captures and the existing room, location and animation callers.

## Reports

### Independent acceptance reviewer

I followed the replay’s first delivered dry case and the breakfast ticket that actually used its ingredients. Finn checked it at minute 492.4, carried it at 493.9 and deposited it at 494.5. Leo shelved it at 498.4 and picked it at 532.1. Mina physically collected the ticket at the pass at 537.1 and delivered breakfast to Felix Cole at 538.0. An independent two-day probe with seed 871 exercised changing staff coverage, seven check-ins, six checkouts and 74 served tickets. The recorded supplier liability settled to zero at all four half-day checkpoints. The staff meals, kitchen prep and table captures show individual catalog appearances, separate departments and real hands working around the furnished scene.

F0. A finished plate disappears during the server’s approach. At `src/sim-meals.js` the order transitions to `Collecting` before the walk to the pass. The static pass only displays orders in `Ready at pass` in `src/work-props.js`. The moving server receives the dish when the order changes to `Out for service`. The plate needs to stay on the counter between those transitions.

F1. A carried receiving case disappears for the shelf placement interval. The chef reaches the store and holds `stockShelves` for 0.6 minutes, during which the case remains marked `carried`. The current hand prop only covers `shelveCrate`. Give the placement interval an actual visible case.

F2. The used table setting disappears with the departing guest and reappears when picked up by the server. The table reset state correctly retains both diner dishes, while `updateDining` removes the actor’s setting as soon as the diner stops eating. Preserve a used place setting on the table or bar until the clearing worker removes it.

## Findings and disposition

The coordinator accepted F0, F1 and F2. The fixes tie a pass position to a ticket until pickup, keep the chef's case visible during shelf placement and retain each seat's setting until clearing. The next round checks all three.

## Verification

The reviewer inspected the real opening shipment, a two-day simulation with seed 871 and three visual captures. The original staged target can also be reconstructed locally by applying the retained, ignored `output/personal-lives/review-0-from-release.patch` to release `248b958`. Its SHA-256 is `a9fedf85de4eec71cbaa8f69462bab3712d98e5573b68af6793c918e95788bc4`.

## Round outcome

Three specific handoffs required repair. See [round 1](1_integration.md).
