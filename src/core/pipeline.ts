import * as THREE from 'three';
import { POST, type Grade } from '../data/atmosphere';
import type { Quality } from '../data/quality';
import { sharpenFor } from './quality';
import { AO_BLUR_FRAG, BLOOM_PICK_FRAG, DOF_FRAG, DOWN_FRAG, FINAL_FRAG, FULLSCREEN_VERT, SHAFT_FRAG, UP_FRAG, aoFrag } from './postShaders';

/** Live screen effects a scene drives each frame. */
export interface PostState {
  /** Sprint edge blur and hit colour fringe, 0 to 1. */
  run: number;
  hit: number;
  /** Contact shadow strength; 0 turns the pass off (space scenes). */
  ao?: number;
  /** Direction to the sun for light shafts, and their strength. */
  sun?: THREE.Vector3 | null;
  shafts?: number;
  /** Background blur, 0 to 1, and the focus distance (m). */
  dof?: number;
  focus?: number;
}

type Uniforms = Record<string, THREE.IUniform>;
function pass(frag: string, uniforms: Uniforms, extra: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ uniforms, vertexShader: FULLSCREEN_VERT, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
}

/** Renders a scene to an antialiased HDR target and composites every screen effect in one last pass. */
export class Pipeline {
  private type: THREE.TextureDataType;
  private scene!: THREE.WebGLRenderTarget;
  private aoA!: THREE.WebGLRenderTarget;
  private aoB!: THREE.WebGLRenderTarget;
  private shaftRt!: THREE.WebGLRenderTarget;
  private dofRt!: THREE.WebGLRenderTarget;
  private mips: THREE.WebGLRenderTarget[] = [];
  private quad: THREE.Mesh;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.Camera();
  private black: THREE.DataTexture;
  private clip = { value: new THREE.Vector2(0.1, 1000) };
  private depth: THREE.IUniform = { value: null };
  private map: THREE.IUniform = { value: null };
  private aspect = { value: 1 };
  private ao!: THREE.ShaderMaterial;
  private aoBlur: THREE.ShaderMaterial;
  private pick: THREE.ShaderMaterial;
  private down: THREE.ShaderMaterial;
  private up: THREE.ShaderMaterial;
  private shaft: THREE.ShaderMaterial;
  private dof: THREE.ShaderMaterial;
  private final: THREE.ShaderMaterial;
  private t = 0;
  private w = 0;
  private h = 0;
  private q!: Quality;

