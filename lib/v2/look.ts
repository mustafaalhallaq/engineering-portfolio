/**
 * V3 look: the shared "exhibition" rendering state.
 *
 * Every exhibit is a physically based model lit by a studio environment, but it can
 * also be shown as a technical drawing: paper tone, ink edges and pen hatching. A
 * global "drawing" amount and a moving section plane decide which. Ahead of the
 * section plane a part is a drawing; behind it, the made object. The plane itself is
 * drawn as a thin signal-red cut line. This one device carries the opening, the
 * chapter transitions, the engine cutaway and the building sections.
 */
import * as THREE from 'three';

/** Uniform objects shared by every exhibit material (one program per material type). */
export const LOOK = {
  /** 0 fully rendered, 1 fully drawn, applied everywhere */
  uDraw: { value: 0 },
  /** Section plane in world space: n·p = d. Points with n·p > d are drawn, below rendered. */
  uCutN: { value: new THREE.Vector3(1, 0, 0) },
  uCutD: { value: 1e6 },
  /** 1 while a section sweep is active */
  uCutOn: { value: 0 },
  /** Width of the soft transition and the glowing cut band, in world units */
  uCutW: { value: 0.02 },
  uCutColour: { value: new THREE.Color('#ff4a1c') },
  /** Section cutaway: with uSection = 1, everything on the positive side is discarded */
  uSection: { value: 0 },
  uSecN: { value: new THREE.Vector3(0, 0, 1) },
  uSecD: { value: 1e6 },
  uTime: { value: 0 },
  /**
   * Cheap occlusion for tiers without screen-space AO: the exhibit gets darker towards the
   * floor it stands on and on faces turned away from the sky. Ground height and fall-off
   * height in world units; strength 1 on low and medium, a trace on high and ultra.
   */
  uAoGround: { value: -1e4 },
  uAoH: { value: 1 },
  uAoK: { value: 1 },
};
/** Ground height and size of the exhibit in focus, for the occlusion term. */
export function setGround(y: number, h: number) { LOOK.uAoGround.value = y; LOOK.uAoH.value = Math.max(0.05, h); }

export function setCut(n: THREE.Vector3, d: number, on = 1) {
  LOOK.uCutN.value.copy(n).normalize(); LOOK.uCutD.value = d; LOOK.uCutOn.value = on;
}
export function clearCut() { LOOK.uCutOn.value = 0; LOOK.uCutD.value = 1e6; }
export function setSection(n: THREE.Vector3 | null, d = 0) {
  if (!n) { LOOK.uSection.value = 0; return; }
  LOOK.uSecN.value.copy(n).normalize(); LOOK.uSecD.value = d; LOOK.uSection.value = 1;
}
/** Set by the stage on the low tier (and on software renderers) before any material is made. */
export const LITE = { on: false };
export function resetLook() { LOOK.uDraw.value = 0; clearCut(); setSection(null); }

/** Surface finishes. Values are presentation choices, not material data. */
export type Finish =
  | 'satin' | 'paint' | 'gloss' | 'alloy' | 'anodised' | 'steel' | 'brass' | 'chrome'
  | 'polymer' | 'pla' | 'tpu' | 'rubber' | 'composite' | 'carbon' | 'glass' | 'pcb' | 'concrete' | 'regolith';

const FINISH: Record<Finish, Partial<THREE.MeshPhysicalMaterialParameters> & { metal?: number; rough: number }> = {
  satin: { rough: 0.55 },
  paint: { rough: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.18 },
  gloss: { rough: 0.18, clearcoat: 1, clearcoatRoughness: 0.06 },
  alloy: { metal: 1, rough: 0.34 },
  anodised: { metal: 0.85, rough: 0.42 },
  steel: { metal: 1, rough: 0.26 },
  brass: { metal: 1, rough: 0.3 },
  chrome: { metal: 1, rough: 0.08 },
  polymer: { rough: 0.48, sheen: 0.2, sheenRoughness: 0.6 },
  pla: { rough: 0.62, sheen: 0.35, sheenRoughness: 0.7 },
  tpu: { rough: 0.7, sheen: 0.8, sheenRoughness: 0.45 },
  rubber: { rough: 0.9 },
  composite: { rough: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.2 },
  carbon: { rough: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }, // no anisotropy: generated meshes have no tangents, which made it render white
  glass: { rough: 0.05, transmission: 0.0, transparent: true },
  pcb: { rough: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 },
  concrete: { rough: 0.85 },
  regolith: { rough: 0.95 },
};

