/**
 * Studio reflection environment built from light panels, in the manner of a product
 * photography set: a dark room, one long overhead softbox, two tall strip lights either
 * side, a low kicker and a faint warm bounce card. Baked once into a PMREM cube, it gives
 * exhibits long, clean specular highlights instead of the muddy blobs of a generic room.
 * It is procedural, so it costs no download and carries no licence.
 */
import * as THREE from 'three';

function panel(w: number, h: number, intensity: number, colour = '#ffffff') {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(intensity), side: THREE.DoubleSide, toneMapped: false });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}

/** A soft-edged strip: a bright core with two dimmer skirts, so highlights have a falloff. */
function softStrip(w: number, h: number, intensity: number, colour?: string) {
  const g = new THREE.Group();
  g.add(panel(w, h, intensity, colour));
  const a = panel(w * 1.25, h * 1.6, intensity * 0.18, colour); a.position.z = -0.02; g.add(a);
  const b = panel(w * 1.6, h * 2.4, intensity * 0.05, colour); b.position.z = -0.04; g.add(b);
  return g;
}

export function studioEnvScene(): THREE.Scene {
  const s = new THREE.Scene();
  // room: very dark grey so reflections keep some body in the shadows
  const room = new THREE.Mesh(new THREE.BoxGeometry(24, 12, 24), new THREE.MeshBasicMaterial({ color: '#0d0e10', side: THREE.BackSide }));
  room.position.y = 4; s.add(room);
  // floor slightly lighter, the way a studio floor picks up spill
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshBasicMaterial({ color: '#1a1b1e' }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -1.9; s.add(floor);
  // overhead long softbox, angled slightly toward camera side
  const top = softStrip(7, 1.4, 3.2); top.rotation.x = Math.PI / 2; top.position.set(0, 7, 0.6); s.add(top);
  // tall strips either side (the long vertical highlights on curved parts)
  const left = softStrip(0.7, 6, 2.6); left.position.set(-7, 2.5, 2.5); left.lookAt(0, 0.5, 0); s.add(left);
  const right = softStrip(0.7, 6, 2.0, '#f4f7ff'); right.position.set(7, 2.5, -1.5); right.lookAt(0, 0.5, 0); s.add(right);
  // rim strip behind, gives edges a line of light
  const back = softStrip(9, 0.45, 2.4); back.position.set(0, 2.2, -9); back.lookAt(0, 1, 0); s.add(back);
  // low kicker from the front, small and dim
  const kick = softStrip(3.5, 0.35, 1.6); kick.position.set(1.5, -0.6, 8); kick.lookAt(0, 0.5, 0); s.add(kick);
  // warm bounce card, very faint
  const card = panel(4, 3, 0.35, '#ffd9b8'); card.position.set(5, 0.5, 6); card.lookAt(0, 0.5, 0); s.add(card);
  return s;
}

export function studioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pm = new THREE.PMREMGenerator(renderer);
  const scene = studioEnvScene();
  const tex = pm.fromScene(scene, 0.035).texture;
  scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); });
  pm.dispose();
  return tex;
}
