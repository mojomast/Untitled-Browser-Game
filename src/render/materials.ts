import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import {
  abs,
  clamp,
  color,
  cos,
  dot,
  float,
  fract,
  max,
  min,
  mix,
  normalView,
  positionGeometry,
  positionLocal,
  positionViewDirection,
  positionWorld,
  pow,
  sin,
  smoothstep,
  step,
  time,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import type { AtmosphereUniforms } from './moods';

/** Smooth-stepped 4-band painterly toon ramp (warmer midtone roll-off than 3-step harsh bands). */
export const toonRamp = new THREE.DataTexture(new Uint8Array([84, 134, 198, 248]), 4, 1, THREE.RedFormat);
toonRamp.minFilter = THREE.NearestFilter;
toonRamp.magFilter = THREE.NearestFilter;
toonRamp.colorSpace = THREE.NoColorSpace;
toonRamp.needsUpdate = true;

export interface ToonOptions {
  flash?: Node<'float'>;
  tint?: Node<'vec3'> | Node<'color'>;
  tintMix?: Node<'float'>;
  rim?: number;
  grain?: number;
  emissiveHex?: string;
  emissiveStrength?: number;
  atmo?: AtmosphereUniforms;
}

/**
 * Painterly toon material with subtle world-space brushstroke variation, Fresnel rim light,
 * optional hit-flash and status-effect tinting, and MRT emissive support for selective bloom.
 */
export function toonMaterial(hex: string, optsOrFlash?: ToonOptions | Node<'float'>): THREE.MeshToonNodeMaterial {
  const opts: ToonOptions =
    optsOrFlash && typeof optsOrFlash === 'object' && 'isNode' in optsOrFlash
      ? { flash: optsOrFlash }
      : (optsOrFlash as ToonOptions | undefined) ?? {};

  const mat = new THREE.MeshToonNodeMaterial({ color: hex, gradientMap: toonRamp });

  // Subtle procedural painterly pigment shift across world space so flat stone & fur feel hand-painted.
  const grainAmt = opts.grain ?? 0.045;
  const brush = sin(positionWorld.x.mul(3.1).add(sin(positionWorld.z.mul(2.7)))).mul(
    cos(positionWorld.z.mul(3.4).sub(positionWorld.y.mul(2.1))),
  );
  let baseCol: Node<'vec3'> = color(hex).mul(float(1).add(brush.mul(grainAmt)));

  if (opts.tint && opts.tintMix) {
    baseCol = mix(baseCol, opts.tint, opts.tintMix);
  }
  if (opts.flash) {
    baseCol = mix(baseCol, color('#fff9f0'), opts.flash.mul(0.92));
  }
  mat.colorNode = baseCol;

  // Fresnel rim light + optional emissive + flash glow.
  let emissiveOut: Node<'vec3'> = vec3(0, 0, 0);
  const rimAmt = opts.rim ?? 0.24;
  if (rimAmt > 0) {
    const ndotv = clamp(dot(normalView.normalize(), positionViewDirection.normalize()), float(0), float(1));
    const fresnel = pow(float(1).sub(ndotv), float(2.8));
    const rimCol = opts.atmo ? opts.atmo.rimColor : color('#fff3d4');
    const rimMul = opts.atmo ? opts.atmo.rimStrength.mul(rimAmt) : float(rimAmt * 0.28);
    emissiveOut = emissiveOut.add(rimCol.mul(fresnel.mul(rimMul)));
  }
  if (opts.emissiveHex && (opts.emissiveStrength ?? 0) > 0) {
    emissiveOut = emissiveOut.add(color(opts.emissiveHex).mul(float(opts.emissiveStrength!)));
  }
  if (opts.tint && opts.tintMix) {
    emissiveOut = emissiveOut.add(opts.tint.mul(opts.tintMix.mul(0.6)));
  }
  if (opts.flash) {
    emissiveOut = emissiveOut.add(color('#ffffff').mul(opts.flash.mul(0.65)));
  }
  mat.emissiveNode = emissiveOut;
  return mat;
}

/**
 * Multi-octave vertex wind for foliage & canopies. Uses local geometry & per-instance phase
 * (never `positionWorld` inside `positionNode`) so instanced meshes sway cleanly on WebGPU & WebGL2.
 */
export function windPosition(amount: number, phase: Node<'float'>): Node<'vec3'> {
  const mask = max(positionGeometry.y, float(0));
  const gust = sin(time.mul(1.45).add(phase).add(positionLocal.x.mul(0.35)));
  const flutter = sin(time.mul(3.1).add(phase.mul(2.1)).add(positionLocal.z.mul(0.55))).mul(0.22);
  const sway = gust.add(flutter).mul(mask).mul(amount);
  return positionLocal.add(vec3(sway, float(0), sway.mul(0.45)));
}

export function windMaterial(hex: string, amount: number, phase: Node<'float'>, atmo?: AtmosphereUniforms): THREE.MeshToonNodeMaterial {
  const mat = toonMaterial(hex, { rim: 0.3, grain: 0.05, atmo });
  mat.positionNode = windPosition(amount, phase);
  return mat;
}

/**
 * Rich painterly diorama terrain shader covering all 4 interconnected zones:
 * - Sunlit Courtyard & central flagstone path with stone joint lines
 * - Whispering Pond sandy pebble bank
 * - West Charm Grove sacred moss ring
 * - Sun-Stone Puzzle Court paved diamond plaza & East Watchtower terrace
 * - Moss Warden Sanctuary sunken flagstone colosseum
 */
export function groundMaterial(atmo: AtmosphereUniforms): THREE.MeshToonNodeMaterial {
  const mat = new THREE.MeshToonNodeMaterial({ color: '#9ed48c', gradientMap: toonRamp });
  const wx = positionWorld.x;
  const wz = positionWorld.z;

  // Painterly two-octave meadow variation
  const blotA = sin(wx.mul(0.33).add(sin(wz.mul(0.27)))).mul(0.5).add(0.5);
  const blotB = cos(wx.mul(0.71).sub(wz.mul(0.63))).mul(0.5).add(0.5);
  const lawnLight = mix(atmo.grassTip, color('#bce5a6'), float(0.45));
  const lawnDark = mix(atmo.grassBase, color('#7ec278'), float(0.45));
  const lawn = mix(lawnDark, lawnLight, blotA.mul(0.7).add(blotB.mul(0.3)));

  // Flagstone mortar grid pattern for paved areas
  const tileX = abs(fract(wx.mul(0.85)).sub(0.5));
  const tileZ = abs(fract(wz.mul(0.85)).sub(0.5));
  const joint = smoothstep(float(0.43), float(0.49), max(tileX, tileZ));
  const stoneLight = color('#eee0c8');
  const stoneJoint = color('#c7b89f');
  const flagstone = mix(stoneLight, stoneJoint, joint.mul(0.45));

  // Main north-south garden path
  const pathMask = float(1)
    .sub(smoothstep(float(1.18), float(2.2), abs(wx)))
    .mul(smoothstep(float(-12.6), float(-10.8), wz))
    .mul(smoothstep(float(16.2), float(14.5), wz));

  // Branch paths to West Charm Grove (z ~ 3.2, x < -1.5) and East Watchtower (z ~ -5.8, x > 1.5)
  const westPath = float(1)
    .sub(smoothstep(float(0.95), float(1.8), abs(wz.sub(2.8))))
    .mul(smoothstep(float(-13.8), float(-11.8), wx))
    .mul(smoothstep(float(0.5), float(-1.2), wx));
  const eastPath = float(1)
    .sub(smoothstep(float(0.95), float(1.8), abs(wz.add(5.8))))
    .mul(smoothstep(float(13.8), float(11.8), wx))
    .mul(smoothstep(float(-0.5), float(1.2), wx));

  // Boss sanctuary stone ring (center 0, -17.4)
  const bdx = wx;
  const bdz = wz.add(17.4);
  const bossDist = bdx.mul(bdx).add(bdz.mul(bdz)).sqrt();
  const bossRing = float(1).sub(smoothstep(float(4.6), float(6.4), bossDist));
  const bossRune = smoothstep(float(0.18), float(0.02), abs(bossDist.sub(3.85)));

  // West Charm Grove sacred circle (center -12.6, 2.8)
  const wdx = wx.add(12.6);
  const wdz = wz.sub(2.8);
  const westCircle = float(1).sub(smoothstep(float(2.2), float(3.4), wdx.mul(wdx).add(wdz.mul(wdz)).sqrt()));

  // East Watchtower shrine terrace (center 12.6, -5.8)
  const edx = wx.sub(12.6);
  const edz = wz.add(5.8);
  const eastCircle = float(1).sub(smoothstep(float(2.2), float(3.4), edx.mul(edx).add(edz.mul(edz)).sqrt()));

  // Whispering Pond sandy shore bank (center -2.65, 3.6)
  const pdx = wx.add(2.65);
  const pdz = wz.sub(3.6);
  const pondBank = float(1).sub(smoothstep(float(1.65), float(2.55), pdx.mul(pdx).add(pdz.mul(pdz)).sqrt()));

  const totalPath = clamp(pathMask.add(westPath).add(eastPath), float(0), float(1));
  const totalPlazas = clamp(bossRing.add(westCircle).add(eastCircle), float(0), float(1));

  let col = mix(lawn, color('#dfcfa9'), pondBank.mul(0.8));
  col = mix(col, flagstone, totalPath.mul(0.76));
  col = mix(col, mix(flagstone, color('#dfd3e3'), float(0.22)), totalPlazas.mul(0.84));
  // Subtle inlaid gold ring in the Warden's sanctuary
  col = mix(col, color('#f0d08a'), bossRune.mul(0.5));

  mat.colorNode = col;
  // Soft emissive shimmer on the sanctuary rune circle
  mat.emissiveNode = color('#d9b6ff').mul(bossRune.mul(sin(time.mul(1.8)).mul(0.15).add(0.22)));
  return mat;
}

/**
 * Stylized TSL water with animated dual-layer Voronoi caustics, radial depth ramp,
 * shoreline foam rings, Fresnel sky sheen, sun sparkles, and reactive proximity/rain ripples.
 */
export function waterMaterial(
  atmo: AtmosphereUniforms,
  centerX: number,
  centerZ: number,
  radius: number,
  /** Shore gradient in mesh-local XZ so one material can be shared by several pools. */
  localShore = false,
): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({
    transparent: true,
    roughness: 0.14,
    metalness: 0.04,
    depthWrite: false,
  });

  const relX = localShore ? positionLocal.x : positionWorld.x.sub(float(centerX));
  const relZ = localShore ? positionLocal.z : positionWorld.z.sub(float(centerZ));
  const radial = clamp(relX.mul(relX).add(relZ.mul(relZ)).sqrt().div(float(radius)), float(0), float(1));

  // Gentle vertex wave displacement
  const waveH = sin(time.mul(1.8).add(positionLocal.x.mul(2.1)).add(positionLocal.z.mul(1.6)))
    .mul(0.022)
    .add(cos(time.mul(2.4).sub(positionLocal.z.mul(2.8))).mul(0.014));
  mat.positionNode = positionLocal.add(vec3(float(0), waveH, float(0)));

  // Dual-layer procedural cellular caustics (analytical interference grid — fast & crisp on WebGPU & WebGL2)
  const c1x = positionWorld.x.mul(2.7).add(time.mul(0.45));
  const c1z = positionWorld.z.mul(2.7).sub(time.mul(0.32));
  const causticA = abs(sin(c1x.add(sin(c1z.mul(1.3)))).add(cos(c1z.sub(cos(c1x.mul(1.1)))))).mul(0.5);

  const c2x = positionWorld.x.mul(3.6).sub(time.mul(0.38));
  const c2z = positionWorld.z.mul(3.6).add(time.mul(0.51));
  const causticB = abs(sin(c2x.sub(cos(c2z.mul(1.2)))).add(cos(c2z.add(sin(c2x.mul(1.4)))))).mul(0.5);

  const causticNet = pow(clamp(float(1).sub(min(causticA, causticB)), float(0), float(1)), float(4.0));

  // Shallow-to-deep radial gradient
  const depthCol = mix(atmo.waterDeep, atmo.waterShallow, smoothstep(float(0.15), float(0.95), radial));

  // Animated shoreline foam ring
  const shoreWob = sin(time.mul(2.1).add(relX.mul(4.5)).add(relZ.mul(4.1))).mul(0.035);
  const shoreFoam = smoothstep(float(0.82), float(0.95), radial.add(shoreWob));

  // Reactive ripple from player proximity or rain drops
  const rdx = positionWorld.x.sub(atmo.rippleCenter.x);
  const rdz = positionWorld.z.sub(atmo.rippleCenter.z);
  const rDist = rdx.mul(rdx).add(rdz.mul(rdz)).sqrt();
  const rippleWave = sin(rDist.mul(14.0).sub(atmo.rippleTime.mul(7.0)))
    .mul(0.5)
    .add(0.5);
  const rippleMask = smoothstep(float(1.6), float(0.0), rDist)
    .mul(smoothstep(float(2.2), float(0.0), atmo.rippleTime))
    .mul(smoothstep(float(0.62), float(0.95), rippleWave));

  // Raindrop rings during Sunshower mood
  const rainGrid = sin(positionWorld.x.mul(9.0).add(time.mul(5.0)))
    .mul(cos(positionWorld.z.mul(9.0).sub(time.mul(4.3))));
  const rainRing = smoothstep(float(0.86), float(0.99), rainGrid).mul(atmo.rainAmount).mul(0.55);

  // Fresnel sky reflection & crisp specular glints
  const ndotv = clamp(dot(normalView.normalize(), positionViewDirection.normalize()), float(0), float(1));
  const fresnel = pow(float(1).sub(ndotv), float(2.5));
  const sparkle = pow(
    clamp(sin(positionWorld.x.mul(6.5).add(time.mul(2.3))).mul(cos(positionWorld.z.mul(5.8).sub(time.mul(1.9)))), float(0), float(1)),
    float(8.0),
  );

  let waterCol: Node<'vec3'> = mix(depthCol, atmo.causticColor, causticNet.mul(0.58));
  waterCol = mix(waterCol, atmo.waterFoam, clamp(shoreFoam.mul(0.82).add(rippleMask.mul(0.65)).add(rainRing), float(0), float(1)));
  waterCol = mix(waterCol, atmo.rimColor, fresnel.mul(0.35));

  mat.colorNode = waterCol;
  // Caustic glints & sparkles emit gently into the MRT emissive buffer for subtle bloom!
  mat.emissiveNode = atmo.causticColor.mul(
    causticNet.mul(0.28).add(sparkle.mul(0.65)).add(rippleMask.mul(0.35)),
  );
  mat.opacityNode = mix(float(0.86), float(0.96), shoreFoam);
  return mat;
}

