/**
 * Direção de Arte Unificada — PEDRINHO 3D
 * Fonte única de verdade para paleta cromática, proporções de mundo e orçamento de texturas.
 */

export const ART_DIRECTION = {
  title: 'PEDRINHO 3D — Aventura no Sertão',
  engine: 'Babylon.js 9.39 (Web 3D Mobile Vertical)',
  style: 'Cartoon 3D estilizado, formas orgânicas suaves, alto contraste de leitura em telas pequenas',
  proportions: {
    playerHeightMeters: 1.82,
    laneWidthMeters: 2.2,
    chunkLengthMeters: 24.0,
    collectibleBaseScale: 1.0,
  },
  textureBudgetPx: {
    heroCharacter: 1024,
    propsAndAnimals: 512,
    proceduralRoadAndRock: 512,
    proceduralWoodAndWater: 256,
  },
};

export const SERTAO_PALETTE = {
  hero: {
    shirtRed: '#dc2626',
    backpackGold: '#f59e0b',
    strawHat: '#ead3a8',
    denimBlue: '#2563eb',
    sneakerWhite: '#f8fafc',
  },
  sertaoRoad: {
    edge: '#b56e43',
    mid: '#9e4b28',
    center: '#8e3b1d',
  },
  classicRoad: {
    edge: '#b98856',
    mid: '#a26438',
    center: '#95562c',
  },
  caatinga: {
    cactusGreen: '#2d7a31',
    foliageGreen: '#3e8e41',
    sandstone: '#9c4c2a',
    waterSurface: '#75d6e0',
    waterDeep: '#2c7b88',
  },
  ui: {
    brandRed: '#dc2626',
    brandRedBright: '#ef4444',
    brandGreen: '#16a34a',
    brandGreenBright: '#22c55e',
    goldAccent: '#f59e0b',
    goldBright: '#fbbf24',
    glassDark: 'rgba(15, 23, 42, 0.84)',
    textLight: '#f8fafc',
  },
};
