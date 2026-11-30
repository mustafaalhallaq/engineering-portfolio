'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface ModelProps {
  /** URL of an .stl, .glb or .gltf file exported from the original CAD */
  src: string;
  title: string;
  caption: string;
  source?: string;
  poster?: { src: string; width: number; height: number };
  /** Units the file was exported in. STL has no units of its own. */
  units: 'mm' | 'm' | 'in';
  sizeBytes?: number;
  downloadable?: boolean;
  num: string;
}

type View = 'iso' | 'front' | 'top' | 'side';

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function ModelViewer(p: ModelProps) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ view: (v: View) => void; wire: (on: boolean) => void; dispose: () => void; orbit: (dx: number, dy: number) => void; zoom: (f: number) => void } | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error' | 'nowebgl'>('idle');
  const [progress, setProgress] = useState(0);
  const [dims, setDims] = useState<[number, number, number] | null>(null);
  const [tris, setTris] = useState(0);
  const [wire, setWire] = useState(false);

  const load = useCallback(async () => {
    const el = host.current; if (!el) return;
    const probe = document.createElement('canvas');
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) { setState('nowebgl'); return; }
    setState('loading');
    try {
      const THREE = await import('three');
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
      const ext = p.src.split('?')[0].split('.').pop()!.toLowerCase();
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const css = getComputedStyle(document.documentElement);
      const bg = new THREE.Color(css.getPropertyValue('--paper-2').trim() || '#e8e6df');

      const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(el.clientWidth, el.clientHeight);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      el.appendChild(renderer.domElement);
      renderer.domElement.setAttribute('aria-hidden', 'true');

      const scene = new THREE.Scene();
      scene.background = bg;
      scene.add(new THREE.HemisphereLight(0xffffff, 0x50606d, 1.2));
      const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(1, 1.4, 1.2); scene.add(key);
      const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(-1, -0.4, -0.8); scene.add(fill);
      const camera = new THREE.PerspectiveCamera(35, el.clientWidth / el.clientHeight, 0.001, 1e6);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !reduced;

      const onProgress = (e: ProgressEvent) => { if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100)); };
      let object: any;
      if (ext === 'stl') {
        const { STLLoader } = await import('three/examples/jsm/loaders/STLLoader.js');
        const geom = await new STLLoader().loadAsync(p.src, onProgress);
        geom.computeVertexNormals();
        const mat = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 0.15, roughness: 0.55, flatShading: false });
        object = new THREE.Mesh(geom, mat);
        // CAD exports are usually Z-up; three.js is Y-up.
        object.rotation.x = -Math.PI / 2;
      } else if (ext === 'glb' || ext === 'gltf') {
        const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
        const gltf = await new GLTFLoader().loadAsync(p.src, onProgress);
        object = gltf.scene;
      } else throw new Error(`Unsupported model format .${ext}`);
      scene.add(object);

      // Edges make CAD geometry read like a drawing rather than a game asset.
      const edgeMat = new THREE.LineBasicMaterial({ color: 0x17181a, transparent: true, opacity: 0.35 });
      const edgeLines: any[] = [];
      let count = 0;
      object.updateMatrixWorld(true);
      object.traverse((o: any) => {
        if (!o.isMesh) return;
        const g = o.geometry; count += (g.index ? g.index.count : g.attributes.position.count) / 3;
        if (count < 400000) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), edgeMat); o.add(e); edgeLines.push(e); }
      });
      setTris(Math.round(count));

      const box = new THREE.Box3().setFromObject(object);
      const size = box.getSize(new THREE.Vector3());
      const centre = box.getCenter(new THREE.Vector3());
      object.position.sub(centre);
      setDims([size.x, size.z, size.y]); // report as X by Y by Z in CAD orientation
      const radius = size.length() / 2 || 1;
      camera.near = radius / 100; camera.far = radius * 100; camera.updateProjectionMatrix();
      const dist = radius / Math.sin((camera.fov * Math.PI) / 360) * 1.05;
      const views: Record<View, [number, number, number]> = { iso: [1, 0.8, 1], front: [0, 0, 1], top: [0, 1, 0.0001], side: [1, 0, 0] };
      const setView = (v: View) => { const d = new THREE.Vector3(...views[v]).normalize().multiplyScalar(dist); camera.position.copy(d); controls.target.set(0, 0, 0); controls.update(); };
      setView('iso');

      let raf = 0; let alive = true;
      const tick = () => { if (!alive) return; controls.update(); renderer.render(scene, camera); raf = requestAnimationFrame(tick); };
      tick();
      const ro = new ResizeObserver(() => { renderer.setSize(el.clientWidth, el.clientHeight); camera.aspect = el.clientWidth / el.clientHeight; camera.updateProjectionMatrix(); });
      ro.observe(el);

      api.current = {
        view: setView,
        wire: (on) => object.traverse((o: any) => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m: any) => { m.wireframe = on; }); } }),
        orbit: (dx, dy) => { const off = camera.position.clone().sub(controls.target); const s = new THREE.Spherical().setFromVector3(off); s.theta += dx; s.phi = Math.min(Math.PI - 0.05, Math.max(0.05, s.phi + dy)); camera.position.setFromSpherical(s).add(controls.target); controls.update(); },
        zoom: (f) => { camera.position.sub(controls.target).multiplyScalar(f).add(controls.target); controls.update(); },
        dispose: () => {
          alive = false; cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
          scene.traverse((o: any) => { o.geometry?.dispose?.(); const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; ms.forEach((m: any) => m.dispose?.()); });
          edgeLines.length = 0; renderer.dispose(); renderer.domElement.remove();
        },
      };
      setState('ready');
    } catch (e) {
      console.warn('Model viewer:', e);
      setState('error');
    }
  }, [p.src]);

  useEffect(() => () => api.current?.dispose(), []);
  useEffect(() => { api.current?.wire(wire); }, [wire]);

  const onKey = (e: React.KeyboardEvent) => {
    const a = api.current; if (!a) return;
    const k: Record<string, () => void> = {
      ArrowLeft: () => a.orbit(-0.15, 0), ArrowRight: () => a.orbit(0.15, 0), ArrowUp: () => a.orbit(0, -0.12), ArrowDown: () => a.orbit(0, 0.12),
      '+': () => a.zoom(0.85), '=': () => a.zoom(0.85), '-': () => a.zoom(1.18), '0': () => a.view('iso'),
    };
    if (k[e.key]) { e.preventDefault(); k[e.key](); }
  };
  const mb = !p.sizeBytes ? '' : p.sizeBytes < 1048576 ? `${Math.max(1, Math.round(p.sizeBytes / 1024))} KB` : `${(p.sizeBytes / 1048576).toFixed(p.sizeBytes > 1048576 * 10 ? 0 : 1)} MB`;
  const fmt = (n: number) => (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2));

  return (
    <figure className="widget-interactive frame m-0">
      <div className="relative border border-line bg-paper-2">
        <div ref={host} tabIndex={state === 'ready' ? 0 : -1} onKeyDown={onKey}
          role={state === 'ready' ? 'application' : undefined}
          aria-label={state === 'ready' ? `3D model of ${p.title}. Drag or use the arrow keys to rotate, plus and minus to zoom, 0 to reset.` : undefined}
          className="relative aspect-[4/3] w-full cursor-grab overflow-hidden active:cursor-grabbing sm:aspect-[16/9]">
          {state !== 'ready' && p.poster && (
            <img src={p.poster.src} width={p.poster.width} height={p.poster.height} alt="" loading="lazy" className="absolute inset-0 h-full w-full bg-white object-contain p-2" />
          )}
          {state !== 'ready' && (
            <div className="absolute inset-0 flex items-end justify-start p-4">
              {state === 'idle' && <button type="button" onClick={load} className="btn">View in 3D{mb && <span className="mono opacity-70">{mb}</span>}</button>}
              {state === 'loading' && <p className="mono m-0 bg-paper px-3 py-2" role="status">Loading model{progress ? ` ${progress} %` : ''}</p>}
              {state === 'error' && <p className="m-0 bg-paper px-3 py-2 text-sm" role="alert">The model could not be loaded.</p>}
              {state === 'nowebgl' && <p className="m-0 bg-paper px-3 py-2 text-sm" role="alert">This browser cannot show 3D graphics (WebGL is off or unsupported).</p>}
            </div>
          )}
        </div>
        {state === 'ready' && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line px-3 py-2">
            <div role="group" aria-label="Standard views" className="flex flex-wrap gap-1">
              {(['iso', 'front', 'top', 'side'] as View[]).map((v) => (
                <button key={v} type="button" onClick={() => api.current?.view(v)} className="mono border border-line px-2.5 py-1 capitalize hover:border-ink">{v === 'iso' ? 'Isometric' : v}</button>
              ))}
            </div>
            <button type="button" aria-pressed={wire} onClick={() => setWire((w) => !w)}
              className={`mono border px-2.5 py-1 ${wire ? 'border-accent text-accent' : 'border-line hover:border-ink'}`}>Wireframe</button>
            {dims && <span className="mono ml-auto text-muted">Envelope {fmt(dims[0])} × {fmt(dims[1])} × {fmt(dims[2])} {p.units} · {tris.toLocaleString('en-GB')} triangles</span>}
          </div>
        )}
      </div>
      <figcaption className="mt-2 text-[0.9rem] leading-snug">
        <span className="figure-num mr-2">Model {p.num}</span>
        <span className="text-ink-2">{p.caption}</span>
        {p.source && <span className="muted"> {p.source}.</span>}
        {p.downloadable && <> <a href={p.src} download className="link-arrow ml-1">Download model</a></>}
        <span className="sr-only"> Mesh exported from the original CAD; tessellation can soften curved faces.</span>
      </figcaption>
    </figure>
  );
}
