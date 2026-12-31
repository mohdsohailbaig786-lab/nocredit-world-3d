# NoCredit World 3D

A walkable, drivable 3D world in the browser, built with three.js. Seven districts sit side by side: a hub plaza with a VFX park, a suburban city, a forest trail, a racing circuit, a gallery of public-domain paintings, a furnished apartment and a sci-fi robot zone. Every asset is CC0 (public domain) or MIT code, so the whole project can be reused without credit.

Open it at: https://mohdsohailbaig786-lab.github.io/nocredit-world-3d/

## Controls

Keyboard and mouse (desktop):
- W A S D or arrow keys: walk (or drive). Shift: run. Space: jump on foot, brake in a car.
- Mouse drag: look around. Mouse wheel: zoom the camera. S or down arrow reverses in a car.
- E: enter or leave the nearest car.
- Top bar: Music, Rain, Day/Night, Quality (Low, Medium, High), ? for help, Credits.

Phone or tablet (touch):
- Left circle: joystick to walk. Jump, Run and Enter / Exit buttons on the right.
- Drag on the screen (outside the joystick) to look around.
- Quality starts on Low on touch screens. The first tap starts the sound.

The minimap in the corner shows where you are. The FPS box shows the current frame rate.

## Urdu (short)

Yeh ek 3D duniya hai jo browser mein chalti hai. Seven districts hain: hub plaza aur VFX park, suburban city, forest trail, racing circuit, paintings ki gallery, furnished apartment aur sci-fi robot zone. Sab assets CC0 (public domain) hain, is liye credit dene ki zaroorat nahi.
Keyboard: WASD ya arrow keys se chalein, Shift se bhagein, Space se jump, E se gaari mein baithein ya utrein. Mouse drag se dekhein.
Phone par: left side ka joystick chalaye, right side par Jump, Run aur Enter / Exit buttons hain. Pehla tap awaaz shuru karta hai. Touch par quality khud Low par chalti hai.

## How it is built

- Plain HTML, CSS and JavaScript modules. No build step. Open index.html through any static web server.
- three.js r188 (MIT license, vendored in vendor/three) for rendering. Post-processing uses bloom and ACES tone mapping. Shadows use PCF.
- Models are glTF and GLB files. Textures are JPG and PNG. Environment lighting uses HDR panoramas from Poly Haven.
- Districts are built by functions in src/districts.js. A district loads when you come within about 110 m of its centre and unloads beyond about 220 m, one at a time, so the whole world is never in memory at once.
- Sound: music tracks, footsteps and interface sounds, with ambience loops per district (birds and forest in the trail, sci-fi ambience in the robot zone) and rain on demand.
- src/assets.js loads the asset manifest (assets/manifest.json) with a progress bar. src/player.js has the walker, the car and the camera. src/vfx.js has fire, smoke, explosion and rain effects.
- Quality levels change shadow size, bloom and the number of lights. The game drops one level automatically if the frame rate stays low for the first few seconds.

## Files

- index.html, css/style.css: page and HUD
- src/: game code (main.js, districts.js, assets.js, player.js, audio.js, vfx.js)
- assets/: all models, textures, HDRIs, sounds and paintings, plus assets/licenses/
- vendor/three/: three.js r188 build and its addons, MIT license
- USED.md: which packs and how many files are used
- NOT_USED.md: what was checked and left out, and why
- LICENSE.md: licence for each source
- screenshots/: four screenshots from a headless test run

## Known limits

- Tested in a headless browser with software rendering only, so the frame rates are low and are not what a real GPU gives.
- Some districts are dense. On older phones use Low quality.
- Car handling is simple (arcade style).
