"""Figure extraction from the original report PDFs. The PDFs are only read.

Steps (needs poppler-utils for pdfimages, and Python 3 with Pillow):
  1. scripts/source/extract-images.sh <folder-with-the-report-PDFs> <images_root>
     runs `pdfimages -p -png` on each report into <images_root>/uav, rc, grip, eng.
  2. python3 -I scripts/source/extract-figures.py <images_root> public/media [--all]
     crops and converts the selected figures below to WebP (+ an 800 px variant).

By default only figures that the content in /content still references are written, so unused
material is never added to the public folder; --all writes every figure in SEL.
Existing manifest entries (for example images added through the studio) are kept.
Crops are fractions of the source image (left, top, right, bottom)."""
import sys, os, json, glob
from PIL import Image
args = [a for a in sys.argv[1:] if not a.startswith('--')]
src, out = args[0], args[1]
WRITE_ALL = '--all' in sys.argv
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CONTENT = ''.join(open(f, encoding='utf-8').read() for f in glob.glob(os.path.join(ROOT, 'content', '**', '*.json'), recursive=True))
F = None
SEL = {
 'morphing-uav-wing': [
  ('velocity-pathlines','uav/i-036-042.png',(0,0.057,0.95,1)),
  ('pressure-pathlines','uav/i-036-040.png',(0,0.057,0.95,1)),
  ('methodology','uav/i-022-006.png',F),
  ('naca4412-root','uav/i-023-008.png',F),
  ('lofted-wing','uav/i-023-010.png',F),
  ('tip-plane','uav/i-024-012.png',F),
  ('body-airfoil','uav/i-025-014.png',F),
  ('lofted-body','uav/i-026-018.png',F),
  ('uav-views','uav/i-026-020.png',F),
  ('enclosure','uav/i-028-022.png',F),
  ('mesh-global','uav/i-030-024.png',(0,0.06,1,1)),
  ('mesh-section','uav/i-030-026.png',(0,0.06,1,1)),
  ('sst-dialog','uav/i-031-028.png',F),
  ('residuals','uav/i-033-030.png',F),
  ('cd-history','uav/i-034-032.png',F),
  ('fd-history','uav/i-034-034.png',F),
  ('cl-history','uav/i-035-036.png',F),
  ('fl-history','uav/i-035-038.png',F),
  ('surface-pressure-plot','uav/i-037-044.png',F),
  ('static-deformation','uav/i-039-046.png',F),
  ('static-stress','uav/i-039-048.png',F),
  ('static-strain','uav/i-040-050.png',F),
  ('structural-error','uav/i-041-052.png',F),
  ('safety-factor','uav/i-041-054.png',F),
  ('imported-pressure','uav/i-042-056.png',F),
  ('mode-01','uav/i-044-058.png',F),('mode-02','uav/i-045-060.png',F),('mode-03','uav/i-045-062.png',F),
  ('mode-04','uav/i-046-064.png',F),('mode-05','uav/i-046-066.png',F),('mode-06','uav/i-047-068.png',F),
  ('mode-07','uav/i-061-090.png',F),('mode-08','uav/i-062-092.png',F),('mode-09','uav/i-062-094.png',F),
  ('mode-10','uav/i-063-096.png',F),
  ('buckling','uav/i-049-070.png',F),
  ('harmonic-050','uav/i-050-072.png',F),('harmonic-100','uav/i-050-074.png',F),('harmonic-150','uav/i-050-076.png',F),
  ('harmonic-200','uav/i-051-078.png',F),('harmonic-250','uav/i-051-080.png',F),('harmonic-300','uav/i-052-082.png',F),
  ('harmonic-300-deformation','uav/i-052-084.png',F),('harmonic-300-strain','uav/i-053-086.png',F),
 ],
 'rc-car': [
  ('cad-assembly','rc/i-012-024.png',F),
  ('free-body-stages','rc/i-028-057.png',F),
  ('shaft-b-layout','rc/i-032-066.png',F),
  ('shaft-b-loads','rc/i-035-073.png',F),
  ('shaft-b-shear','rc/i-035-074.png',F),('shaft-b-moment','rc/i-035-076.png',F),
  ('shaft-c-layout','rc/i-036-080.png',F),('shaft-c-loads','rc/i-038-085.png',F),
  ('shaft-c-shear','rc/i-038-086.png',F),('shaft-c-moment','rc/i-038-088.png',F),
  ('mohr-circle','rc/i-044-102.png',F),('stress-elements','rc/i-045-105.png',F),
  ('drawing-views','rc/i-057-131.png',F),('drawing-dimensions','rc/i-057-132.png',F),
  ('drawing-gearbox','rc/i-058-135.png',F),('drawing-shafts','rc/i-058-136.png',F),
  ('drawing-pinion-1','rc/i-059-139.png',F),('drawing-compound-gear','rc/i-059-140.png',F),
  ('drawing-gear-2','rc/i-060-143.png',F),
  ('prototype-on-scale','rc/i-060-144.png',F),
 ],
 'adaptive-gripper': [
  ('cad-assembly','grip/i-014-006.png',F),
  ('fingers-mechanism','grip/i-016-007.png',F),
  ('electronics-enclosure','grip/i-020-010.png',F),
  ('three-finger-concept','grip/i-028-027.png',F),
  ('full-assembly','grip/i-031-028.png',F),
  ('tpu-finger','grip/i-032-029.png',F),
  ('linkage-gears','grip/i-033-030.png',F),
  ('rotation-servo','grip/i-034-031.png',F),
  ('enclosure-internals','grip/i-035-032.png',F),
  ('snap-fit','grip/i-036-033.png',F),
  ('equations','grip/i-022-012.png',F),
  ('handle-before','grip/i-024-019.png',(0.44,0.30,0.80,0.75)),
  ('handle-after','grip/i-024-020.png',(0.44,0.30,0.80,0.75)),
  ('handle-before-props','grip/i-024-019.png',(0.12,0.27,0.41,0.86)),
  ('handle-after-props','grip/i-024-020.png',(0.12,0.27,0.41,0.86)),
  ('topology-material','grip/i-042-048.png',(0.18,0.12,0.86,0.88)),
  ('topology-fos','grip/i-042-051.png',(0.18,0.12,0.86,0.88)),
  ('topology-stress','grip/i-042-052.png',(0.18,0.12,0.86,0.88)),
  ('slicer-plate','grip/i-025-021.png',F),
  ('finger-mesh','grip/i-065-060.png',(0.253,0.183,1,0.72)),
  ('finger-deformation','grip/i-065-061.png',(0.253,0.183,1,0.72)),
  ('finger-directional','grip/i-066-063.png',(0.253,0.183,1,0.72)),
  ('finger-strain','grip/i-066-062.png',(0.253,0.183,1,0.72)),
 ],
 'compressed-air-engine': [
  ('assembly-transparent','eng/i-035-103.png',F),
  ('subassembly','eng/i-035-102.png',F),
  ('assembly-dimensions','eng/i-035-104.png',F),
  ('cylinder','eng/i-030-082.png',F),('piston','eng/i-031-085.png',F),('connecting-rod','eng/i-031-086.png',F),
  ('crank','eng/i-032-089.png',F),('camshaft','eng/i-033-092.png',F),('valve-guide','eng/i-033-093.png',F),
  ('valve','eng/i-033-094.png',F),('flywheel','eng/i-033-096.png',F),('head-support','eng/i-034-099.png',F),
  ('torque-angle-chart','eng/i-017-053.png',F),('generator','eng/i-025-071.png',F),
  ('slicer','eng/i-036-107.png',F),
  ('printed-crank','eng/i-039-119.png',F),('printed-cylinder','eng/i-039-120.png',F),('printed-flywheel','eng/i-039-121.png',F),
  ('printed-valve','eng/i-039-122.png',F),('printed-head','eng/i-039-123.png',F),('printed-rod','eng/i-039-124.png',F),
  ('printed-piston','eng/i-039-125.png',F),
 ],
}
mpath = os.path.join(out, 'manifest.json')
manifest = json.load(open(mpath)) if os.path.exists(mpath) else {}
written = 0
for slug, items in SEL.items():
    os.makedirs(os.path.join(out, slug), exist_ok=True)
    for name, path, crop in items:
        if not WRITE_ALL and f'"{slug}/{name}"' not in CONTENT:
            continue
        im = Image.open(os.path.join(src, path)).convert('RGB')
        if crop:
            w, h = im.size
            im = im.crop((int(crop[0]*w), int(crop[1]*h), int(crop[2]*w), int(crop[3]*h)))
        base = os.path.join(out, slug, name)
        im.save(base + '.webp', 'WEBP', quality=86, method=6)
        if im.width > 900:
            t = im.copy(); t.thumbnail((800, 10000)); t.save(base + '-800.webp', 'WEBP', quality=82, method=6)
        manifest[f'{slug}/{name}'] = {'w': im.width, 'h': im.height, 'source': path}
        written += 1
manifest = dict(sorted(manifest.items()))
with open(mpath, 'w') as fh:
    json.dump(manifest, fh, indent=1); fh.write('\n')
print(written, 'figures written,', len(manifest), 'in manifest')
