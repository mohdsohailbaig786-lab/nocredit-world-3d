# USED

Every file that the built world loads, grouped by pack. Counts and sizes come from assets/manifest.json (379 unique files, 72,729,168 bytes, nothing missing). The manifest lists each file once; some texture files were listed more than once in the old manifest and are now counted once.

Totals: 22 packs, 379 files, about 72.7 MB (vendor three.js build not included in this count, about 13 MB).

| Pack | Files | Size (MB) | What it is used for |
|---|---|---|---|
| Kenney Animated Characters 1.2 (CC0) | 12 | 1.1 | Young player and NPC characters: 4 body models, 4 skin textures, and the shared idle, walk, run and jump clips (models/kenney-characters) |
| Kenney Racing Kit | 145 | 1.0 | Racing circuit props: barriers, grandstand, track pieces (models/racing) |
| Poly Haven | 123 | 42.8 | Day and night HDR skies for lighting, ground, marble and asphalt texture sets, plant, rock and furniture models (1K) |
| Kenney City Kit Suburban | 21 | 1.4 | Suburban city buildings and street props (models/city) |
| Kenney Nature Kit 2.1 | 19 | 0.2 | Nature models (trees, bushes, rocks) in the forest and hub (models/nature) |
| Kenney Car Kit | 10 | 1.8 | Car models (models/cars) |
| Kenney Mini Characters 2 | 5 | 1.1 | Robot, alien and female characters in the sci-fi zone (models/chars) |
| Kenney Smoke Particles | 6 | 0.9 | Smoke sprites (vfx/smoke) |
| OGA Different Steps (CC0) | 5 | 0.1 | Footstep sounds (audio/steps) |
| OGA 5 Action Chiptunes by Juhani Junkala (CC0) | 5 | 4.3 | Background music tracks (audio/music) |
| ambientCG | 4 | 4.6 | Brick texture set Bricks030 (1K JPG, colour, normal, roughness, AO) |
| OGA Pixel Flame VFX (CC0) | 4 | 0.3 | Fire sprites (vfx/fire) |
| Mint Models | 3 | 5.2 | Vehicle models (models/mint) |
| Vuena Apartment Props | 3 | 0.6 | Apartment props (models/vuena) |
| Met Open Access (CC0) | 3 | 3.5 | Paintings in the gallery (Van Gogh) |
| Cleveland Museum of Art Open Access (CC0) | 3 | 1.7 | Paintings in the gallery and apartment (Japanese prints) |
| OGA Explosion VFX (CC0) | 2 | 0.0 | Explosion sprites (vfx/explosion) |
| Kenney Interface Sounds | 2 | 0.0 | Button and menu sounds (audio/ui) |
| OGA Water Caustics (CC0) | 1 | 0.7 | Caustics light texture (vfx/caustics.png) |
| OGA Ambient Bird Sounds (CC0) | 1 | 0.5 | Bird ambience loop (audio/amb) |
| OGA Scifi City Ambient (CC0) | 1 | 0.2 | Sci-fi ambience loop (audio/amb) |
| OGA Forest Ambience (CC0) | 1 | 0.7 | Forest ambience loop (audio/amb) |

The KayKit Adventurers model (Rogue.glb) that was used before is no longer loaded, so it was removed from the project. See NOT_USED.md.

Source and licence for every pack: see LICENSE.md. Items that were checked but left out: see NOT_USED.md.

Notes:
- Poly Haven files are 1K glTF models, 1K JPG texture sets and 1K HDR environments.
- The ambientCG set is Bricks030 at 1K JPG (colour, normal, roughness and ambient occlusion maps).
- The three.js build (vendor/three) is MIT licensed and counted separately.
- The Kenney Animated Characters skins are PNG files applied to the body models; the code applies them in src/characters.js.
