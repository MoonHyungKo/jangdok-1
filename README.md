# JANGDOK-1 · The Rooftop Keeper

**▶ Live demo: https://moonhyungko.github.io/jangdok-1/**

An interactive, real-time simulation of a one-armed service robot that tends six *onggi*
(fermentation jars) on the rooftop of a Korean house — one winter day, from dawn to night.

> *Fermentation is waiting, and waiting is care.*

This is the working prototype submitted to the **Z-Axis Awards — Robotics track**
("Physical or simulated, it has to work"). Everything on this page runs in the browser with
no build step and no server: the geometry was modelled with **Meshy 6 Lite** (free plan,
untextured), and materials, rigging, inverse kinematics, the behaviour state machine,
weather, lighting and the telemetry UI are authored in **Three.js**.

---

## What it is

A rooftop *jangdokdae* at golden-hour winter: a tiled parapet, a stair house, a wooden
platform, mossy concrete, and six onggi jars. A single robotic arm on a wheeled base works
the terrace:

- **Rain sensor on the forehead, temperature/humidity probe and a ladle in the gripper.**
- When rain or snow starts, the robot walks to each open jar and closes its lid.
- At midday sun it opens the lids to let light and air in; after 17:00 it closes them all.
- Every so often it lifts a lid, dips the ladle and stirs the fermenting paste.
- The bottom panel is a real instrument panel: rainfall (mm/h), humidity, sunlight (klx),
  air temperature, open-lid count, per-jar ripening day, five servo axis angles in degrees,
  and a timestamped action log.

The visitor can scrub the day, switch the weather, take manual control, stir a jar, or
switch on **Auto** and simply watch the robot decide.

## Controls

| Control | Effect |
|---|---|
| Time slider (05:00 – 22:00) | Sun height, sky colour, temperature, humidity and light move together |
| Clear / Cloudy / Rain / Snow | Weather transition; rain and snow make Auto mode close every open lid |
| Auto / Manual | Auto: the robot decides on its own. Manual: the visitor commands it |
| Stir | Pick an open jar and stir it with the ladle |
| Hero / Jar / Arm / Wide | Camera presets with smooth transitions |
| Speed ×1 / ×2 / ×4 / Pause | Simulation time scale |
| Click / tap a jar | Open or close that jar's lid |
| Drag, wheel / pinch | Free orbit and zoom (OrbitControls) |
| EN / 한국어 (top right) | Switch the interface language — Korean is the default for Korean browsers, English otherwise |

## How it works

**Scene** (`js/scene.js`, `js/weather.js`, `js/jars.js`)
Procedurally generated terrace: stone courses, tiled stair house, parapet, water tank,
city skyline, fog, a single low winter sun with long shadows, rain/snow particle systems,
and steam rising from open jars. The six jars are one mesh instanced six times; only the
lid transform, the stirring, and the ripening counter are per-instance.

**Robot** (`js/robot.js`)
A 6-axis arm (base yaw, shoulder, elbow, wrist, grip) on a differential-drive base, with a
magnetic gripper. A two-link analytic IK solver tracks the lid handle and the jar mouth;
a state machine runs `approach → descend → grip → lift → place beside → return`.
Rotation-rectangle (OBB) colliders keep the robot from walking through the bench and the
water basin.

**Autonomy** (`js/main.js`)
A supervisor reads rain, sunlight, hour and the number of open lids and queues jobs:
rain first (close), 08–16 h clear (open), after 17:00 (close all), and a stir every 1.15
simulated hours. Its decisions are written to the action log, so the reasoning is visible.

**Rendering budget**
Static files only, Three.js r160 vendored locally (works offline). Around 386 k triangles
and ~65 draw calls at 1600×900; the source meshes are decimated on load by vertex
clustering (`js/assets.js`) to 1/3 – 1/5 of their original triangle count.

**Language**
Every label, jar name, status, log line and caption exists in Korean and English
(`js/i18n.js`). A Korean browser starts in Korean and everything else in English; the chip
in the top-right corner switches at any time.

**Verified against the live URL**
The deployed site was checked in a headless browser at 1600×900, 834×1112 and 390×844:
every script, GLB and the favicon return HTTP 200, zero console or runtime errors, and each
control was exercised programmatically — time scrub, four weather states, auto/manual,
speed cycle, lid open/close, stirring, four camera presets, panel collapse, bench collision,
and the autonomy rule that closes open lids when rain starts.

## The AI pipeline (this is the point of the piece)

| Stage | What happened |
|---|---|
| 1. Concept art | Original SUNBURST VISUAL concept sheets — robot body, arm link, gripper, onggi jar, lid, bench, water basin — one clean sheet per prop |
| 2. Image-to-3D | Each sheet into **Meshy 6 Lite** (10 credits, untextured — the only kind the free plan can download) |
| 3. GLB | 6 downloads (the 7th model, a water basin, was generated but not downloadable: the monthly free download quota was exhausted at 10/10 and resets 2027-01-01) |
| 4. Direction | All of the craft a judge can feel is authored by hand: decimation, matte clay/ceramic materials with procedural grain, flat shading, the light, the arm hierarchy and IK, the state machine, the weather, the UI |

| File | Meshy model | Source tris | After decimation | Used as |
|---|---|---:|---:|---|
| `assets/robot.glb` | Rover Pod | 202,412 | 35,612 | robot body |
| `assets/arm-link.glb` | Mint Copper Capsule | 139,462 | 7,048 | 3 instances building the arm |
| `assets/gripper.glb` | Mint Copper Mechanical Claw | 377,550 | 15,176 | magnetic gripper + probe |
| `assets/jar.glb` | Rustic Clay Jar | 111,614 | 38,918 | 6 instances |
| `assets/lid.glb` | Black Ceramic Pot Lid | 54,364 | 7,110 | 6 instances |
| `assets/bench.glb` | Rustic Slatted Wooden Table | 71,152 | 40,066 | rooftop prop, OBB collider |

The water basin is still a procedural mesh; `js/main.js` (`MANIFEST`) is wired to swap in
`assets/water-jar.glb` as soon as that download is available.

Process screenshots (concept sheet → Meshy input → Meshy model → workspace → in-scene
result) are in [`docs/process/`](docs/process/).

## Run it locally

```sh
git clone https://github.com/MoonHyungKo/jangdok-1.git
cd jangdok-1
python3 -m http.server 8848
# http://127.0.0.1:8848/
```

`file://` will not work: ES modules and GLB loading need an HTTP origin. There is no build
step and no network dependency — Three.js r160 lives in `vendor/`.

## File structure

```
index.html  styles.css  .nojekyll  favicon.svg
js/        config.js  main.js  scene.js  weather.js  jars.js  robot.js  hud.js  assets.js  util.js  i18n.js
vendor/    three.module.js  GLTFLoader.js  OrbitControls.js  BufferGeometryUtils.js
assets/    robot.glb  arm-link.glb  gripper.glb  jar.glb  lid.glb  bench.glb
docs/      process/ (concept → Meshy → result screenshots)
```

## Attribution and licences

- 3D models: generated in Meshy 6 Lite (free plan) from original concept art.
  **Model created with Meshy – CC BY 4.0 License.**
- Code (HTML, CSS, JavaScript): MIT — see [LICENSE](LICENSE).
- Three.js r160: MIT. GLTFLoader, OrbitControls and BufferGeometryUtils: MIT, Three.js authors.
- MoonHyung Ko / SUNBURST VISUAL — concept, direction, implementation.

The attribution line "Model created with Meshy – CC BY 4.0 License" is also shown in the
bottom-right corner of the demo itself.
