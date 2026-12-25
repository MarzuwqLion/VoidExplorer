import type * as THREE from 'three';

type Shader = THREE.WebGLProgramParametersWithUniforms;
/** Add a shader patch to a material, keeping any patch already there. */
export function extendMaterial<T extends THREE.Material>(m: T, key: string, fn: (s: Shader) => void): T {
  const prev = m.onBeforeCompile.bind(m), prevKey = m.customProgramCacheKey.bind(m);
  const had = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? prevKey() : '';
  m.onBeforeCompile = (s, r) => {
    prev(s, r);
    fn(s);
  };
  m.customProgramCacheKey = () => had + '|' + key;
  return m;
}
