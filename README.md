# Controlled Burn

A 3D action game demo with fire powers, played in the browser. You fight waves of Wardens in a rain-soaked city square: fly on fire jets, glide on burning wings, step through fire, run up walls and chain melee combos. Fire and smoke are simulated live in 3D, his jacket and hair move with him by physics, and every sound is made from real recordings.

## Play it

First read [what is missing here](#not-in-this-repository): this copy lacks a few files the game needs.

You need [Node.js](https://nodejs.org) 20 or newer. Nothing has to be installed first.

```
npm start
```

Then open http://localhost:8080 in a current desktop browser. It is checked in Chromium, which Chrome and Edge are built on. The page loads three.js and its fonts from the internet, so you need to be online. A keyboard and mouse or a controller both work, and every control can be changed under Controls.

## What is where

| Folder | What it holds |
| --- | --- |
| `game/` | The whole game. Any web server can host this folder as it is; there is no build step. |
| `game/js/` | The code, listed below. |
| `game/assets/` | Finished textures, models and sounds. |
| `tools/` | Scripts that make those assets. |
| `sources/` | The original models, scans and recordings the tools start from. |
| `test/` | Automatic checks and picture tools. |

| File in `game/js/` | What it does |
| --- | --- |
| `main.js` | Starts the game, runs the main loop, waves, tutorial, menus and on-screen display |
| `player.js`, `moves.js` | The hero: moving, melee combos, fire powers, wings, slide, Cinder Step |
| `enemies.js` | The Wardens and how they fight |
| `skills.js` | The skill tree and saving |
| `input.js`, `controls.js` | Keyboard, mouse and controllers; the Controls page and setting up a controller by hand |
| `world.js` | The city, physics, crates and barrels |
| `core.js` | Drawing, light, camera and timing |
| `volume.js`, `fx.js` | Simulated fire and smoke; sparks, embers, scorch marks |
| `hero.js`, `hair.js`, `anim.js` | The hero's body, clothes, skin and hair; animation |
| `audio.js` | Sound: where it comes from, walls in the way, echoes, slow motion, and the score |
| `ui.js` | Burning paper and flaming letters |

## Check that it still works

```
npm install
npx playwright install chromium     # once, a browser for the checks
npm test
```

This plays the game with made-up keyboards and controllers and takes about five minutes. `npm test keys pad` runs only those two. Results, pictures and recordings go to `test/out/`.

- `node test/ui.cjs title,opts 1600x900` takes pictures of screens.
- `node test/shots.cjs flame glide` takes pictures of powers.
- `node test/sound.cjs fight 30` records what the game plays; `python3 test/hear.py fight` then measures it.

## Remake the assets

Only needed if you want to change a texture, a sound or the hero. Every tool gives the same files each time it runs, except the hero's: his jacket and trousers are draped by simulation, so the folds and the texture layout come out slightly different. You need Python 3.13 (this version of Blender's module works with no other) with `pip install -r requirements.txt`, and ffmpeg for sound.

| Command | Makes |
| --- | --- |
| `python3 tools/scans.py` | Asphalt, concrete, brick and wood |
| `python3 tools/textures.py` | Metal, lit windows and the noise map |
| `python3 tools/paper.py`, `python3 tools/letters.py` | Burnt paper and burning letters for the menus |
| `python3 tools/fluid.py burst` (or `flame`, `smoke`) | Simulated fire and smoke pictures |
| `node tools/bake.mjs` | Idle, walk and run animations |
| `python3 tools/soldier.py` | The Wardens' model |
| `tools/hero/build.sh` | The hero: clothes, head, hair and textures (uses Blender as a Python module) |
| `tools/audio/build.sh` | All sounds and the score (downloads about 430 MB of orchestra recordings the first time) |

## Not in this repository

Ten files are left out because they come from sample characters that were not cleared for passing on as files: the hero's body (`game/assets/hero.glb` and the three `game/assets/hero/hands_*.webp` pictures), the Wardens' model (`game/assets/soldier.glb`), the animations (`game/assets/clips.json`) and the originals behind them in `sources/models/`. **Without them the game in this folder does not start.** The next version replaces them with characters and movements that are free to share. [CREDITS.md](CREDITS.md) lists what came from where.