  constructor(private r: THREE.WebGLRenderer) {
    const hdr = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    this.black.needsUpdate = true;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    const texel = () => ({ value: new THREE.Vector2() });
    this.aoBlur = pass(AO_BLUR_FRAG, { tMap: { value: null }, tDepth: this.depth, uClip: this.clip, uTexel: texel() });
    this.pick = pass(BLOOM_PICK_FRAG, { tMap: this.map, uTexel: texel(), uThreshold: { value: 1 } });
    this.down = pass(DOWN_FRAG, { tMap: { value: null }, uTexel: texel() });
    this.up = pass(UP_FRAG, { tMap: { value: null }, uTexel: texel(), uMix: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.shaft = pass(SHAFT_FRAG, { tMap: this.map, tDepth: this.depth, uSun: { value: new THREE.Vector2() }, uAspect: this.aspect });
    this.dof = pass(DOF_FRAG, { tMap: this.map, tDepth: this.depth, uClip: this.clip, uFocus: { value: 2 }, uAmount: { value: 0 }, uAspect: this.aspect });
    this.final = pass(
      FINAL_FRAG,
      {
        tMap: this.map, tAo: { value: null }, tBloom: { value: null }, tShaft: { value: null }, tDof: { value: null },
        uAo: { value: 0 }, uBloom: { value: 0 }, uShaft: { value: new THREE.Vector3() }, uDof: { value: 0 },
        uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) },
        uSat: { value: 1 }, uContrast: { value: 1 }, uVignette: { value: 0 }, uGrain: { value: 0 },
        uRun: { value: 0 }, uHit: { value: 0 }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1280, 720) }, uSharp: { value: 0 },
      },
      { toneMapped: true },
    );
  }

  /** (Re)build the targets for a pixel size and quality level. Cheap when nothing changed. */
  setSize(w: number, h: number, q: Quality, shown = 1): void {
    w = Math.max(16, Math.round(w));
    h = Math.max(16, Math.round(h));
    this.final.uniforms.uSharp.value = sharpenFor(shown);
    if (w === this.w && h === this.h && q === this.q) return;
    if (q !== this.q && q.ao) {
      this.ao?.dispose();
      this.ao = pass(aoFrag(q.aoSamples), { tDepth: this.depth, uClip: this.clip, uTexel: { value: new THREE.Vector2() }, uProj: { value: new THREE.Vector2() }, uRadius: { value: POST.aoRadius }, uFade: { value: POST.aoFade } });
    }
    this.w = w;
    this.h = h;
    this.q = q;
    this.freeTargets();
    const rt = (tw: number, th: number, type = this.type, format: THREE.PixelFormat = THREE.RGBAFormat) =>
      new THREE.WebGLRenderTarget(Math.max(1, Math.round(tw)), Math.max(1, Math.round(th)), { type, format, depthBuffer: false });
    this.scene = new THREE.WebGLRenderTarget(w, h, { type: this.type, samples: q.msaa });
    this.scene.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.aoA = rt(w / 2, h / 2, THREE.UnsignedByteType);
    this.aoB = rt(w / 2, h / 2, THREE.UnsignedByteType);
    this.shaftRt = rt(w / 4, h / 4);
    this.dofRt = rt(w / 2, h / 2);
    this.mips = Array.from({ length: q.bloomLevels }, (_, i) => rt(w / 2 ** (i + 1), h / 2 ** (i + 1)));
    this.aspect.value = w / h;
  }

  private freeTargets(): void {
    for (const t of [this.scene, this.aoA, this.aoB, this.shaftRt, this.dofRt, ...this.mips]) {
      t?.depthTexture?.dispose();
      t?.dispose();
    }
  }

  private blit(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void {
    this.quad.material = m;
    this.r.setRenderTarget(to);
    this.r.render(this.quadScene, this.quadCam);
  }
  private static texel(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget): void {
    (m.uniforms.uTexel.value as THREE.Vector2).set(1 / t.width, 1 / t.height);
  }

  /** Build every shader a scene needs without stalling, where the browser can compile in the background. */
  async warm(scene: THREE.Scene, cam: THREE.Camera): Promise<void> {
    this.r.setRenderTarget(this.scene);
    const done = this.r.compileAsync(scene, cam);
    this.r.setRenderTarget(null);
    await done;
  }

  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, g: Grade, s: PostState, bloomOn: boolean, dt: number): void {
    const r = this.r, q = this.q, f = this.final.uniforms;
    this.t += dt;
    r.setRenderTarget(this.scene);
    r.render(scene, cam);
    const auto = r.autoClear, shadows = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    r.autoClear = false;
    this.map.value = this.scene.texture;
    this.depth.value = this.scene.depthTexture;
    this.clip.value.set(cam.near, cam.far);
    const tanY = Math.tan((cam.fov * Math.PI) / 360) / cam.zoom;

    const ao = q.ao ? (s.ao ?? 0) : 0;
    if (ao > 0) {
      (this.ao.uniforms.uProj.value as THREE.Vector2).set(tanY * cam.aspect, tanY);
      Pipeline.texel(this.ao, this.aoA);
      this.blit(this.ao, this.aoA);
      this.aoBlur.uniforms.tMap.value = this.aoA.texture;
      Pipeline.texel(this.aoBlur, this.aoA);
      this.blit(this.aoBlur, this.aoB);
    }
    f.uAo.value = ao;
    f.tAo.value = ao > 0 ? this.aoB.texture : this.black;

    const bloom = bloomOn ? (g.bloom ?? POST.bloom) : 0;
    if (bloom > 0) this.renderBloom(g.threshold ?? POST.threshold);
    f.uBloom.value = bloom;
    f.tBloom.value = bloom > 0 ? this.mips[0].texture : this.black;

    const shafts = q.sunShafts && bloomOn && s.sun ? this.sunOnScreen(s.sun, cam) * (s.shafts ?? 0) : 0;
    if (shafts > 0.01) this.blit(this.shaft, this.shaftRt);
    (f.uShaft.value as THREE.Vector3).setScalar(shafts > 0.01 ? shafts : 0);
    f.tShaft.value = shafts > 0.01 ? this.shaftRt.texture : this.black;

    const dof = q.dof ? (s.dof ?? 0) : 0;
    if (dof > 0.01) {
      this.dof.uniforms.uAmount.value = dof;
      this.dof.uniforms.uFocus.value = s.focus ?? 2;
      this.blit(this.dof, this.dofRt);
    }
    f.uDof.value = dof > 0.01 ? dof : 0;
    f.tDof.value = dof > 0.01 ? this.dofRt.texture : this.black;

    (f.uLift.value as THREE.Vector3).set(...g.lift);
    (f.uGain.value as THREE.Vector3).set(...g.gain);
    f.uSat.value = g.sat;
    f.uContrast.value = g.contrast;
    f.uVignette.value = g.vignette;
    f.uGrain.value = g.grain;
    f.uRun.value = s.run * POST.runBlur;
    f.uHit.value = s.hit * POST.hitFringe;
    f.uTime.value = this.t;
    (f.uRes.value as THREE.Vector2).set(this.w, this.h);
    this.blit(this.final, null);
    r.autoClear = auto;
    r.shadowMap.autoUpdate = shadows;
  }

  private renderBloom(threshold: number): void {
    this.pick.uniforms.uThreshold.value = threshold;
    Pipeline.texel(this.pick, this.scene);
    this.blit(this.pick, this.mips[0]);
    for (let i = 1; i < this.mips.length; i++) {
      this.down.uniforms.tMap.value = this.mips[i - 1].texture;
      Pipeline.texel(this.down, this.mips[i - 1]);
      this.blit(this.down, this.mips[i]);
    }
    for (let i = this.mips.length - 1; i > 0; i--) {
      this.up.uniforms.tMap.value = this.mips[i].texture;
      this.up.uniforms.uMix.value = POST.bloomSpread;
      Pipeline.texel(this.up, this.mips[i]);
      this.blit(this.up, this.mips[i - 1]);
    }
  }

  private v = new THREE.Vector3();
  /** Places the shaft centre and returns how visible the sun is, fading as it leaves the frame. */
  private sunOnScreen(dir: THREE.Vector3, cam: THREE.PerspectiveCamera): number {
    const v = this.v.copy(dir).transformDirection(cam.matrixWorldInverse);
    if (v.z > -0.05) return 0;
    const t = Math.tan((cam.fov * Math.PI) / 360) / cam.zoom;
    const x = v.x / -v.z / (t * cam.aspect), y = v.y / -v.z / t;
    (this.shaft.uniforms.uSun.value as THREE.Vector2).set(x * 0.5 + 0.5, y * 0.5 + 0.5);
    return Math.max(0, 1 - Math.max(0, Math.max(Math.abs(x), Math.abs(y)) - 0.9) / 0.7);
  }

  dispose(): void {
    this.freeTargets();
    for (const m of [this.ao, this.aoBlur, this.pick, this.down, this.up, this.shaft, this.dof, this.final]) m?.dispose();
    this.quad.geometry.dispose();
    this.black.dispose();
  }
}
