/**
 * Configuração declarativa da Campanha do PEDRINHO 3D:
 * - 4 Grandes Fases temáticas do Sertão (espelhando os 4 climas de GameEngine).
 * - 20 Níveis por Fase (total de 80 níveis progressivos) + Modo Infinito.
 */

export const PHASES = [
  {
    index: 0,
    id: 'manha',
    name: 'Fase 1 • Manhã no Sertão',
    shortName: 'Fase 1',
    subtitle: 'Estrada da Caatinga',
    badge: '☀️ Manhã',
    aggressionBase: 0.0,
    baseSpeedStart: 15.5,
    speedPerLevel: 0.22,
  },
  {
    index: 1,
    id: 'sol',
    name: 'Fase 2 • Sol a Pino',
    shortName: 'Fase 2',
    subtitle: 'Vale dos Mandacarus',
    badge: '🔥 Sol Forte',
    aggressionBase: 0.35,
    baseSpeedStart: 18.2,
    speedPerLevel: 0.24,
  },
  {
    index: 2,
    id: 'pordosol',
    name: 'Fase 3 • Pôr do Sol',
    shortName: 'Fase 3',
    subtitle: 'Serra da Seca',
    badge: '🌅 Entardecer',
    aggressionBase: 0.70,
    baseSpeedStart: 20.8,
    speedPerLevel: 0.25,
  },
  {
    index: 3,
    id: 'luar',
    name: 'Fase 4 • Luar do Sertão',
    shortName: 'Fase 4',
    subtitle: 'Sertão Brabo',
    badge: '🌙 Luar',
    aggressionBase: 1.0,
    baseSpeedStart: 23.2,
    speedPerLevel: 0.26,
  },
];

export const LEVELS_PER_PHASE = 20;
export const TOTAL_LEVELS = PHASES.length * LEVELS_PER_PHASE;

function pickLevelRewardItem(phaseIdx, levelInPhase) {
  if (phaseIdx === 0) {
    if (levelInPhase === 10) return 'milk';
    if (levelInPhase === 20) return 'shield';
    return null;
  }
  if (phaseIdx === 1) {
    if (levelInPhase === 10) return 'doubleJump';
    if (levelInPhase === 20) return 'dog';
    return null;
  }
  if (levelInPhase === 10) return 'doubleJump';
  if (levelInPhase === 15) return 'dog';
  if (levelInPhase === 20) return 'dende';
  return null;
}

export const STAGE_LEVELS = (() => {
  const list = [];
  for (let p = 0; p < PHASES.length; p++) {
    const phase = PHASES[p];
    const startDist = 300 + p * 100; // 300m, 400m, 500m, 600m -> sempre até o máximo fixo de 1000m
    for (let l = 1; l <= LEVELS_PER_PHASE; l++) {
      const globalLevel = p * LEVELS_PER_PHASE + l;
      const ratio = (l - 1) / (LEVELS_PER_PHASE - 1);
      const targetDist = Math.min(1000, Math.round((startDist + ratio * (1000 - startDist)) / 10) * 10);
      const targetCoins = Math.round(12 + p * 5 + ratio * (24 + p * 4));
      const baseSpeed = Number((phase.baseSpeedStart + (l - 1) * phase.speedPerLevel).toFixed(2));
      const aggressionLevel = Number(Math.min(1, phase.aggressionBase + ((l - 1) / LEVELS_PER_PHASE) * 0.25).toFixed(2));
      const rewardCoins = 14 + p * 12 + Math.floor(l * 1.5);
      const rewardItem = pickLevelRewardItem(p, l);

      list.push({
        globalLevel,
        phaseIndex: p,
        levelInPhase: l,
        phaseName: phase.name,
        phaseShort: phase.shortName,
        phaseBadge: phase.badge,
        targetDist,
        targetCoins,
        baseSpeed,
        aggressionLevel,
        rewardCoins,
        rewardItem,
      });
    }
  }
  return list;
})();

export function getStageLevel(globalLevel) {
  const clamped = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(Number(globalLevel) || 1)));
  return STAGE_LEVELS[clamped - 1];
}

export function getPhaseInfo(phaseIndex) {
  const clamped = Math.max(0, Math.min(PHASES.length - 1, Math.floor(Number(phaseIndex) || 0)));
  return PHASES[clamped];
}

export function getRewardItemLabel(itemKey) {
  if (itemKey === 'dog') return '+1 🐕 Boca-preta';
  if (itemKey === 'dende') return '+1 🍶 Dendê Raro';
  if (itemKey === 'doubleJump') return '+1 🦘 Pulo Duplo';
  if (itemKey === 'milk') return '+1 🥛 Leite Forte';
  if (itemKey === 'mount') return '+1 🐴 Montaria';
  if (itemKey === 'shield') return '+1 👒 Escudo';
  return '';
}
