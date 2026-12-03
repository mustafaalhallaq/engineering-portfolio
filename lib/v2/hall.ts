/**
 * V5 exhibition hall: the furniture that turns the home gallery into one continuous
 * exhibition. Each exhibit stands on a drawn plinth with a numbered placard; a red datum
 * line runs along the floor and ties the six together, with a tick and a leader at every
 * station. All of it is staging. None of it is engineering data.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface Plinth {
  group: THREE.Group;
  setColours: (paper: THREE.Color, ink: THREE.Color, accent: THREE.Color, lit: number, haze?: number) => void;
  setHighlight: (k: number) => void;
}

const cards = new Map<string, THREE.CanvasTexture>();
function placard(num: string, name: string) {
  const key = `${num}|${name}`;
  const hit = cards.get(key); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = '#ffffff';
  g.font = '600 128px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
  g.textBaseline = 'middle';
  g.fillText(num, 24, 128);
  g.font = '500 58px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
  g.fillText(name.toUpperCase(), 250, 128);
  g.fillRect(250, 186, 520, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  cards.set(key, t);
  return t;
}

/** A plinth from the floor (y = floor) up to the exhibit's base, sized to its footprint. */
export function plinth(cx: number, cz: number, top: number, floor: number, w: number, d: number, num: string, name: string, sting = false): Plinth {
  const group = new THREE.Group();
  if (sting) {
    // a wind-tunnel style sting: the model is held on a slim mast over a low base plate
    const baseH = 0.16;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, top - floor - baseH, 20), new THREE.MeshStandardMaterial({ color: '#8b9096', metalness: 0.85, roughness: 0.32 }));
    mast.position.set(cx, floor + baseH + (top - floor - baseH) / 2, cz); mast.castShadow = true;
    group.add(mast);
    top = floor + baseH;
  }
  const h = Math.max(0.05, top - floor);
  const geo = new THREE.BoxGeometry(w, h, d);
  const body = new THREE.MeshStandardMaterial({ color: '#222', roughness: 0.82, metalness: 0 });
  const mesh = new THREE.Mesh(geo, body); mesh.position.set(cx, floor + h / 2, cz); mesh.receiveShadow = true;
  group.add(mesh);
  const edgeMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.55 });
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat); edges.position.copy(mesh.position);
  group.add(edges);
  // a slim top plate, a shade lighter, so the exhibit sits on a finished surface
  const capGeo = new THREE.BoxGeometry(w * 1.02, 0.018, d * 1.02);
  const capMat = new THREE.MeshStandardMaterial({ color: '#333', roughness: 0.6 });
  const cap = new THREE.Mesh(capGeo, capMat); cap.position.set(cx, top - 0.009, cz); cap.receiveShadow = true;
  group.add(cap);
  // placard on the front face
  const tex = placard(num, name);
  const cardMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
  const cw = Math.min(w * 0.82, 1.2), ch = cw / 4;
  const card = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), cardMat);
  card.position.set(cx - w / 2 + cw / 2 + w * 0.06, floor + Math.min(h * 0.72, h - ch * 0.7), cz + d / 2 + 0.002);
  group.add(card);
  // highlight band: a red strip along the plinth's top edge, raised when the exhibit is named
  const bandMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, toneMapped: false });
  const band = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.03), bandMat);
  band.position.set(cx, top - 0.03, cz + d / 2 + 0.003);
  group.add(band);
  let hi = 0;
  const tmp = new THREE.Color();
  return {
    group,
    setColours: (paper, ink, accent, lit, haze = 0) => {
      const dark = paper.getHSL({ h: 0, s: 0, l: 0 }).l < 0.4;
      // gallery plinths are painted a warm bone; on a dark sheet they read as lit stone
      // dark stone plinths on a dark sheet, pale card on a light one; the edges carry the drawing
      body.color.copy(paper).offsetHSL(0, 0, dark ? 0.035 + lit * 0.02 : -0.06).convertSRGBToLinear();
      capMat.color.copy(body.color).multiplyScalar(dark ? 1.6 : 1.04);
      edgeMat.color.copy(dark ? paper : ink); edgeMat.opacity = 0.4 + 0.3 * hi;
      const txt = dark ? paper : ink;
      cardMat.color.copy(txt).lerp(tmp.copy(accent), hi);
      bandMat.color.copy(accent); bandMat.opacity = hi; band.visible = hi > 0.01;
      // further down the hall the plinth recedes with its exhibit (a highlight brings it back)
      const hz = haze * (1 - hi);
      if (hz > 0) {
        tmp.copy(paper).convertSRGBToLinear();
        body.color.lerp(tmp, hz); capMat.color.lerp(tmp, hz);
        edgeMat.opacity *= 1 - hz * 0.8; cardMat.opacity = 1 - hz * 0.85;
      } else cardMat.opacity = 1;
    },
    setHighlight: (k) => { hi = k; },
  };
}

