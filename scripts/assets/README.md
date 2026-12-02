# 3D asset pipeline

How a CAD part becomes a model on the site, and the rules that decide whether it may.

## Rules

1. Original CAD is never edited or saved. SolidWorks files are opened read-only and exported to a separate folder.
2. Team CAD, competition designs and anything shared under confidence are not published until every owner has agreed. Until then they go in `public/models/private/`, which git ignores, and are only loaded by a private preview build.
3. A model that is reconstructed from published dimensions is labelled parametric. A simplified stand-in is labelled illustrative. Neither is called CAD.
4. Simulation fields are only shown when they come from the actual solver output. Nothing is generated to look like a result.

## Steps

| Step | Tool | Output |
| --- | --- | --- |
| Export | SolidWorks: File, Save As, STEP AP214 (or STL for printed parts) | `exports/<name>.step` |
| Tessellate | `python scripts/assets/step-to-glb.py in.step out.glb --tol 0.1` (OpenCASCADE through cascadio) | raw GLB in metres |
| Clean | trimesh: merge coincident vertices, drop fasteners that add nothing, split into named parts if the scene needs them | named GLB |
| Compress | `npx -y @gltf-transform/cli@4.1.1 optimize ... --compress meshopt` | GLB, typically 5 to 15 percent of the raw size |
| Load | `loadModel()` in `lib/v2/assets.ts` (GLTFLoader with the meshopt decoder, fetched only when an environment asks for it) | parts in an `Assembly` |

Large assets load on demand. The home page never downloads a GLB: its exhibits are parametric and generated in the browser.

## Simulation results

- Fluent animations (pathlines, contours) are exported from Fluent as video, then re-encoded:
  `ffmpeg -i in.mp4 -an -c:v libx264 -crf 27 -preset slow -pix_fmt yuv420p -movflags +faststart out.mp4`.
  A poster frame goes through `npm run media`.
- Mechanical APDL / Workbench mode shapes can be read from the `.rst` file with `ansys-mapdl-reader` and baked into a GLB as morph targets, one per mode. Only results that match the published report are used publicly.

## Private preview

```
NEXT_PUBLIC_PRIVATE_PREVIEW=1 npx next build
```

loads models from `public/models/private/` where a scene supports it, and falls back to the parametric model when the file is missing. The public build never sets the flag.
