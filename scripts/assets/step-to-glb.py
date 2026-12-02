#!/usr/bin/env python3
"""
Converts a STEP export into a compact GLB for the site. The input file is only read.

    pip install cascadio trimesh
    python scripts/assets/step-to-glb.py <input.step> <output.glb> [--scale 1] [--tol 0.1]

Then compress it (meshopt, welded, lightly simplified):

    npx -y @gltf-transform/cli@4.1.1 optimize <output.glb> <output.opt.glb> \
        --compress meshopt --simplify-ratio 0.6 --simplify-error 0.0005 --texture-compress false

STEP is tessellated with OpenCASCADE (through cascadio). --tol is the linear deflection in
the STEP's own units (millimetres from SolidWorks), so smaller is finer and heavier.
Check the printed size: the site works in metres, so pass --scale if the extents come out
in millimetres (or show a unit error in the source part). Nothing is written next to the input.
"""
import argparse
import os
import sys
import tempfile

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('input'); ap.add_argument('output')
    ap.add_argument('--scale', type=float, default=1.0)
    ap.add_argument('--tol', type=float, default=0.1)
    a = ap.parse_args()
    if os.path.abspath(a.input) == os.path.abspath(a.output):
        sys.exit('Refusing to overwrite the input.')
    import cascadio, trimesh
    with tempfile.TemporaryDirectory() as d:
        raw = os.path.join(d, 'raw.glb')
        cascadio.step_to_glb(a.input, raw, tol_linear=a.tol, tol_angular=0.3)
        scene = trimesh.load(raw)
        scene.apply_scale(a.scale)
        scene.export(a.output)
    print('Wrote', a.output, 'extents', [round(float(v), 4) for v in scene.extents])

if __name__ == '__main__':
    main()
