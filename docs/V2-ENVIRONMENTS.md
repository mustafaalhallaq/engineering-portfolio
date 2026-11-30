# Version 2.0: environments, home chapters and maintenance

Version 2.0 keeps the v1 content model and adds an interactive layer on top of it.
Every word a visitor reads still comes from `content/`, so the Studio (`npm run studio`)
edits both the immersive pages and the Recruiter View.

## What is where

| Piece | File |
| --- | --- |
| Home page chapters (text, which facts to show) | `content/home.json` |
| A project's 3D environment (markers, camera captions, result images) | `environment` block in `content/projects/<slug>.json` |
| Epsilon's building environment | `environment` block in `content/experience/epsilon.json` |
| Khutwa's diagram and workstreams | `components/v2/KhutwaEnvironment.tsx` |
| Recruiter View (header "Quick view" and `/recruiter/`) | `components/v2/QuickContent.tsx`, reads site, profile and projects |
| Rendering engine (pausing, adaptive resolution, context loss) | `lib/v2/stage.ts` |
| Ink look, view modes, explode, highlight | `lib/v2/ink.ts` |
| Parametric geometry (NACA, involute gears, pipes) | `lib/v2/geometry.ts` |
| Project models | `lib/v2/models.ts` |
| One file per environment | `lib/v2/scenes/*.ts` |
| Home signature assembly | `lib/v2/scenes/assembly.ts` |
| Styles | `app/v2.css` |

## The environment block

```json
"environment": {
  "scene": "aero",
  "kicker": "Environment 01 · Aerospace and computational engineering",
  "intro": "One or two sentences on what the visitor can do.",
  "basis": [
    { "kind": "parametric", "text": "What the model is generated from." },
    { "kind": "illustrative", "text": "What is only a drawing aid." },
    { "kind": "actual", "text": "Which images are real results." }
  ],
  "hotspots": { "root": { "title": "Root section", "text": "...", "evidence": "reported" } },
  "stations": { "overview": { "caption": "...", "evidence": "simulated", "figure": "morphing-uav-wing/velocity-pathlines", "figureCaption": "..." } },
  "fallback": "morphing-uav-wing/velocity-pathlines"
}
```

* `scene` is one of `aero`, `rover`, `motorsport`, `gripper`, `engine`, `bim`.
* `basis` is required. `npm run check` fails without it. It is how the site keeps
  parametric, illustrative and real results apart.
* Hotspot keys must match the anchors a scene defines (listed below). Keys without
  text are simply not shown.
* Station keys match the scene's camera views. `figure` is any media key, shown with an
  "Actual result" tag, so only use it for your own real output.

| Scene | Hotspot anchors | Camera views |
| --- | --- | --- |
| aero | root, tip, body, le, fin | overview, section, flow, structure |
| rover | j1, j2, j3, wrist, gripper | overview, side, top, wrist |
| motorsport | p1, g1, p2, g2, housing, motor | exterior, chassis, drivetrain, gearbox |
| gripper | finger, gears, mount, enclosure, servo | overview, fingers, mechanism, print |
| engine | piston, rod, crank, flywheel, valves, generator | overview, cutaway, valves, crank |
| bim | ahu, duct, water, drainage, fire, sensors, clash | overview, plant, ceiling, clash |

## Adding a new project

1. Create it in the Studio as before. Without an `environment` block the project uses the
   v1 layouts, so it works on day one and appears in the home page index automatically.
2. To give it a 3D environment, either reuse a scene that fits, or copy the closest
   file in `lib/v2/scenes/`, add its loader to `LOADERS` in `components/v2/Environment.tsx`
   and its name to `SceneName` in `lib/types.ts` and `SCENES` in `scripts/check-content.mjs`.
3. To give it a home chapter, add an entry to `content/home.json`. The 3D exhibit for a new
   chapter is added in `lib/v2/scenes/assembly.ts` (one builder call and one entry in `CHAPTERS`).

## Real CAD models

When teammates or the rover lead approve a model for release, export it from SolidWorks as
STL or glTF, compress it (`npx gltf-transform optimize in.glb out.glb --compress draco`),
then upload it in the Studio under the project. The v1 `models` section viewer shows it with
its source. Strip metadata first: open the GLB in a text viewer and check that no author
names, file paths or company names appear in the `asset` and `extras` fields.

## Rules the environments follow

* Geometry is either generated from numbers already published on the page, or labelled
  illustrative. Nothing is traced or invented to look like a team's design.
* Animations that resemble results (airflow, pressure shading, finger bending, power flow)
  are labelled illustrative in the interface, next to the real image.
* Calculated, simulated, measured and design-target values keep their evidence tags.
* No em dashes in visible text; `npm run check` enforces this for content JSON.

## Publishing

`main` deploys to https://mustafaalhallaq.github.io/engineering-portfolio/ through
`.github/workflows/pages.yml`. Version 2.0 lives on its own branch until it is approved;
merging it into `main` replaces v1 at the same address, so the link in the CV never changes.