/** Suspension for an exhibit hung over the aisle, as aircraft hang in an aerospace hall. */
export function suspension(points: THREE.Vector3[], height: number): Plinth {
  const group = new THREE.Group();
  const v: THREE.Vector3[] = [];
  points.forEach((p) => { v.push(p.clone(), p.clone().add(new THREE.Vector3(0, height, 0))); });
  const mat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.5 });
  group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(v), mat));
  let hi = 0;
  return {
    group,
    // lit fades the cables: they belong to the hall, not to the wing's own chapter
    setColours: (_paper, ink, accent, lit) => { mat.color.copy(ink).lerp(accent, hi); mat.opacity = (0.35 + 0.4 * hi) * lit; group.visible = lit > 0.01; },
    setHighlight: (k) => { hi = k; },
  };
}

/** The datum line: a red construction line on the floor through every station, with ticks. */
export function datum(dir: THREE.Vector3, s0: number, s1: number, y: number, offset: number, stations: number[]) {
  const group = new THREE.Group();
  // build along +x, then turn the group onto the row direction and step it off the row
  const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false });
  // the line and its station ticks share one material, so they are one mesh and one draw
  const parts = [new THREE.PlaneGeometry(s1 - s0, 0.014).translate((s0 + s1) / 2, 0, 0), ...stations.map((x) => new THREE.PlaneGeometry(0.012, 0.34).translate(x, 0, 0))];
  const line = new THREE.Mesh(mergeGeometries(parts).rotateX(-Math.PI / 2), mat);
  parts.forEach((g) => g.dispose());
  group.add(line);
  const dashMat = new THREE.LineDashedMaterial({ dashSize: 0.22, gapSize: 0.08, transparent: true, opacity: 0.5 });
  const dash = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(s0, 0.001, -0.09), new THREE.Vector3(s1, 0.001, -0.09)]), dashMat);
  dash.computeLineDistances(); group.add(dash);
  const minor: THREE.Vector3[] = [];
  for (let x = Math.ceil(s0); x <= s1; x += 0.25) { const major = Math.abs(x - Math.round(x)) < 1e-6; minor.push(new THREE.Vector3(x, 0.001, 0), new THREE.Vector3(x, 0.001, major ? 0.1 : 0.045)); }
  const minorMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.45 });
  group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(minor), minorMat));
  group.rotation.y = Math.atan2(-dir.z, dir.x);
  // step the line off the row towards the viewer: (-dir.z, 0, dir.x) is the row's left-hand normal
  group.position.set(-dir.z * offset, y, dir.x * offset);
  return {
    group,
    setColours: (ink: THREE.Color, accent: THREE.Color, o = 1) => { mat.color.copy(accent); mat.opacity = 0.85 * o; dashMat.color.copy(accent); dashMat.opacity = 0.45 * o; minorMat.color.copy(ink); minorMat.opacity = 0.3 * o; },
  };
}
