# Money Town: rounded 3D remake (handoff)

Decided 2026-10-30. Read this, `AGENTS.md` (Money Town rules) and the mockup before writing code.

## The decision

The user wants Money Town redrawn in the **detailed, rounded 3D style of the Pokémon 3DS remakes** (Omega Ruby / Alpha Sapphire feel): chunky toy-like buildings with soft edges, tiled roofs, framed windows, stone foundations, props. They chose it after comparing:

- the current look (Emerald theme built from plain unit boxes) — "way different from what I was imagining";
- a 2D GBA-style pixel map — not chosen;
- a rough rounded-3D sketch, then a **detailed** rounded-3D gallery — **chosen**: "I like this design better".

Approved mockup (the target look): `docs/mockups/money-town-buildings.html` — also published at https://claude.ai/artifact/UgDzv94S3xkRddqHg7muRP. Open the HTML through any static server to see it; it loads three r128 from a CDN. Its building code is the starting point, not throwaway: the helpers (`rbox`, `roof`, `walls`, `stoneFace`, `win`, `door`, `slidingDoors`, `textSign`, `emblem`, `tree`, `bush`, `fence`, `lampPost`, `bench`, `car`, `awning`, …) and the ten building functions port across.

## What each lot becomes (from the mockup)

| Today's lot | Remake |
|---|---|
| Home, tier 1 (₱0–10k) | **Hut** — plank shack, weathered tiled roof, woodpile, barrels, crates |
| Home, tier 2 (₱10k–50k) | **Cottage** — timber frame, red tiled roof, chimney, porch canopy, shutters + flower boxes, picket fence and gate |
| Home, tier 3 (₱50k–250k) | **Player's house** — two storeys, slate-blue roof, shutters, door canopy, red mailbox |
| Home, tier 4 (₱250k–1M) | **Rival's villa** — terracotta roof, garage wing with roller door, car, balcony, hedges, lamp post |
| Home, tier 5 (₱1M+) | **Champion's mansion** — central block + two wings, columns and pediment, gold doors, fountain, topiary |
| Health spending | **Pokémon Center** — red tiled roof, big Poké Ball emblem, glass sliding doors, red band and "POKéMON CENTER" sign, benches, planters |
| Unmatched spending | **Poké Mart** — blue tiled roof, "MART" sign, blue/red striped awning, display window, fruit crates |
| Food | **Café** — striped awning, outdoor tables and umbrellas, chalkboard |
| Town hall (net worth) | **Gym** — stone walls, double doors, "GYM" sign, Poké Ball statues on pedestals, banners, flagpole |
| Salary | **Devon Corp. tower** — stone floor bands, window grid, glass entrance, canopy, gold-trimmed cornice, antenna |

Not in the mockup yet, still needed: Tent (home in debt), the other themes (Bike Shop, Ferry terminal, Condominiums, Department Store, Game Corner, Trainers' School, Gift shop, Bank, Warehouse, Food truck, Workshop), PITC Payroll office, land plot stages (survey → fence → foundation → walls → roof → house), vacant "For sale/lease" lots, streets/verges/tree walls, and the walkers. Build them in the same style.

## What must NOT change

Everything in `AGENTS.md` → "Money Town rules" about behaviour stays: data from `buildWorld()` (house tier by balance, theme by category, √-scaled sizes, fixed time-lapse roster), money flows and routes, walker allocation and meaning (income blue, spending red, transfers = Poké Ball, payroll queue with "!"), tap-to-select and tap-vs-drag, selection dimming, privacy mode in painted signs, day/night with glowing windows, time-lapse with no pop-up grow, three.js only on that page (dynamic import, `ssr: false`), and the standard app HUD/font (**no pixel font, no game-menu styling** — the user found it hard to read).

## The one rule that changes

`AGENTS.md` says the town is "unit boxes — no sprites or model files" with three instanced box meshes. The remake replaces **unit boxes** with **procedurally built rounded geometry** (extrudes with bevels, cylinders, spheres, instanced roof tiles, canvas-text signs). Still **no downloaded model files** — everything is generated in code, so the town still loads instantly and stays driven by the data. Update that section of `AGENTS.md` when the remake lands.

## Technical notes for the build

- **Draw calls.** The mockup uses one mesh per part (hundreds per building) — fine for one building, far too many for a town of ~30 lots on the user's phone (Samsung, Samsung Internet). Merge each lot's parts into one geometry with vertex colours (`BufferGeometryUtils.mergeGeometries` in three 0.186), keep roof tiles as one `InstancedMesh` for the whole town, and aim for a few dozen draw calls total. Cache merged geometry per (theme/tier, size) so the time-lapse doesn't rebuild per month.
- **Picking.** With one mesh per lot, the tap resolves via the mesh's `userData.building`; keep the 6px tap-vs-drag rule and the lot plate being pickable.
- **Selection / hover dim** must not add meshes: lerp toward white via a uniform or a per-vertex/instance attribute.
- **three version.** The app runs three 0.186 with colour management and `flat` (no tone mapping); the mockup ran r128 without colour management. Expect to retune light intensities and colours. Keep one 1024² shadow map, `dpr [1, 1.5]`, `frameloop="demand"`.
- **Where the code lives.** `buildWorld()` is plain data today and emits `blocks`. Options: (a) keep `buildWorld` for layout/data and move geometry building into a client-side kit (e.g. `src/components/world/kit/`), or (b) keep emitting data and have the scene build from it. Prefer (a) — data stays in `world.ts`, geometry in the kit — and say so in `AGENTS.md`.
- **Finders Keepers shares code.** `src/lib/finders-keepers.ts` imports helpers and colours from `src/lib/world.ts`, and both scenes use `town-material.tsx`. Changing or removing those breaks Finders Keepers — keep them working (or move Finders Keepers onto the new kit deliberately).
- **Signs.** The mockup paints sign text onto per-sign canvases; the app's `SignMesh` already batches all sign text into one atlas and handles privacy and night — keep that system and restyle it.
- **Walkers.** Restyle the townsfolk to the mockup's look (round head, capsule body, swinging legs), still one instanced mesh with fixed slots per walker.

## Suggested order

1. Branch from `origin/main`. Commit this doc and the mockup with the first change.
2. Port the kit into the app (three 0.186, TypeScript), render one building on its lot in the existing scene, check colours/lighting.
3. Do the five house tiers and the Gym, merged per lot; measure draw calls and FPS.
4. Shops and workplaces (all themes), payroll office, land stages, vacant lots, Tent.
5. Terrain: streets, verges, fences, tree walls, flowers.
6. Walkers, signs, night glow, selection dim, time-lapse.
7. Phone check, `AGENTS.md` update, PR link.

## Working with this user

- Git: Claude creates the branch, commits and pushes, then gives the `.../pull/new/<branch>` link; the user opens the PR and merges. Don't run `gh pr create`. After they say it's merged: fetch, `git checkout main`, `git merge --ff-only origin/main`, `git branch -d <branch>`.
- Only one dev server against the repo at a time (`.next` corruption). Ask before starting one if theirs may be running.
- Show progress visually (screenshots) — this is a look-and-feel project and the user decides by seeing it.
