# Review 2: integration

## Target

Hotel product tree `f4542c236f333e238195076eb168c33c8d4e473f`, released as `28deaf8`.

## Reviewers and coverage

Independent review of source and output bytes, role tags and credits, garment colors, contact poses, suite support, browser coverage and comparison captures.

## Reports

### Independent reviewer

Reviewed hotel tree `f4542c236f333e238195076eb168c33c8d4e473f` against `6e1fb5e0f442ae51c35d8b0fb3e9a390319abe95`. The working product files matched that exact tree. No blocking findings.

I independently compared the manifest with the 3,815-item PolyFork snapshot. All 17 adopted source IDs, titles, standard GLB URLs and asset pages resolve in that snapshot. All 77 output checksums and byte lengths match disk. The five static GLBs match the stored publisher bytes after decompression. The seven staff and five guest models have distinct publisher identities, human tags, source checksums, adaptation credit and a named hotel motion rig. The remaining entries comprise 41 whole Foundry assets and 19 Foundry components. The source-to-game pose adaptation retains painted garment facets, and the documented exceptions correspond to changes in the bake.

I inspected the matched cast comparison, the additional seven publisher characters in work or seated poses, and the curb and suite comparison. The replacement faces, jackets, hair, aprons, epaulettes, gown and boots visibly read as their named publisher models. The installed lantern and visibly different bookcases fit their respective settings. The hotel guidance covers existing variations, catalogs, source study and assessing models in context across the scenery as well as the cast.

I independently ran 26 catalog, scenery, wardrobe, physical interaction, dining and suite checks. All passed. A separate probe exercised every guest through room changes, returning to the same cached pillow fit after translating and rotating the scene parent. All 3,039 sampled head and torso vertex positions were finite, with a maximum repeated-fit deviation of 0.000000107 m. The production CI matrix preserves the camera and management assertions together with the unsharded local command. The owner is running the complete browser release gate separately.

The only documentation finding was an overstated requirement to prebuild the Foundry checkout. The reviewed README now describes the bake building the recorded Git revision itself. No intermediate captures appear in the release tree.

## Findings and disposition

The README now describes how the baker builds the pinned source. The release was approved.

## Verification

58 tests passed, as did the unsharded production browser gate and an independent portable bake reproducing all 79 files.

## Round outcome

The source catalog and hotel integration meet the direct reuse and visual requirements.
