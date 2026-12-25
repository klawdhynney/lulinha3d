/**
 * Registro modular de biomas/pistas e perfis matemáticos de relevo 3D para PEDRINHO 3D.
 * Sem dependências do Babylon.js para permitir testes unitários e simulações rápidas em Node.
 */

export const SERTAO_ARCHETYPES = [
  {
    id: 'sertao_morro',
    label: 'Subida e Descida (Morro)',
    weight: 1.0,
    minSpeedFactor: 1.0,
  },
  {
    id: 'sertao_rio_pinguela',
    label: 'Córrego e Pinguelas',
    weight: 1.0,
    minSpeedFactor: 1.0,
  },
  {
    id: 'sertao_tunel_pedra',
    label: 'Túnel Rochoso Natural',
    weight: 1.0,
    minSpeedFactor: 1.0,
  },
  {
    id: 'sertao_desnivel',
    label: 'Descida e Vale de Desnível',
    weight: 1.0,
    minSpeedFactor: 1.0,
  },
  {
    id: 'sertao_estreito_lama',
    label: 'Trecho Estreito, Lama e Raízes',
    weight: 1.0,
    minSpeedFactor: 1.0,
  },
  {
    id: 'sertao_plano_curva',
    label: 'Estrada Vermelha e Fazenda',
    weight: 0.85,
    minSpeedFactor: 1.0,
  },
];

export const TRACK_BIOMES = {
  classic: {
    id: 'classic',
    name: 'Estrada da Vila',
    shortName: 'Vila Sertaneja',
    badge: '🛤️ Pista Clássica',
    archetypes: ['classic'],
  },
  sertao_brabo: {
    id: 'sertao_brabo',
    name: 'Estrada do Sertão Nordestino',
    shortName: 'Sertão Nordestino',
    badge: '🏜️ Nova Pista Sertão',
    archetypes: SERTAO_ARCHETYPES.map((a) => a.id),
  },
};

const _extraBiomes = new Map();

/**
 * Permite registrar futuras pistas e ambientes sem alterar o núcleo da corrida.
 */
export function registerTrackBiome(biomeSpec) {
  if (!biomeSpec || !biomeSpec.id) return false;
  _extraBiomes.set(biomeSpec.id, biomeSpec);
  return true;
}

