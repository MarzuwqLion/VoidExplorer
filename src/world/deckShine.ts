import * as THREE from 'three';
import { DECK_SHINE } from '../data/ambience';
import type { Finish } from './meshBuilder';
import { extendMaterial } from './extendMaterial';
import { SHELL_LAMPS as L } from './models/bridgeShell';

const N = L.ribs.length;
const PARS = `
uniform vec4 uDeck, uDeckLamp, uDeckLine;
uniform vec3 uDeckCool, uDeckCove, uDeckAmber, uDeckLook;
uniform float uDeckRib[${N}];
varying vec3 vDeckW; varying float vDeckUp;
// A lamp of half-width w seen in a blurred mirror: wider, and dimmer by as much.
float deckLamp(float d, float w, float b) { return smoothstep(w + b, max(w - b, 0.0), abs(d)) * w / (w + b); }
// The frames stand proud of walls and ceiling and hide the lamps behind them.
float deckRibs(float z, float b) {
  float open = step(uDeckRib[0], z) * step(z, uDeckRib[${N - 1}]);
  for (int i = 0; i < ${N}; i++) open *= smoothstep(uDeckLamp.w - b, uDeckLamp.w + b, abs(z - uDeckRib[i]));
  return open;
}
vec3 deckShine(vec3 nView, float rough, float metal, vec3 albedo) {
  vec3 v = normalize(vDeckW - cameraPosition), n = normalize(mix(vec3(0.0, 1.0, 0.0), normalize((vec4(nView, 0.0) * viewMatrix).xyz), uDeckLook.x)), r = reflect(v, n);
  if (r.y < 0.03) return vec3(0.0);
  float gloss = 1.0 - rough, spread = uDeck.z * (0.25 + rough);
  vec3 f0 = mix(vec3(uDeckLook.z), albedo, metal), fres = f0 + (1.0 - f0) * pow(1.0 - clamp(dot(-v, n), 0.0, 1.0), 5.0), sum = vec3(0.0);
  // Ceiling troughs, running the length of the room.
  float t = (uDeck.y - vDeckW.y) / r.y, b = spread * t; vec3 c = vDeckW + r * t;
  sum += uDeckCool * deckLamp(abs(c.x) - uDeckLamp.x, uDeckLamp.y, b) * deckRibs(c.z, b * uDeckLook.y);
  // Lines along both walls: the cove at the knee and the amber line below it. A reflection is smeared most toward the eye, which here is up the wall.
  if (abs(r.x) > 0.002) {
    t = (sign(r.x) * uDeckLamp.z - vDeckW.x) / r.x; b = spread * t * uDeckLook.y; c = vDeckW + r * t;
    float open = deckRibs(c.z, spread * t);
    sum += (uDeckCove * deckLamp(c.y - uDeckLine.x, uDeckLine.y, b) + uDeckAmber * deckLamp(c.y - uDeckLine.z, uDeckLine.w, b)) * open;
  }
  return sum * fres * gloss;
}`;

const glow = (f: Finish, k: number): THREE.Color => new THREE.Color(f.color).multiplyScalar((f.glow ?? 1) * k);

/** Make a room's deck mirror its lamps. Worked out from where the lamps are, so it costs no second drawing of the room. */
export function deckShine<T extends THREE.MeshStandardMaterial>(m: T): T {
  const D = DECK_SHINE;
  return extendMaterial(m, 'deck', (s) => {
    Object.assign(s.uniforms, {
      uDeck: { value: new THREE.Vector4(D.floorTop, L.top, D.blur, 0) },
      uDeckLamp: { value: new THREE.Vector4(L.trough.x, L.trough.w / 2, L.wall - L.cove.out, L.ribDeep / 2) },
      uDeckLine: { value: new THREE.Vector4(L.cove.y, L.cove.w / 2, L.amber.y, L.amber.w / 2) },
      uDeckLook: { value: new THREE.Vector3(D.wobble, D.stretch, D.head) },
      uDeckCool: { value: glow(L.cool, D.strength) }, uDeckCove: { value: glow(L.cove.finish, D.strength) }, uDeckAmber: { value: glow(L.amber.finish, D.strength) },
      uDeckRib: { value: L.ribs },
    });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDeckW; varying float vDeckUp;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvDeckW = (modelMatrix * vec4(transformed, 1.0)).xyz; vDeckUp = normalize(mat3(modelMatrix) * objectNormal).y;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <lights_physical_fragment>', 'if (vDeckUp > 0.9 && vDeckW.y < uDeck.x) totalEmissiveRadiance += deckShine(normal, roughnessFactor, metalnessFactor, diffuseColor.rgb);\n#include <lights_physical_fragment>');
  });
}
