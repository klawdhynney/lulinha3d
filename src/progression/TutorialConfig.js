/**
 * Configuração declarativa do Tutorial guiado de 500m do PEDRINHO 3D.
 * Alinha obstáculos roteirizados em distância real (reachDist) com sinais visuais
 * de onde passar o dedo (←, →, ↑, ↓, ↑↑), sem instruções escritas em tela.
 */

export const TUTORIAL_TARGET_DIST = 500;
export const TUTORIAL_BASE_SPEED = 15.2;
export const TUTORIAL_FIRST_REWARD_COINS = 25;
export const TUTORIAL_SPAWN_Z = 88;

/**
 * Eventos roteirizados do Tutorial (reachDist = distância em metros quando o elemento chega em z = 0).
 */
export const TUTORIAL_SCRIPT = [
  {
    id: 'dodge_cow',
    step: 1,
    reachDist: 44,
    obstacles: [{ type: 'cow', lane: 1 }],
    coins: { lane: 2, arcHeight: 0.85, count: 4, gapZ: 2.2, tier: 'gold' },
  },
  {
    id: 'dodge_mandacaru_donkey',
    step: 1,
    reachDist: 78,
    obstacles: [
      { type: 'donkey', lane: 1 },
      { type: 'mandacaru', lane: 2 },
    ],
    coins: { lane: 0, arcHeight: 0.85, count: 4, gapZ: 2.2, tier: 'gold' },
  },
  {
    id: 'jump_rocks',
    step: 2,
    reachDist: 122,
    obstacles: [
      { type: 'rock', lane: 0 },
      { type: 'rock', lane: 1 },
      { type: 'rock', lane: 2 },
    ],
    coins: { lane: 1, arcHeight: [0.95, 1.65, 1.88, 1.65, 0.95], count: 5, gapZ: 1.45, offsetZ: -2.4, tier: 'gold' },
  },
  {
    id: 'jump_holes_cactus',
    step: 2,
    reachDist: 168,
    obstacles: [
      { type: 'hole', lane: 0 },
      { type: 'hole', lane: 1 },
      { type: 'cactus_low', lane: 2 },
    ],
    coins: { lane: 1, arcHeight: [0.95, 1.65, 1.88, 1.65, 0.95], count: 5, gapZ: 1.45, offsetZ: -2.4, tier: 'gold' },
  },
  {
    id: 'slide_porteira',
    step: 3,
    reachDist: 218,
    obstacles: [
      { type: 'porteira', lane: 0 },
      { type: 'porteira', lane: 1 },
      { type: 'porteira', lane: 2 },
    ],
    coins: { lane: 1, arcHeight: [0.42, 0.42, 0.42, 0.42], count: 4, gapZ: 1.85, offsetZ: -2.4, tier: 'gold' },
  },
  {
    id: 'slide_branch',
    step: 3,
    reachDist: 262,
    obstacles: [
      { type: 'branch', lane: 0 },
      { type: 'branch', lane: 1 },
      { type: 'branch', lane: 2 },
    ],
    coins: { lane: 1, arcHeight: [0.42, 0.42, 0.42, 0.42], count: 4, gapZ: 1.85, offsetZ: -2.4, tier: 'gold' },
  },
  {
    id: 'powerup_shield',
    step: 4,
    reachDist: 304,
    obstacles: [],
    powerups: [{ type: 'shield', lane: 1 }],
    coins: { lane: 1, arcHeight: 0.95, count: 4, gapZ: 2.0, offsetZ: -8.5, tier: 'gold' },
  },
  {
    id: 'powerup_double_jump',
    step: 4,
    reachDist: 336,
    obstacles: [],
    powerups: [{ type: 'doubleJump', lane: 1 }],
    coins: { lane: 1, arcHeight: 0.95, count: 4, gapZ: 2.0, offsetZ: -8.5, tier: 'gold' },
  },
  {
    id: 'double_jump_challenge',
    step: 4,
    reachDist: 372,
    obstacles: [
      { type: 'goat', lane: 0 },
      { type: 'jumento_branco', lane: 1 },
      { type: 'rock', lane: 2 },
    ],
    coins: { lane: 1, arcHeight: [1.15, 2.2, 2.75, 2.2, 1.15], count: 5, gapZ: 1.55, offsetZ: -2.8, tier: 'blue' },
  },
  {
    id: 'final_acaraje_goat',
    step: 5,
    reachDist: 410,
    obstacles: [{ type: 'goat', lane: 2 }],
    powerups: [{ type: 'acaraje', lane: 1 }],
    coins: { lane: 0, arcHeight: 0.85, count: 4, gapZ: 2.0, offsetZ: -1.5, tier: 'gold' },
  },
  {
    id: 'final_porteira_mix',
    step: 5,
    reachDist: 440,
    obstacles: [
      { type: 'porteira', lane: 0 },
      { type: 'porteira', lane: 1 },
      { type: 'cactus_low', lane: 2 },
    ],
    coins: { lane: 1, arcHeight: [0.42, 0.42, 0.42, 0.42], count: 4, gapZ: 1.8, offsetZ: -2.2, tier: 'gold' },
  },
  {
    id: 'final_sprint_goal',
    step: 5,
    reachDist: 468,
    obstacles: [
      { type: 'cow', lane: 0 },
      { type: 'rock', lane: 1 },
    ],
    coins: { lane: 2, arcHeight: 0.9, count: 5, gapZ: 2.2, offsetZ: -1.0, tier: 'green' },
  },
];

