import * as THREE from 'three/webgpu';
import type { UniformNode } from 'three/webgpu';
import { uniform } from 'three/tsl';

export type MoodId = 'morning' | 'dusk' | 'moonlit' | 'sunshower';

export type WeatherMode = 'petals' | 'leaves' | 'fireflies' | 'rain';

export interface MoodSpec {
  id: MoodId;
  name: string;
  tagline: string;
  sky: string;
  fog: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  sunOffset: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimStrength: number;
  shadowLift: string;
  waterShallow: string;
  waterDeep: string;
  waterFoam: string;
  causticColor: string;
  rayColor: string;
  rayStrength: number;
  mistColor: string;
  mistStrength: number;
  grassBase: string;
  grassTip: string;
  grassSunlit: string;
  bloomStrength: number;
  gradeShadow: string;
  gradeHighlight: string;
  gradeSaturation: number;
  gradeContrast: number;
  exposure: number;
  weather: WeatherMode;
  particleColorA: string;
  particleColorB: string;
}

export const MOODS: readonly MoodSpec[] = [
  {
    id: 'morning',
    name: 'Morning Glade',
    tagline: 'Sunlit dew & drifting blossom petals',
    sky: '#bfe3fc',
    fog: '#d7eefc',
    fogDensity: 0.015,
    sunColor: '#fff6e4',
    sunIntensity: 2.35,
    sunOffset: [8.5, 16.5, 6.2],
    hemiSky: '#fff8ec',
    hemiGround: '#82b98a',
    hemiIntensity: 0.92,
    rimColor: '#fff2cc',
    rimStrength: 0.28,
    shadowLift: '#262b4d',
    waterShallow: '#7fd6df',
    waterDeep: '#35889c',
    waterFoam: '#f5fdff',
    causticColor: '#d9fbff',
    rayColor: '#fff2c9',
    rayStrength: 0.34,
    mistColor: '#e9f7ff',
    mistStrength: 0.2,
    grassBase: '#5fa86c',
    grassTip: '#b4e491',
    grassSunlit: '#e9f5a8',
    bloomStrength: 0.58,
    gradeShadow: '#8aa4d6',
    gradeHighlight: '#fff6e0',
    gradeSaturation: 1.08,
    gradeContrast: 1.04,
    exposure: 1.05,
    weather: 'petals',
    particleColorA: '#ffd0de',
    particleColorB: '#fff1b5',
  },
  {
    id: 'dusk',
    name: 'Amber Dusk',
    tagline: 'Golden-hour sunbeams & early fireflies',
    sky: '#f3bfa0',
    fog: '#f5ccb0',
    fogDensity: 0.018,
    sunColor: '#ffb770',
    sunIntensity: 2.5,
    sunOffset: [12.5, 11.5, 7.8],
    hemiSky: '#ffd9b8',
    hemiGround: '#7a6f86',
    hemiIntensity: 0.85,
    rimColor: '#ffca7a',
    rimStrength: 0.42,
    shadowLift: '#3b2448',
    waterShallow: '#8ac5be',
    waterDeep: '#3a5d7c',
    waterFoam: '#ffecd4',
    causticColor: '#ffe0a8',
    rayColor: '#ffc97a',
    rayStrength: 0.52,
    mistColor: '#ffdcc0',
    mistStrength: 0.26,
    grassBase: '#68935c',
    grassTip: '#d4c974',
    grassSunlit: '#ffe292',
    bloomStrength: 0.72,
    gradeShadow: '#8c6aa8',
    gradeHighlight: '#ffd8a3',
    gradeSaturation: 1.14,
    gradeContrast: 1.07,
    exposure: 1.04,
    weather: 'leaves',
    particleColorA: '#ffab66',
    particleColorB: '#ffe285',
  },
  {
    id: 'moonlit',
    name: 'Moonlit Dew',
    tagline: 'Silver moonbeams & glowing fireflies',
    sky: '#2c375e',
    fog: '#35436e',
    fogDensity: 0.02,
    sunColor: '#c9e0ff',
    sunIntensity: 1.75,
    sunOffset: [-9.0, 15.5, 7.0],
    hemiSky: '#7d98d6',
    hemiGround: '#324a5e',
    hemiIntensity: 0.78,
    rimColor: '#9ce6ff',
    rimStrength: 0.48,
    shadowLift: '#181f3d',
    waterShallow: '#5ba8bf',
    waterDeep: '#1d3d61',
    waterFoam: '#d0f4ff',
    causticColor: '#8ef5ff',
    rayColor: '#a6dcff',
    rayStrength: 0.46,
    mistColor: '#7ea5d6',
    mistStrength: 0.34,
    grassBase: '#3a6b6e',
    grassTip: '#75bda6',
    grassSunlit: '#a8f0da',
    bloomStrength: 0.92,
    gradeShadow: '#5572b8',
    gradeHighlight: '#c9ecff',
    gradeSaturation: 1.12,
    gradeContrast: 1.1,
    exposure: 1.08,
    weather: 'fireflies',
    particleColorA: '#9effc8',
    particleColorB: '#ffe98a',
  },
  {
    id: 'sunshower',
    name: 'Sunshower Mist',
    tagline: 'Emerald rain streaks & pond ripples',
    sky: '#9bc9cf',
    fog: '#aed4d6',
    fogDensity: 0.021,
    sunColor: '#e9f6e8',
    sunIntensity: 1.85,
    sunOffset: [7.0, 17.0, -4.5],
    hemiSky: '#d4ecee',
    hemiGround: '#598a74',
    hemiIntensity: 1.0,
    rimColor: '#c4f5f0',
    rimStrength: 0.32,
    shadowLift: '#213a45',
    waterShallow: '#6cc8c4',
    waterDeep: '#286c78',
    waterFoam: '#e4fbfc',
    causticColor: '#b7f5f2',
    rayColor: '#d7f7eb',
    rayStrength: 0.28,
    mistColor: '#cfe9ea',
    mistStrength: 0.36,
    grassBase: '#4c9966',
    grassTip: '#92d699',
    grassSunlit: '#ccf0ba',
    bloomStrength: 0.62,
    gradeShadow: '#6498a6',
    gradeHighlight: '#e8fff5',
    gradeSaturation: 1.1,
    gradeContrast: 1.05,
    exposure: 1.02,
    weather: 'rain',
    particleColorA: '#d4f4ff',
    particleColorB: '#9ee8df',
  },
] as const;