export interface ExhibitUniforms {
  uBase: THREE.IUniform<THREE.Color>;
  uPaper: THREE.IUniform<THREE.Color>;
  uInk: THREE.IUniform<THREE.Color>;
  uAccent: THREE.IUniform<THREE.Color>;
  uHatch: THREE.IUniform<number>;
  uField: THREE.IUniform<number>;
  uOpacity: THREE.IUniform<number>;
  uSpacing: THREE.IUniform<number>;
  uClipY: THREE.IUniform<number>;
  uLayerH: THREE.IUniform<number>;
  uLayers: THREE.IUniform<number>;
  uRim: THREE.IUniform<number>;
  uHighlight: THREE.IUniform<number>;
  /** Per-material drawing amount, added to the global one */
  uDrawLocal: THREE.IUniform<number>;
  /** Slight colour variation along the surface so large panels do not look flat */
  uGrain: THREE.IUniform<number>;
  /** 1 lets the global section plane cut this part, 0 keeps it whole */
  uSecOn: THREE.IUniform<number>;
  /** 1 darkens the surface near the floor height (contact shading); 0 for the floor itself. */
  uGroundAo: THREE.IUniform<number>;
  /** 0 to 1: fades the part into the sheet colour, for exhibits further down the hall. */
  uHaze: THREE.IUniform<number>;
}

export type ExhibitMaterial = THREE.MeshPhysicalMaterial & { uniforms: ExhibitUniforms; finish: Finish };

const VERT_HEAD = /* glsl */ `
attribute float scalar;
varying float vS;
varying vec3 vWorldP;
varying vec3 vObjP;
#ifdef BAKED_AO
attribute float aAo;
varying float vAo;
#endif
`;

