# NOT_USED

What was in the source collections but is not in this world, and why.

The source collections are the CC0 repos under mohdsohailbaig786-lab (nocredit-game-assets and nocredit-game-assets-2 to -7). Between them they hold far more than one world can use. The build takes only what it places in one of the seven districts. Everything else was left out for one of the reasons below.

## Left out on purpose

- Not placed in any district. An asset that is in a source repo but not in assets/manifest.json was not loaded by any district. This is the main reason for almost everything in this list.
- Over the 50 MB single-file limit. The 4K Epping Forest and Nature Reserve Forest HDRIs (EXR) are too large for GitHub. The 2K and 1K HDRs that fit are the ones used or kept as options.
- Chosen to keep the download small. Large animated character and mech packs were not placed, so the world stays light enough to start on a phone. This is a design choice, not a licence problem.
- Duplicates of something already used. Where two items did the same job, the one that fit the district better was kept.
- Licence rule. Only CC0 or public-domain material from these repos was considered. Nothing from outside the repos was added, and no photos or video were used.

## Characters (this round)

- Photorealistic humans. None are available under CC0 in the repos, and no new download from outside the repos was made. The young characters in the world are the stylized Kenney Animated Characters 1.2 (CC0), not photos or scans.
- MakeHuman and other character generators were not used, because they are outside the CC0 repos.
- Quaternius character packs were not downloaded, because they were not in the repos and the rule is CC0 from the repos only.
- KayKit Adventurers (Rogue.glb) was used before for an NPC. The NPCs now use the Kenney characters, so the model was removed from the project. Its licence note stays in assets/licenses/ because the pack was used before.
- The Kenney Mini Characters are still used, but only for the robot, alien and female figures in the sci-fi zone.

## Source repos (what they hold, and what the build took)

- nocredit-assets-work (repo 1): 429 items. 305 texture sets (Poly Haven 103, ambientCG 202), 46 HDRIs, 78 glTF models (Poly Haven). The build takes a small part of this: the Poly Haven models, textures and day/night HDRIs listed in USED.md, plus Bricks030 from ambientCG. The rest is not used.
- nocredit-assets-work-7 (repo 7): 3738 files, 308.7 MB, all CC0. Items named below are not in the build unless USED.md says so.

## Items from the repo 7 list that are not in the build

| Item | Source | Why not used |
|---|---|---|
| Rob 8tt8 rigged robot | OpenGameArt | Not placed in a district. The robot character in the sci-fi zone is the Kenney Mini Characters robot instead. |
| Skeleton Outlaw 3D character (18 files, 16.7 MB) | OpenGameArt | Not placed in a district |
| Animated Mech Pack, March 2021 (23 files, 63.5 MB) | OpenGameArt | Too large for the budget; not placed |
| Furniture Kit (Kenney, 982 files, 9.7 MB) | OpenGameArt | The apartment uses the Vuena and Poly Haven furniture instead |
| Mechanic animated sprites (140 PNG frames) | OpenGameArt | 2D sprites; the world is all 3D |
| Cute penguin character (101 PNG frames) | OpenGameArt | 2D sprites; not placed |
| Free VFX asset pack (2,150 files, 101.3 MB) | OpenGameArt | Not placed. Too many files for the budget; the fire, smoke and explosion effects come from the smaller packs in USED.md. |
| Rain particle, seamless raindrop ripples, Swapshot rain animations | OpenGameArt | Rain uses the simpler built-in rain effect |
| Stool and Chair 02 (Poly Haven 1K) | Poly Haven | Not placed in a district |
| ambientCG Concrete034, Fabric030, Ground054, Metal032, Rock030, Wood051 | ambientCG | Not placed. Only Bricks030 (1K) is used. |
| Epping Forest 01 HDRI, 4K EXR (31.5 MB) | Poly Haven | Not placed; the day and night skies come from smaller HDRs |
| Nature Reserve Forest HDRI, 2K EXR (24.0 MB) | Poly Haven | Not placed. The 4K version is 91.9 MB and over the 50 MB limit (link only). |

Art: the Met and Cleveland paintings that are in the world are listed in USED.md. Other public-domain paintings in the repos were not placed.

## Vehicles and props from the Kenney and other packs

Some files in the Kenney Car Kit, City Kit, Racing Kit and Nature Kit were not placed in any district. They are not listed one by one here. The counts in USED.md are what the build actually loads.