export function moodById(id: MoodId): MoodSpec {
  return MOODS.find((m) => m.id === id) ?? MOODS[0];
}

export function moodForSeed(seed: number): MoodSpec {
  const idx = Math.abs(seed) % MOODS.length;
  return MOODS[idx];
}

/** Shared TSL uniform bundle driven live by the active run mood. */
export interface AtmosphereUniforms {
  rimColor: UniformNode<'color', THREE.Color>;
  rimStrength: UniformNode<'float', number>;
  shadowLift: UniformNode<'color', THREE.Color>;
  waterShallow: UniformNode<'color', THREE.Color>;
  waterDeep: UniformNode<'color', THREE.Color>;
  waterFoam: UniformNode<'color', THREE.Color>;
  causticColor: UniformNode<'color', THREE.Color>;
  rayColor: UniformNode<'color', THREE.Color>;
  rayStrength: UniformNode<'float', number>;
  mistColor: UniformNode<'color', THREE.Color>;
  mistStrength: UniformNode<'float', number>;
  grassBase: UniformNode<'color', THREE.Color>;
  grassTip: UniformNode<'color', THREE.Color>;
  grassSunlit: UniformNode<'color', THREE.Color>;
  gradeShadow: UniformNode<'color', THREE.Color>;
  gradeHighlight: UniformNode<'color', THREE.Color>;
  gradeSaturation: UniformNode<'float', number>;
  gradeContrast: UniformNode<'float', number>;
  rippleCenter: UniformNode<'vec3', THREE.Vector3>;
  rippleTime: UniformNode<'float', number>;
  rainAmount: UniformNode<'float', number>;
  highContrast: UniformNode<'float', number>;
}

export function createAtmosphereUniforms(initial: MoodSpec): AtmosphereUniforms {
  return {
    rimColor: uniform(new THREE.Color(initial.rimColor)),
    rimStrength: uniform(initial.rimStrength),
    shadowLift: uniform(new THREE.Color(initial.shadowLift)),
    waterShallow: uniform(new THREE.Color(initial.waterShallow)),
    waterDeep: uniform(new THREE.Color(initial.waterDeep)),
    waterFoam: uniform(new THREE.Color(initial.waterFoam)),
    causticColor: uniform(new THREE.Color(initial.causticColor)),
    rayColor: uniform(new THREE.Color(initial.rayColor)),
    rayStrength: uniform(initial.rayStrength),
    mistColor: uniform(new THREE.Color(initial.mistColor)),
    mistStrength: uniform(initial.mistStrength),
    grassBase: uniform(new THREE.Color(initial.grassBase)),
    grassTip: uniform(new THREE.Color(initial.grassTip)),
    grassSunlit: uniform(new THREE.Color(initial.grassSunlit)),
    gradeShadow: uniform(new THREE.Color(initial.gradeShadow)),
    gradeHighlight: uniform(new THREE.Color(initial.gradeHighlight)),
    gradeSaturation: uniform(initial.gradeSaturation),
    gradeContrast: uniform(initial.gradeContrast),
    rippleCenter: uniform(new THREE.Vector3(-2.55, 0, 3.55)),
    rippleTime: uniform(10),
    rainAmount: uniform(initial.weather === 'rain' ? 1 : 0),
    highContrast: uniform(0),
  };
}

export function applyMoodToUniforms(u: AtmosphereUniforms, mood: MoodSpec): void {
  u.rimColor.value.set(mood.rimColor);
  u.rimStrength.value = mood.rimStrength;
  u.shadowLift.value.set(mood.shadowLift);
  u.waterShallow.value.set(mood.waterShallow);
  u.waterDeep.value.set(mood.waterDeep);
  u.waterFoam.value.set(mood.waterFoam);
  u.causticColor.value.set(mood.causticColor);
  u.rayColor.value.set(mood.rayColor);
  u.rayStrength.value = mood.rayStrength;
  u.mistColor.value.set(mood.mistColor);
  u.mistStrength.value = mood.mistStrength;
  u.grassBase.value.set(mood.grassBase);
  u.grassTip.value.set(mood.grassTip);
  u.grassSunlit.value.set(mood.grassSunlit);
  u.gradeShadow.value.set(mood.gradeShadow);
  u.gradeHighlight.value.set(mood.gradeHighlight);
  u.gradeSaturation.value = mood.gradeSaturation;
  u.gradeContrast.value = mood.gradeContrast;
  u.rainAmount.value = mood.weather === 'rain' ? 1 : 0;
}
