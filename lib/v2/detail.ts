/**
 * V5 presentation detail shared by the environment scenes. Nothing here adds geometry that
 * claims to be a team design: it only switches on surface cues the exhibit material already
 * supports (print layer lines) for parts the reports say were 3D printed.
 */
import type { Assembly } from './ink';
import { LITE } from './look';

/**
 * Shows horizontal print layer lines on the named parts. The pitch is in scene
 * units and is exaggerated so it can be seen at exhibit scale; real layers are 0.16 to 0.2 mm.
 * Use it only on parts that stay upright, since the lines are horizontal in world space.
 * Skipped on the low tier.
 */
export function printLayers(asm: Assembly, ids: string[], pitch: number) {
  if (LITE.on) return;
  asm.parts.forEach((p) => {
    if (!ids.includes(p.id)) return;
    p.material.uniforms.uLayers.value = 1;
    p.material.uniforms.uLayerH.value = pitch;
  });
}
