# NoCredit World 3D

A walkable, drivable 3D world in the browser, built with three.js. Seven districts sit side by side: a hub plaza with a VFX park and a mirror pool, a suburban city, a forest trail, a racing circuit, a gallery of public-domain paintings, a furnished apartment and a sci-fi zone. Every asset is CC0 (public domain) or MIT code. No credit is required; the sources are still listed in LICENSE.md.

Open it at: https://mohdsohailbaig786-lab.github.io/nocredit-world-3d/

## Characters

Press Character in the top bar to pick who you play. There are four young-looking characters from the Kenney Animated Characters 1.2 pack (CC0):
- Skater boy (default, about 1.66 m)
- Skater girl (about 1.60 m)
- Young adventurer (about 1.72 m)
- Young man (about 1.78 m)

Honest note: these are stylized characters, not photorealistic humans. No photorealistic person model is available under CC0 in the source repos, so none was added. Each character has idle, walk, run and jump animations. The hub, forest and sci-fi zone use the same character files for their NPCs.

## Controls

Keyboard and mouse (desktop):
- W A S D or arrow keys: walk (or drive). Shift: run. Space: jump on foot, brake in a car.
- Mouse drag: look around. Mouse wheel: zoom the camera. S or down arrow reverses in a car.
- E: enter or leave the nearest car.
- Top bar: Music, Rain, Day/Night, Character, Quality (Low, Medium, High), ? for help, Credits.

Phone or tablet (touch):
- Left circle: joystick to walk. Jump, Run and Enter / Exit buttons on the right.
- Drag on the screen (outside the joystick) to look around.
- Quality starts on Low on touch screens. The first tap starts the sound. Your quality choice is remembered on this device.

The minimap in the corner shows where you are. The FPS box shows the current frame rate.

## What the picture is made of

- Physically based (PBR) standard materials with colour, normal, roughness and AO maps on the marble, asphalt, forest and brick surfaces, and standard materials on the characters and props, with soft shadows (PCF soft shadow map) that follow the player.
- Environment light from HDRI skies: a day sky and a night sky, used by all districts. There is no separate HDRI per district; each district gets its own look through fog, colour and lighting instead.
- Planar reflection: the hub pool has a mirror reflection (Medium and High only; Low uses a plain water surface).
- Distance fog that is set per district (the forest and sci-fi zone are foggier, the gallery and apartment are warmer). Night makes the fog a little denser.
- Particles: floating dust motes in the air, leaves in the forest, and fireflies at night in the hub, forest and city. Fire and smoke effects are placed around the campfire and the VFX park.
- Colour grading as the last pass: each district has its own saturation, contrast, lift and gain tints, vignette and film grain. Night is cooler and darker at the edges.
- Quality levels: Low turns off the grading and post passes, the mirror, the particles and bloom, and uses smaller shadows. Medium adds the grading and particles. High adds bloom and the full particle counts.

## Urdu (short)

Yeh ek 3D duniya hai jo browser mein chalti hai (screenshots folder mein final version ki pictures hain). Seven districts hain: hub plaza aur VFX park, suburban city, forest trail, racing circuit, paintings ki gallery, furnished apartment aur sci-fi zone. Sab assets CC0 (public domain) hain, is liye credit dene ki zaroorat nahi.
Character button se apna young character chunein (skater boy, skater girl, young adventurer, young man). Yeh stylized characters hain, photorealistic insaan CC0 mein available nahi hain.
Keyboard: WASD ya arrow keys se chalein, Shift se bhagein, Space se jump, E se gaari mein baithein ya utrein. Mouse drag se dekhein.
Phone par: left side ka joystick chalaye, right side par Jump, Run aur Enter / Exit buttons hain. Pehla tap awaaz shuru karta hai. Touch par quality khud Low par chalti hai.

## How it is built

- Plain HTML, CSS and JavaScript modules. No build step. Open index.html through any static web server.
- three.js r188 (MIT license, vendored in vendor/three) for rendering. Post-processing uses colour grading, bloom (High only) and ACES tone mapping.
- Models are glTF and GLB files. Textures are JPG and PNG. Environment lighting uses HDR panoramas from Poly Haven.
- Districts are built by functions in src/districts.js. A district loads when you come within about 110 m of its centre and unloads beyond about 220 m, one at a time, so the whole world is never in memory at once.
- src/characters.js holds the character list and loads the shared animation clips. src/fx.js has the particles. src/grade.js has the colour grading. src/audit.js counts and fixes objects that sink into the ground.
- Sound: music tracks, footsteps and interface sounds, with ambience loops per district (birds and forest in the trail, sci-fi ambience in the robot zone) and rain on demand.
- src/assets.js loads the asset manifest (assets/manifest.json) with a progress bar. src/player.js has the walker, the car and the camera. src/vfx.js has fire, smoke, explosion and rain effects.
- Quality levels change shadow size, pixel ratio, bloom, grading, particles and the mirror. The game drops one level automatically if the frame rate stays low for the first few seconds.

## World audit

src/audit.js has a check over the loaded districts. It counts objects whose base is under the ground (sunk), objects that float above it (raised), objects that overlap static colliders, and car spawns inside solid objects. The check can also move sunk objects up, but the game does not run it on every load; it runs only when asked through the test hook. Lamps, signs and framed pictures are raised on purpose, so they are only counted.

## Files

- index.html, css/style.css: page and HUD
- src/: game code (main.js, districts.js, characters.js, fx.js, grade.js, audit.js, assets.js, player.js, audio.js, vfx.js)
- assets/: all models, textures, HDRIs, sounds and paintings, plus assets/licenses/
- vendor/three/: three.js r188 build and its addons, MIT license
- USED.md: which packs and how many files are used
- NOT_USED.md: what was checked and left out, and why
- LICENSE.md: licence for each source
- screenshots/: screenshots from the headless test run (hub day and night, hub pool, character picker, districts, driving, phone layout)

## Known limits

- Frame rate on real phones and laptops has not been measured here.
- The night and day lighting are one pair of HDR skies; the sun shadow follows the player.
- Tested in a headless browser with software rendering only. The frame rate there was about 0.2 to 0.4 frames per second even at Low and a small window, so the walk and car timings in that test are rough and no real device frame rate has been measured.
- Characters are stylized, not photorealistic.
- There is no per-district HDRI; the only environment skies are one day and one night.
- Planar reflection is only on the hub mirror pool, not on the roads.
- Fog is distance fog only, not height fog.
- Some districts are dense. On older phones use Low quality.
- Car handling is simple (arcade style).
