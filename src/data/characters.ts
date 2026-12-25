import type { HumanoidLook } from '../world/models/humanoid';

/** Raiders bolt on whatever plate they find: bare steel, faded hazard yellow, primer grey-green. */
const PATCHES = [0x6d7276, 0x8a6a34, 0x54584a];

/** Character looks. Corps armor: matte slate-gray plates over a dark undersuit, amber stripe. */
export const LOOKS = {
  kade: { mood: 0.12, brow: 0.06, eye: 0x3a2a1a, skin: 0xb07a55, hair: 0x2a1d14, hairStyle: 'crop', suit: 0x232931, armor: 0x707c88, trim: 0xf2a541, build: 1.08, stripe: true, visor: 0xffa53a, grip: true, face: { jaw: 1.06 } } as HumanoidLook,
  okonkwo: { stance: 'pad', mood: 0.1, gear: ['rank', 'coat', 'datapad'], brow: 0.02, eye: 0x1e130c, skin: 0x5a3a26, hair: 0x15100c, hairStyle: 'bun', suit: 0x26303c, panel: 0x5a6b7c, armor: 0x5b636c, trim: 0xd9e2ea, build: 0.92, uniform: true, height: 1.74, face: { jaw: 0.9, chin: 0.92, nose: 1.06, cheek: 1.15, brow: 0.7, soft: 1 }, figure: { hips: 1.1, waist: 0.92, bust: 0.9 } } as HumanoidLook,
  reyes: { mood: 0.55, gear: ['headset'], brow: 0.2, eye: 0x3a2614, skin: 0xc08a62, hair: 0x1c1410, hairStyle: 'swept', suit: 0x26303c, panel: 0x5a6b7c, armor: 0x5b636c, trim: 0x6fb7ff, build: 0.98, uniform: true, height: 1.78, face: { jaw: 1.02, nose: 1.04 } } as HumanoidLook,
  zhao: { stance: 'pad', mood: 0.4, gear: ['goggles', 'datapad'], brow: 0.08, eye: 0x1a120c, skin: 0xe0b896, hair: 0x0e0c0c, hairStyle: 'short', suit: 0x26303c, panel: 0x5a6b7c, armor: 0x5b636c, trim: 0x7be38a, build: 0.86, uniform: true, height: 1.66, face: { jaw: 0.92, chin: 0.9, nose: 0.92, cheek: 1.1, brow: 0.7, soft: 1 }, figure: { hips: 1.06, waist: 0.92, bust: 0.7 } } as HumanoidLook,
  brandt: { stance: 'folded', mood: -0.12, gear: ['gloves', 'toolbelt', 'sleeves'], beard: 'full', brow: -0.05, eye: 0x4a6a80, skin: 0xd8a888, hair: 0x8a8a86, hairStyle: 'shaved', suit: 0x2a2f36, panel: 0x5a6b7c, armor: 0x5b636c, trim: 0xf2a541, build: 1.15, uniform: true, height: 1.86, face: { jaw: 1.12, chin: 1.15, nose: 1.15 }, figure: { belly: 1 } } as HumanoidLook,
  boateng: { stance: 'strap', mood: 0.5, gear: ['vest', 'satchel'], brow: 0.05, skin: 0x4a2e1e, hair: 0x120d0a, hairStyle: 'curly', suit: 0x565c48, armor: 0x9a9880, trim: 0xf2a541, build: 0.95, uniform: true, height: 1.72, face: { jaw: 0.95, nose: 1.12, cheek: 1.15, brow: 0.8, soft: 0.8 }, figure: { hips: 1.12, waist: 0.96, bust: 1 } } as HumanoidLook,
  varga: { stance: 'strap', mood: 0.2, gear: ['satchel', 'gloves'], beard: 'stubble', brow: 0.15, eye: 0x4a5a2a, skin: 0xc89c7a, hair: 0x6b4a2a, hairStyle: 'short', suit: 0x646a54, armor: 0x8a8f6a, trim: 0xa8bf78, build: 0.9, uniform: true, height: 1.8, face: { jaw: 0.94, nose: 1.12, chin: 1.05 } } as HumanoidLook,
  park: { stance: 'hips', mood: 0.25, gear: ['toolbelt', 'gloves', 'goggles', 'sleeves'], brow: 0.12, skin: 0xc2946c, hair: 0x101010, hairStyle: 'crop', suit: 0x6a5c4a, armor: 0x8a8f6a, trim: 0xe0a040, build: 1.0, uniform: true, height: 1.7, face: { jaw: 1.02, nose: 0.95 } } as HumanoidLook,
  kwan: { stance: 'folded', mood: -0.2, gear: ['scarf'], beard: 'stubble', brow: 0.18, skin: 0xc89870, hair: 0x2a2420, hairStyle: 'short', suit: 0x3d4a58, armor: 0x5b636c, trim: 0xf2a541, build: 0.92, uniform: true, height: 1.75, face: { jaw: 0.95, cheek: 1.2 } } as HumanoidLook,
  lookout: { skin: 0xb88a68, hair: 0x221a14, hairStyle: 'none', suit: 0x2a1f1a, armor: 0xb0562a, patches: PATCHES, trim: 0x1a1a1a, build: 0.95, helmet: true, roundVisor: 1 } as HumanoidLook,
  rifleman: { skin: 0xb88a68, hair: 0x221a14, hairStyle: 'none', suit: 0x1e1814, armor: 0xb0562a, patches: PATCHES, grip: true, trim: 0x111111, build: 1.05, helmet: true, roundVisor: 1 } as HumanoidLook,
  rusher: { skin: 0xb88a68, hair: 0x221a14, hairStyle: 'none', suit: 0x3a2a20, armor: 0xc0682e, trim: 0x111111, build: 0.9, helmet: true, roundVisor: 1, cloth: 0xb02a22, light: true, patches: PATCHES, grip: true } as HumanoidLook,
  marksman: { skin: 0xb88a68, hair: 0x221a14, hairStyle: 'none', suit: 0x1e1814, armor: 0x8a4a26, trim: 0x111111, build: 0.95, helmet: true, roundVisor: 1, cloak: 0x5a4a3a, antenna: true, patches: PATCHES, grip: true } as HumanoidLook,
};
