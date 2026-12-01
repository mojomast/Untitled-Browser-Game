export type Tune = {
  step: number;
  buffer: number;
  playerHp: number;
  playerRadius: number;
  playerSpeed: number;
  dodgeSpeed: number;
  dodgeTime: number;
  dodgeIFrame: number;
  dodgeCd: number;
  dashStrikeWindow: number;
  spinCd: number;
  spinTime: number;
  javelinCd: number;
  javelinSpeed: number;
  javelinBaseDamage: number;
  hurtTime: number;
  hurtIFrame: number;
  knockDecay: number;
  hitstopLight: number;
  hitstopHeavy: number;
  hitstopCrit: number;
  hitstopKill: number;
  hitstopHurt: number;
  shakeHit: number;
  shakeHeavy: number;
  shakeCrit: number;
  shakeHurt: number;
  shakeSlam: number;
  shakeKill: number;
  comboDecay: number;
  maxComboMult: number;
  pushStep: number;
  pushTime: number;
  camHeight: number;
  camBack: number;
  camFov: number;
  camDamp: number;
  lookAhead: number;
  camPitchLook: number;
};

export const TUNE: Tune = {
  step: 1 / 60,
  buffer: 0.15,

  playerHp: 6,
  playerRadius: 0.42,
  playerSpeed: 6.7,
  dodgeSpeed: 13.4,
  dodgeTime: 0.28,
  dodgeIFrame: 0.22,
  dodgeCd: 0.42,
  dashStrikeWindow: 0.28,
  spinCd: 0.82,
  spinTime: 0.48,
  javelinCd: 1.85,
  javelinSpeed: 17.5,
  javelinBaseDamage: 2,
  hurtTime: 0.2,
  hurtIFrame: 0.65,
  knockDecay: 10.5,

  // Short crisp hitstop (Dead Cells / Hades style: snappy 1-4 frames + brief slow-mo dip on crits/kills)
  hitstopLight: 0.032,
  hitstopHeavy: 0.055,
  hitstopCrit: 0.068,
  hitstopKill: 0.082,
  hitstopHurt: 0.06,

  shakeHit: 0.18,
  shakeHeavy: 0.3,
  shakeCrit: 0.36,
  shakeHurt: 0.36,
  shakeSlam: 0.48,
  shakeKill: 0.42,

  comboDecay: 4.5,
  maxComboMult: 4.0,

  pushStep: 1.75,
  pushTime: 0.15,

  camHeight: 9.4,
  camBack: 7.5,
  camFov: 35,
  camDamp: 5.8,
  lookAhead: 1.25,
  camPitchLook: 0.75,
};
