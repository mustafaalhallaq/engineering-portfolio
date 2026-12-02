/**
 * Evidence plates: the project's own report figures and solver exports, hung in the
 * scene beside the object they describe, like lit prints in a test cell. The image is
 * shown exactly as exported (no tone mapping, no grading), so the solver colours are
 * the solver's. Textures and videos load only when their exhibit comes near.
 */
import * as THREE from 'three';

export interface PlateOptions {
  /** Path under /media, without extension for images (".webp" is added). */
  src: string;
  /** Optional video under /media (full file name); plays only on high and ultra. */
  video?: string;
  aspect: number;
  width: number;
  caption: string;
}

export interface Plate {
  object: THREE.Group;
  caption: string;
  /** World position of the caption anchor (above the plate's top left corner). */
  captionAt: () => THREE.Vector3;
  load: (allowVideo: boolean) => void;
  setOpacity: (o: number, ink: THREE.Color) => void;
  setPlaying: (on: boolean) => void;
  dispose: () => void;
}

const mediaUrl = (p: string) => `${(process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/$/, '')}/media/${p}`;

export function plate(o: PlateOptions): Plate {
  const g = new THREE.Group();
  const w = o.width, h = w / o.aspect;
  const imgMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
  const img = new THREE.Mesh(new THREE.PlaneGeometry(w, h), imgMat);
  img.renderOrder = 1;
  // a thin mount and a soft glow behind it, as if the print were backlit
  const frameMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0, depthWrite: false });
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.035, h + w * 0.035), frameMat);
  frame.position.z = -0.002;
  const glowMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uO: { value: 0 }, uCol: { value: new THREE.Color('#ffffff') } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uO; uniform vec3 uCol; varying vec2 vUv; void main(){ vec2 d = abs(vUv - 0.5) * 2.0; float r = max(d.x, d.y); float a = (1.0 - smoothstep(0.55, 1.0, r)) * uO; gl_FragColor = vec4(uCol * a, a); }',
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.6, h * 1.6 + w * 0.3), glowMat);
  glow.position.z = -0.01;
  g.add(glow, frame, img);
  g.name = 'evidence-plate';

  let loaded = false, video: HTMLVideoElement | null = null, tex: THREE.Texture | null = null;
  const anchor = new THREE.Vector3();

  return {
    object: g,
    caption: o.caption,
    captionAt: () => anchor.set(-w / 2, h / 2 + w * 0.03, 0).applyMatrix4(g.matrixWorld),
    load: (allowVideo) => {
      if (loaded) return; loaded = true;
      new THREE.TextureLoader().load(mediaUrl(`${o.src}.webp`), (t) => {
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
        if (!tex) { tex = t; imgMat.map = t; imgMat.needsUpdate = true; } else t.dispose();
      });
      if (allowVideo && o.video) {
        const v = document.createElement('video');
        v.src = mediaUrl(o.video); v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
        v.addEventListener('canplay', () => {
          const vt = new THREE.VideoTexture(v); vt.colorSpace = THREE.SRGBColorSpace;
          tex?.dispose(); tex = vt; imgMat.map = vt; imgMat.needsUpdate = true;
        }, { once: true });
        video = v;
      }
    },
    setOpacity: (a, ink) => {
      g.visible = a > 0.005;
      imgMat.opacity = imgMat.map ? a : 0;
      frameMat.color.copy(ink); frameMat.opacity = a * 0.85;
      glowMat.uniforms.uO.value = a * 0.12;
    },
    setPlaying: (on) => {
      if (!video) return;
      if (on && video.paused) video.play().catch(() => undefined);
      else if (!on && !video.paused) video.pause();
    },
    dispose: () => {
      video?.pause(); if (video) { video.removeAttribute('src'); video.load(); }
      tex?.dispose(); imgMat.dispose(); frameMat.dispose(); glowMat.dispose();
      g.traverse((c) => { if (c instanceof THREE.Mesh) c.geometry.dispose(); });
    },
  };
}
