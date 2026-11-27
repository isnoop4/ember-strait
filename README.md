# ember-strait

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/isnoop4/ember-strait/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/isnoop4/ember-strait/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**Ember Strait** is a bush-flying game for the browser. You fly the Pipit, a single-engine mail plane,
over a volcanic archipelago: thread rings round the strait, drop mail sacks on three villages, race
the clock round Mount Ember, and bring a damaged aircraft home on seven litres of fuel. Every landing
is graded on sink rate, centreline and touchdown point.

![Chase view: a ring ahead of Mount Ember](screenshots/1-ring-run.jpg)

| Cockpit on short final | Mission board | Landing debrief |
| --- | --- | --- |
| ![Cockpit view](screenshots/2-short-final.jpg) | ![Mission board](screenshots/3-mission-board.jpg) | ![Debrief](screenshots/4-landing-debrief.jpg) |

## What is in it

- A real 3D world drawn with WebGL2: three islands, a smoking volcano, two airfields with slope
  lamps, villages, a lighthouse, forests, sea with shallows and surf, and three times of day with wind.
- A flight model with lift, drag, stall, flaps, crosswind, fuel burn and airframe damage.
- Four missions with different goals: a ring circuit, an air drop, a time attack and an emergency.
- Chase and cockpit views, with speed and altitude tapes, a heading tape, six round gauges, a minimap
  and a lit instrument panel.
- Landings graded from "Greaser" to "Hard", crashes that say what went wrong, medals and a logbook
  kept in the browser.
- Engine, wind and warning sounds made with WebAudio. Nothing is downloaded: no images, fonts or
  libraries, and no network.

## Controls

| Key | Action |
| --- | --- |
| W / S or Up / Down | Pitch (S or Down pulls the nose up) |
| A / D or Left / Right | Bank |
| Q / E | Rudder |
| R / F | Throttle up / down |
| G | Flaps: up, take-off, landing |
| B | Wheel brakes |
| Space | Drop a mail sack |
| C | Chase or cockpit view |
| P or Esc | Pause |
| T | Restart the mission |
| M | Sound on or off |
| H | Controls |

Drag to look around and use the wheel to zoom. On a touch screen there is a stick and buttons.

## Run it

```sh
node serve.ts          # serves game/ on port 8080 of this machine; open it in a desktop browser
MAKEFUN_OUTPUT_DIR=out node main.ts   # the hand-in: copies game/ and screenshots/, writes dossier.json
```

Needs Node.js 22.18 or later. There is nothing to install.

## How the source is laid out

- `game/index.html`, `game/style.css`: the page, its canvases and the screens' styling.
- `game/src/flightModel.js`, `airframe.js`, `landingJudge.js`: how the Pipit flies, wears and lands.
- `game/src/missions.js`, `ringCourse.js`, `mailDrop.js`: the four missions, their referee and scoring.
- `game/src/terrain.js`, `scenery.js`, `airfields.js`, `villages.js`, `environment.js`: the world.
- `game/src/gl/`: the WebGL2 renderer, shaders, mesh builder, sprite batch and the aircraft model.
- `game/src/hud/`: tapes, gauges, minimap and the cockpit panel.
- `game/src/chaseCamera.js`, `input.js`, `audio.js`, `effects.js`, `screens.js`, `logbook.js`: the rest.
- `main.ts`: the hand-in program. `serve.ts`: a small static server. `vendor/`: make.fun's dossier library.

---

<sub>Built for a bounty on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · MIT licence</sub>