export function getTutorialHitDirection(obsType, laneIndex = 0) {
  if (obsType === 'porteira' || obsType === 'branch') return 'down';
  if (obsType === 'rock' || obsType === 'hole' || obsType === 'cactus_low' || obsType === 'goat') {
    return 'up';
  }
  return laneIndex > 0 ? 'left' : 'right';
}

/**
 * Retorna apenas a direção visual do gesto de dedo para o momento atual da pista.
 * @returns {{ dir: 'left'|'right'|'up'|'down'|'double-up'|'done'|null, urgent: boolean, key: string }}
 */
export function getTutorialGestureState({
  distanceMeters = 0,
  laneIndex = 0,
  playerY = 0,
  isSliding = false,
  hasDoubleJump = false,
  hitObsType = null,
  hitGestureTimer = 0,
} = {}) {
  if (hitGestureTimer > 0 && hitObsType) {
    return {
      dir: getTutorialHitDirection(hitObsType, laneIndex),
      urgent: true,
      key: `hit_${hitObsType}`,
    };
  }

  const d = Math.max(0, Number(distanceMeters) || 0);

  if (d < 46) {
    return {
      dir: laneIndex < 2 ? 'right' : 'done',
      urgent: d >= 22 && laneIndex < 2,
      key: 'dodge_cow',
    };
  }
  if (d >= 46 && d < 80) {
    return {
      dir: laneIndex > 0 ? 'left' : 'done',
      urgent: d >= 56 && laneIndex > 0,
      key: 'dodge_mandacaru',
    };
  }
  if (d >= 84 && d < 124) {
    return {
      dir: playerY > 0.35 ? 'done' : 'up',
      urgent: d >= 96,
      key: 'jump_rocks',
    };
  }
  if (d >= 132 && d < 170) {
    return {
      dir: playerY > 0.35 ? 'done' : 'up',
      urgent: d >= 142,
      key: 'jump_holes',
    };
  }
  if (d >= 178 && d < 220) {
    return {
      dir: isSliding ? 'done' : 'down',
      urgent: d >= 190,
      key: 'slide_porteira',
    };
  }
  if (d >= 226 && d < 264) {
    return {
      dir: isSliding ? 'done' : 'down',
      urgent: d >= 238,
      key: 'slide_branch',
    };
  }
  if (d >= 270 && d < 306) {
    if (laneIndex === 1) return { dir: 'done', urgent: false, key: 'get_shield_ok' };
    return {
      dir: laneIndex < 1 ? 'right' : 'left',
      urgent: false,
      key: 'get_shield',
    };
  }
  if (d >= 310 && d < 338) {
    if (laneIndex === 1) return { dir: 'done', urgent: false, key: 'get_dj_ok' };
    return {
      dir: laneIndex < 1 ? 'right' : 'left',
      urgent: false,
      key: 'get_dj',
    };
  }
  if (d >= 340 && d < 374) {
    if (playerY > 1.85) return { dir: 'done', urgent: false, key: 'double_jump_ok' };
    return {
      dir: laneIndex === 1 || hasDoubleJump ? 'double-up' : 'up',
      urgent: d >= 352,
      key: 'double_jump_challenge',
    };
  }
  if (d >= 380 && d < 412) {
    if (laneIndex === 2) {
      return { dir: playerY > 0.35 ? 'done' : 'up', urgent: true, key: 'final_goat' };
    }
    return {
      dir: laneIndex < 1 ? 'right' : 'done',
      urgent: false,
      key: 'final_acaraje',
    };
  }
  if (d >= 415 && d < 442) {
    if (laneIndex === 2) {
      return { dir: playerY > 0.35 ? 'done' : 'up', urgent: true, key: 'final_mix_up' };
    }
    return { dir: isSliding ? 'done' : 'down', urgent: d >= 420, key: 'final_mix_down' };
  }
  if (d >= 445 && d < 472) {
    if (laneIndex === 0) return { dir: 'right', urgent: true, key: 'final_cow_dodge' };
    if (laneIndex === 1) return { dir: playerY > 0.35 ? 'done' : 'up', urgent: true, key: 'final_rock_jump' };
    return { dir: 'done', urgent: false, key: 'final_sprint_clear' };
  }

  return { dir: null, urgent: false, key: 'sprint_finish' };
}