/**
 * Orthographic-safe volumetric god-ray sunbeam shader.
 * Soft Fresnel edge fade, vertical taper, and drifting luminous dust streaks.
 * Uses MeshBasicNodeMaterial so translucent beams stay delicate and never blow out MRT bloom.
 */
export function volumetricShaftMaterial(atmo: AtmosphereUniforms): THREE.MeshBasicNodeMaterial {
  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const vUv = uv();
  const ndotv = abs(dot(normalView.normalize(), positionViewDirection.normalize()));
  const edgeFade = pow(clamp(ndotv, float(0), float(1)), float(2.2));
  const vertFade = smoothstep(float(0.0), float(0.22), vUv.y).mul(smoothstep(float(1.0), float(0.28), vUv.y));
  const streak = sin(vUv.x.mul(18.84).add(time.mul(0.35)))
    .mul(0.35)
    .add(sin(vUv.x.mul(31.4).sub(time.mul(0.22))).mul(0.2))
    .add(0.55);

  const alpha = edgeFade.mul(vertFade).mul(streak).mul(atmo.rayStrength).mul(0.18);
  mat.colorNode = atmo.rayColor;
  mat.opacityNode = clamp(alpha, float(0), float(0.22));
  return mat;
}

/** Soft drifting diorama ground mist ribbon for ponds, ruins, and boss sanctuary. */
export function groundMistMaterial(atmo: AtmosphereUniforms): THREE.MeshBasicNodeMaterial {
  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const vUv = uv();
  const radial = float(1).sub(smoothstep(float(0.18), float(0.5), vUv.sub(vec2(0.5, 0.5)).length()));
  const drift = sin(positionWorld.x.mul(0.65).add(time.mul(0.28)))
    .mul(cos(positionWorld.z.mul(0.55).sub(time.mul(0.22))))
    .mul(0.35)
    .add(0.65);

  const alpha = radial.mul(drift).mul(atmo.mistStrength).mul(0.42);
  mat.colorNode = atmo.mistColor;
  mat.opacityNode = clamp(alpha, float(0), float(0.42));
  return mat;
}