export function getTrackBiome(id) {
  return TRACK_BIOMES[id] || _extraBiomes.get(id) || TRACK_BIOMES.classic;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Calcula elevação Y(zLocal, xWorld), inclinação (slope), deslocamento lateral visual da estrada (bendX)
 * e estado de rio/pinguela/túnel ao longo de um segmento modular de 24m.
 * TODOS os perfis iniciam em Y=0 (zLocal=0) e encerram em Y=0 (zLocal=segmentLength) com tangente suave,
 * garantindo encaixe perfeito entre qualquer combinação de módulos e transições entre pistas.
 */
export function evaluateSegmentTerrain(
  archetype,
  zLocal,
  xWorld = 0,
  segmentLength = 24,
  bridgeLanes = [0, 1],
  lanes = [-2.2, 0, 2.2]
) {
  const z = Math.max(0, Math.min(segmentLength, zLocal));
  const u = z / segmentLength;

  if (!archetype || archetype === 'classic') {
    return {
      y: 0,
      slope: 0,
      bendX: 0,
      inTunnel: false,
      onBridge: false,
      inWaterHazard: false,
      inShallowWater: false,
      narrowFactor: 0,
      muddy: false,
    };
  }

  let y = 0;
  let bendX = Math.sin(u * Math.PI * 2) * 0.24 * Math.sin(u * Math.PI);
  let inTunnel = false;
  let onBridge = false;
  let inWaterHazard = false;
  let inShallowWater = false;
  let narrowFactor = 0;
  let muddy = false;

  if (archetype === 'sertao_morro') {
    // Subida progressiva até ~62% e descida acentuada envolvente até o fim do módulo
    if (u <= 0.58) {
      const k = smoothstep(0, 0.58, u);
      y = 2.20 * k;
    } else {
      const k = smoothstep(0.58, 1.0, u);
      y = 2.20 * (1 - k);
    }
    bendX = Math.sin(u * Math.PI) * 0.36;
  } else if (archetype === 'sertao_desnivel') {
    // Descida acentuada logo na entrada para um vale de cascalho (-1.45m) com pequeno ressalto na saída
    const dip = Math.sin(smoothstep(0.02, 0.72, u) * Math.PI);
    const bump = Math.sin(smoothstep(0.55, 0.98, u) * Math.PI);
    y = -1.42 * dip + 0.55 * bump;
    bendX = -Math.sin(u * Math.PI * 2) * 0.28 * Math.sin(u * Math.PI);
  } else if (archetype === 'sertao_rio_pinguela') {
    // Córrego cavado entre z=5.5..18.5m; terra afunda para -0.92m enquanto as pinguelas ficam a y=+0.26m
    const bankDip = Math.sin(smoothstep(0.04, 0.96, u) * Math.PI);
    const deepPool = smoothstep(0.18, 0.34, u) * (1 - smoothstep(0.66, 0.82, u));
    const bedY = -0.35 * bankDip - 0.62 * deepPool;
    bendX = 0;

    let nearestIdx = 1;
    let nearestDist = Infinity;
    for (let i = 0; i < lanes.length; i++) {
      const d = Math.abs(xWorld - lanes[i]);
      if (d < nearestDist) {
        nearestDist = d;
        nearestIdx = i;
      }
    }

    const onBridgeZone = z >= 4.2 && z <= 19.8;
    const isBridgeLane = bridgeLanes.includes(nearestIdx) && nearestDist <= 0.78;

    if (onBridgeZone && isBridgeLane) {
      // Tabuado arqueado leve da pinguela de madeira sobre a água
      const spanU = (z - 4.2) / (19.8 - 4.2);
      const deckY = Math.sin(spanU * Math.PI) * 0.28 + 0.14 * smoothstep(0, 0.18, spanU) * (1 - smoothstep(0.82, 1.0, spanU));
      y = Math.max(bedY, deckY);
      onBridge = true;
    } else {
      y = bedY;
      if (z >= 7.2 && z <= 16.8 && !bridgeLanes.includes(nearestIdx)) {
        inWaterHazard = true;
      } else if (z >= 5.5 && z <= 18.5) {
        inShallowWater = true;
      }
    }
  } else if (archetype === 'sertao_tunel_pedra') {
    // Leve rebaixamento firme dentro da passagem rochosa natural
    const floorDip = smoothstep(0.08, 0.32, u) * (1 - smoothstep(0.68, 0.92, u));
    y = -0.38 * floorDip;
    bendX = Math.sin(u * Math.PI) * 0.20;
    inTunnel = z >= 3.2 && z <= 20.8;
    narrowFactor = floorDip * 0.45;
  } else if (archetype === 'sertao_estreito_lama') {
    // Trecho irregular estreito com barrancos próximos e lombadas sutis de lama
    const pulse = Math.sin(u * Math.PI);
    y = 0.32 * pulse + Math.sin(u * Math.PI * 3) * 0.12 * pulse;
    bendX = Math.sin(u * Math.PI * 2) * 0.34 * pulse;
    narrowFactor = pulse;
    muddy = z >= 6.0 && z <= 18.5;
  } else if (archetype === 'sertao_plano_curva') {
    // Terreno rústico com ondulação suave e curva panorâmica de estrada de terra
    const pulse = Math.sin(u * Math.PI);
    y = 0.46 * pulse;
    bendX = Math.sin(u * Math.PI) * 0.48;
  }

  // Derivada numérica limpa para inclinar corpo/sombra sem ruído
  const eps = 0.35;
  let slope = 0;
  if (z + eps <= segmentLength && !onBridge) {
    // Evita recursão infinita usando fórmula leve para declive de terreno
    const u2 = (z + eps) / segmentLength;
    let y2 = y;
    if (archetype === 'sertao_morro') {
      y2 = u2 <= 0.58 ? 2.20 * smoothstep(0, 0.58, u2) : 2.20 * (1 - smoothstep(0.58, 1.0, u2));
    } else if (archetype === 'sertao_desnivel') {
      y2 = -1.42 * Math.sin(smoothstep(0.02, 0.72, u2) * Math.PI) + 0.55 * Math.sin(smoothstep(0.55, 0.98, u2) * Math.PI);
    } else if (archetype === 'sertao_tunel_pedra') {
      y2 = -0.38 * smoothstep(0.08, 0.32, u2) * (1 - smoothstep(0.68, 0.92, u2));
    } else if (archetype === 'sertao_estreito_lama') {
      const p2 = Math.sin(u2 * Math.PI);
      y2 = 0.32 * p2 + Math.sin(u2 * Math.PI * 3) * 0.12 * p2;
    } else if (archetype === 'sertao_plano_curva') {
      y2 = 0.46 * Math.sin(u2 * Math.PI);
    }
    slope = Math.atan2(y2 - y, eps);
  }

  return {
    y,
    slope,
    bendX,
    inTunnel,
    onBridge,
    inWaterHazard,
    inShallowWater,
    narrowFactor,
    muddy,
  };
}

/**
 * Controlador modular de alternância entre pistas/biomas ao longo da corrida.
 * Produz uma transição contínua ao reciclar segmentos na linha do horizonte.
 */
export class BiomeDirector {
  constructor() {
    this.mode = 'alternating'; // 'classic_only' | 'alternating' | 'sertao_only'
    this.activeBiome = 'classic';
    this._cycleChunks = 0;
    this._classicSpanChunks = 7; // ~168m na pista clássica antes de entrar no Sertão
    this._sertaoSpanChunks = 7;  // ~168m no Sertão antes de alternar suavemente de volta
    this._archetypeCursor = 0;
    this._forcedArchetype = null;
  }

  configure({
    mode = 'alternating',
    startBiome = 'classic',
    classicSpanChunks = 7,
    sertaoSpanChunks = 7,
  } = {}) {
    this.mode = mode;
    this.activeBiome = mode === 'sertao_only' ? 'sertao_brabo' : mode === 'classic_only' ? 'classic' : startBiome;
    this._classicSpanChunks = Math.max(2, classicSpanChunks);
    this._sertaoSpanChunks = Math.max(2, sertaoSpanChunks);
    this._cycleChunks = 0;
    this._archetypeCursor = 0;
    this._forcedArchetype = null;
  }

  setForcedArchetype(archetypeId = null) {
    this._forcedArchetype = archetypeId || null;
  }

  nextSegmentSpec() {
    const biome = this.activeBiome;
    let archetype = 'classic';

    if (biome === 'sertao_brabo') {
      if (this._forcedArchetype) {
        archetype = this._forcedArchetype;
        this._forcedArchetype = null;
      } else {
        archetype = SERTAO_ARCHETYPES[this._archetypeCursor % SERTAO_ARCHETYPES.length].id;
        this._archetypeCursor += 1;
      }
    }

    let transitionEdge = 'none';
    this._cycleChunks += 1;
    if (this.mode === 'alternating') {
      const limit = biome === 'classic' ? this._classicSpanChunks : this._sertaoSpanChunks;
      if (this._cycleChunks === 1) {
        transitionEdge = biome === 'sertao_brabo' ? 'enter_sertao' : 'enter_classic';
      }
      if (this._cycleChunks >= limit) {
        this._cycleChunks = 0;
        this.activeBiome = biome === 'classic' ? 'sertao_brabo' : 'classic';
      }
    }

    return {
      biome,
      archetype,
      transitionEdge,
    };
  }
}