const FRAG_HEAD = /* glsl */ `
uniform float uAoGround, uAoH, uAoK;
#ifdef BAKED_AO
varying float vAo;
#endif
uniform vec3 uBase;
uniform vec3 uPaper;
uniform vec3 uInk;
uniform vec3 uAccent;
uniform float uHatch;
uniform float uField;
uniform float uOpacity;
uniform float uSpacing;
uniform float uClipY;
uniform float uLayerH;
uniform float uLayers;
uniform float uRim;
uniform float uHighlight;
uniform float uDrawLocal;
uniform float uGrain;
uniform float uDraw;
uniform vec3 uCutN;
uniform float uCutD;
uniform float uCutOn;
uniform float uCutW;
uniform vec3 uCutColour;
uniform float uSection;
uniform float uSecOn;
uniform float uGroundAo;
uniform float uHaze;
uniform vec3 uSecN;
uniform float uSecD;
varying float vS;
varying vec3 vWorldP;
varying vec3 vObjP;

vec3 fieldColour(float s) {
  s = clamp(s, 0.0, 1.0);
#ifdef ANSYS_BANDS
  // the nine-band legend ANSYS Mechanical uses by default, in linear colour
  float bnd = min(8.0, floor(s * 9.0));
  if (bnd < 0.5) return vec3(0.0, 0.0, 1.0);
  if (bnd < 1.5) return vec3(0.0, 0.445, 1.0);
  if (bnd < 2.5) return vec3(0.0, 1.0, 1.0);
  if (bnd < 3.5) return vec3(0.0, 1.0, 0.445);
  if (bnd < 4.5) return vec3(0.0, 1.0, 0.0);
  if (bnd < 5.5) return vec3(0.445, 1.0, 0.0);
  if (bnd < 6.5) return vec3(1.0, 1.0, 0.0);
  if (bnd < 7.5) return vec3(1.0, 0.445, 0.0);
  return vec3(1.0, 0.0, 0.0);
#endif
  // Banded blue to red, the convention engineers read in ANSYS and SolidWorks plots.
  s = floor(s * 11.0) / 10.0;
  vec3 a = vec3(0.02, 0.06, 0.6);
  vec3 b = vec3(0.0, 0.45, 0.9);
  vec3 c = vec3(0.05, 0.7, 0.08);
  vec3 d = vec3(1.0, 0.7, 0.0);
  vec3 e = vec3(0.85, 0.02, 0.01);
  if (s < 0.25) return mix(a, b, s / 0.25);
  if (s < 0.5) return mix(b, c, (s - 0.25) / 0.25);
  if (s < 0.75) return mix(c, d, (s - 0.5) / 0.25);
  return mix(d, e, (s - 0.75) / 0.25);
}
float hatchLine(vec2 p, float angle, float w) {
  float c = cos(angle), s = sin(angle);
  float v = p.x * c + p.y * s;
  float d = abs(fract(v) - 0.5);
  return 1.0 - smoothstep(w - 0.12, w + 0.12, d);
}
float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float n000 = hash3(i), n100 = hash3(i + vec3(1,0,0)), n010 = hash3(i + vec3(0,1,0)), n110 = hash3(i + vec3(1,1,0));
  float n001 = hash3(i + vec3(0,0,1)), n101 = hash3(i + vec3(1,0,1)), n011 = hash3(i + vec3(0,1,1)), n111 = hash3(i + vec3(1,1,1));
  return mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y), mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
}
`;