/** High-contrast accessible enemy attack telegraph ring with sharp outer warning border. */
export function ringMaterial(hex: string, fill: Node<'float'>, atmo?: AtmosphereUniforms): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({
    transparent: true,
    depthWrite: false,
    roughness: 1,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const dist = uv().sub(vec2(0.5, 0.5)).length().mul(2);
  const inner = step(dist, fill).mul(0.38);
  const border = smoothstep(float(0.88), float(0.95), dist).mul(step(dist, float(1.0)));
  const hcBoost = atmo ? atmo.highContrast.mul(0.35) : float(0);
  const base = color(hex);
  const rimCol = mix(base, color('#fff4c8'), border.mul(0.6));
  mat.colorNode = vec3(0, 0, 0);
  mat.emissiveNode = rimCol.mul(float(1.15).add(border.mul(0.55)));
  mat.opacityNode = clamp(inner.add(border.mul(0.88)).add(hcBoost.mul(step(dist, float(1.0)))), float(0), float(0.95));
  return mat;
}

/** Emissive sword crescent slash trail with radial glow & tapered fade. */
export function slashArcMaterial(colorNode: Node<'vec3'> | Node<'color'>): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({
    transparent: true,
    depthWrite: false,
    roughness: 1,
    metalness: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const vUv = uv();
  // vUv.x along arc (0..1), vUv.y radial (0 inner .. 1 outer)
  const edge = smoothstep(float(0.0), float(0.75), vUv.y).mul(smoothstep(float(1.0), float(0.84), vUv.y));
  const tail = smoothstep(float(0.0), float(0.6), vUv.x).mul(smoothstep(float(1.0), float(0.86), vUv.x));
  const alpha = edge.mul(tail);
  mat.colorNode = vec3(0, 0, 0);
  mat.emissiveNode = mix(colorNode, color('#ffffff'), smoothstep(float(0.65), float(0.95), vUv.y)).mul(1.85);
  mat.opacityNode = alpha.mul(0.92);
  return mat;
}

export function pulseMaterial(hex: string, glow: string, strength = 0.85): THREE.MeshToonNodeMaterial {
  const mat = toonMaterial(hex, { rim: 0.35 });
  const beat = sin(time.mul(2.8)).mul(0.5).add(0.5);
  mat.emissiveNode = color(glow).mul(beat.mul(strength).add(0.25));
  return mat;
}

export function emissiveCrystalMaterial(hex: string, glow: string, pulseSpeed = 2.4): THREE.MeshToonNodeMaterial {
  const mat = toonMaterial(hex, { rim: 0.45 });
  const beat = sin(time.mul(pulseSpeed).add(positionWorld.y.mul(2.0))).mul(0.45).add(0.65);
  mat.emissiveNode = color(glow).mul(beat.mul(1.35));
  return mat;
}

export function shade(mesh: THREE.Mesh, cast = true): THREE.Mesh {
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  return mesh;
}