/** A physically based exhibit material that can also render as a technical drawing. */
export function exhibitMaterial(o: {
  base?: string | THREE.Color; paper: string | THREE.Color; ink: string | THREE.Color; accent: string | THREE.Color;
  finish?: Finish; opacity?: number; hatch?: number; rim?: number; grain?: number;
}): ExhibitMaterial {
  const finish = o.finish ?? 'satin';
  const f = FINISH[finish];
  const { metal, rough, ...full } = f;
  // the low tier keeps colour, metalness and roughness but drops the costly layers
  const rest: Partial<typeof full> = LITE.on ? (full.transparent !== undefined ? { transparent: full.transparent } : {}) : full;
  const opacity = o.opacity ?? 1;
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: metal ?? 0,
    roughness: rough,
    side: THREE.DoubleSide,
    transparent: opacity < 1 || finish === 'glass',
    ...rest,
  }) as ExhibitMaterial;
  m.finish = finish;
  if (finish === 'glass') { m.opacity = 0.28; m.depthWrite = false; }
  m.uniforms = {
    uBase: { value: new THREE.Color(o.base ?? o.paper) },
    uPaper: { value: new THREE.Color(o.paper) },
    uInk: { value: new THREE.Color(o.ink) },
    uAccent: { value: new THREE.Color(o.accent) },
    uHatch: { value: o.hatch ?? 0.85 },
    uField: { value: 0 },
    uOpacity: { value: opacity },
    uSpacing: { value: 6 * Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1) },
    uClipY: { value: 1e6 },
    uLayerH: { value: 0.01 },
    uLayers: { value: 0 },
    uRim: { value: o.rim ?? 1 },
    uHighlight: { value: 0 },
    uDrawLocal: { value: 0 },
    uSecOn: { value: 1 },
    uGroundAo: { value: 1 },
    uHaze: { value: 0 },
    uGrain: { value: o.grain ?? (finish === 'concrete' || finish === 'regolith' ? 0.18 : finish === 'pla' || finish === 'tpu' ? 0.05 : 0.025) },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, m.uniforms, {
      uDraw: LOOK.uDraw, uCutN: LOOK.uCutN, uCutD: LOOK.uCutD, uCutOn: LOOK.uCutOn, uCutW: LOOK.uCutW,
      uCutColour: LOOK.uCutColour, uSection: LOOK.uSection, uSecN: LOOK.uSecN, uSecD: LOOK.uSecD,
      uAoGround: LOOK.uAoGround, uAoH: LOOK.uAoH, uAoK: LOOK.uAoK,
    });
    shader.vertexShader = VERT_HEAD + shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vS = scalar;
      #ifdef BAKED_AO
        vAo = aAo;
      #endif
      vObjP = transformed;
      vec4 wpos = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wpos = instanceMatrix * wpos;
      #endif
      vWorldP = (modelMatrix * wpos).xyz;`,
    );
    shader.fragmentShader = FRAG_HEAD + shader.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (vWorldP.y > uClipY) discard;
        if (uSection * uSecOn > 0.5 && dot(vWorldP, uSecN) > uSecD) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grain = (vnoise(vObjP * 38.0) - 0.5) * uGrain + (vnoise(vObjP * 6.0) - 0.5) * uGrain * 0.8;
        diffuseColor.rgb = uBase * (1.0 + grain);
        if (uField > 0.5) diffuseColor.rgb = fieldColour(vS);
        if (uLayers > 0.5) {
          float l = abs(fract(vWorldP.y / uLayerH) - 0.5);
          diffuseColor.rgb *= 1.0 - (1.0 - smoothstep(0.05, 0.2, l)) * 0.28;
        }
        diffuseColor.a *= uOpacity;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += uAccent * uHighlight * 0.55;
        #ifdef ANSYS_BANDS
        // result colours stay readable against the legend in any light
        if (uField > 0.5) totalEmissiveRadiance += fieldColour(vS) * 0.34;
        #else
        if (uField > 0.5) totalEmissiveRadiance += fieldColour(vS) * 0.22;
        #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          // occlusion: contact with the floor and faces turned down or away from the sky
          float hk = mix(1.0, smoothstep(0.0, uAoH, vWorldP.y - uAoGround), uGroundAo);
          vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
          float sky = 0.72 + 0.28 * clamp(nW.y * 0.5 + 0.5, 0.0, 1.0);
          float ao = mix(1.0, mix(0.5, 1.0, hk) * sky, uAoK);
          #ifdef BAKED_AO
            // baked crevice shading; on high and ultra screen-space AO adds to it, so it is lighter
            float bk = mix(1.0, vAo * vAo, 0.55 + 0.45 * uAoK);
            ao *= bk;
            reflectedLight.directDiffuse *= mix(1.0, bk, 0.7);
            reflectedLight.directSpecular *= mix(1.0, bk, 0.5);
          #endif
          reflectedLight.indirectDiffuse *= ao;
          reflectedLight.indirectSpecular *= mix(1.0, ao, 0.6);
          reflectedLight.directDiffuse *= mix(1.0, mix(0.78, 1.0, hk), uAoK);
        }`)
      .replace('#include <opaque_fragment>', `
        // ---- technical drawing look, blended by the global amount and the section plane ----
        float side = dot(vWorldP, uCutN) - uCutD;
        float cutK = uCutOn * smoothstep(-uCutW, uCutW, side);
        float drawK = clamp(max(uDraw + uDrawLocal, cutK), 0.0, 1.0);
        vec3 col = outgoingLight;
        if (drawK > 0.001) {
          float lum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
          float tone = clamp(lum * 1.6, 0.0, 1.0);
          vec2 fc = gl_FragCoord.xy / uSpacing;
          float h = hatchLine(fc, 0.785, 0.5 * clamp((0.55 - tone) * 1.4, 0.0, 0.45));
          h += hatchLine(fc, -0.785, 0.5 * clamp((0.3 - tone) * 1.8, 0.0, 0.45));
          h = clamp(h, 0.0, 1.0) * uHatch;
          vec3 paper = mix(uPaper, uBase, 0.12);
          vec3 drawn = mix(paper, uInk, h * 0.8);
          vec3 nrm = normalize(vNormal);
          float fres = 1.0 - abs(dot(nrm, normalize(vViewPosition)));
          drawn = mix(drawn, uInk, smoothstep(0.8, 0.97, fres) * uRim);
          if (uField > 0.5) drawn = mix(drawn, fieldColour(vS), 0.85);
          col = mix(outgoingLight, drawn, drawK);
        }
        // the made object keeps a trace of the drawing: pen hatching in its own shadows
        if (drawK < 0.999) {
          // how dark this point is relative to its own colour, so dark parts are not hatched all over
          float lumR = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
          float lumB = max(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.03);
          float shadeK = 1.0 - smoothstep(0.12, 0.4, lumR / lumB);
          float hr = hatchLine(gl_FragCoord.xy / (uSpacing * 1.15), 0.785, 0.14) * shadeK * uHatch * 0.28;
          // always a darkening pen stroke, also on dark palettes where the ink colour is light
          col = mix(col, col * 0.45, hr * (1.0 - drawK));
        }
        float band = uCutOn * (1.0 - smoothstep(0.0, uCutW * 0.6, abs(side)));
        col = mix(col, uCutColour * 1.6, band);
        // a sectioned solid shows its inside faces as a cut face: flat, with 45 degree section hatching
        if (uSection * uSecOn > 0.5 && !gl_FrontFacing) {
          vec2 sc = gl_FragCoord.xy / (uSpacing * 1.4);
          float sh = hatchLine(sc, 0.785, 0.14);
          vec3 face = mix(uBase * 0.82, uCutColour, 0.18);
          col = mix(face, uInk, sh * 0.7);
        }
        // distance haze: exhibits further down the hall recede into the sheet
        col = mix(col, uPaper, uHaze);
        gl_FragColor = vec4(col, diffuseColor.a);`);
  };
  m.customProgramCacheKey = () => 'exhibit-' + finish;
  return m;
}

/** Feature-edge lines that are faint on the made object and full ink on the drawing. */
export type EdgeMaterial = THREE.LineBasicMaterial & { uniforms: { uRenderAlpha: THREE.IUniform<number>; uDrawLocal: THREE.IUniform<number>; uSecOn: THREE.IUniform<number> } };
export function edgeMaterial(colour: THREE.ColorRepresentation, opacity = 0.9, renderAlpha = 0.42): EdgeMaterial {
  const m = new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false }) as EdgeMaterial;
  m.uniforms = { uRenderAlpha: { value: renderAlpha }, uDrawLocal: { value: 0 }, uSecOn: { value: 1 } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, m.uniforms, { uDraw: LOOK.uDraw, uCutN: LOOK.uCutN, uCutD: LOOK.uCutD, uCutOn: LOOK.uCutOn, uCutW: LOOK.uCutW, uSection: LOOK.uSection, uSecN: LOOK.uSecN, uSecD: LOOK.uSecD });
    shader.vertexShader = 'varying vec3 vWorldP;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vWorldP = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = `varying vec3 vWorldP;
      uniform float uRenderAlpha; uniform float uDrawLocal; uniform float uDraw; uniform vec3 uCutN; uniform float uCutD; uniform float uCutOn; uniform float uCutW;
      uniform float uSection; uniform vec3 uSecN; uniform float uSecD; uniform float uSecOn;\n` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (uSection * uSecOn > 0.5 && dot(vWorldP, uSecN) > uSecD) discard;
      float side = dot(vWorldP, uCutN) - uCutD;
      float drawK = clamp(max(uDraw + uDrawLocal, uCutOn * smoothstep(-uCutW, uCutW, side)), 0.0, 1.0);
      diffuseColor.a *= mix(uRenderAlpha, 1.0, drawK);`);
  };
  m.customProgramCacheKey = () => 'edge-v3';
  return m;
}
