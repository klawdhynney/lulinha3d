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
  {
    id: 'sertao_lajedo',
    label: 'Região de Lajedo e Pedras',
    weight: 1.0,
    minSpeedFactor: 1.0,
  },
  {
    id: 'sertao_fazenda_roca',
    label: 'Pequenas Propriedades Rurais',
    weight: 0.95,
    minSpeedFactor: 1.0,
  },
  {
    id: 'sertao_mata_fechada',
    label: 'Caatinga Densa e Sombreada',
    weight: 1.0,
    minSpeedFactor: 1.0,
  },
];

export const SERTAO_SEGMENT_METERS = 24;
export const SERTAO_DEFAULT_SPAN_CHUNKS = 45; // 45 x 24m = 1.080m reais jogáveis (>= 1.000m)
export const SERTAO_TOTAL_TARGET_METERS = SERTAO_DEFAULT_SPAN_CHUNKS * SERTAO_SEGMENT_METERS;

/**
 * 5 regiões progressivas distribuídas ao longo dos 1.080m da Estrada do Sertão Nordestino.
 */
export const SERTAO_REGIONS = [
  {
    id: 'caatinga_aberta',
    name: 'Caatinga Aberta',
    badge: '1/5 • Caatinga Aberta',
    startMeters: 0,
    endMeters: 216,
    difficulty: 0.16,
    archetypes: [
      'sertao_plano_curva',
      'sertao_plano_curva',
      'sertao_morro',
      'sertao_fazenda_roca',
      'sertao_desnivel',
      'sertao_rio_pinguela',
    ],
  },
  {
    id: 'lajedo_pedras',
    name: 'Lajedo e Pedras',
    badge: '2/5 • Lajedo e Pedras',
    startMeters: 216,
    endMeters: 432,
    difficulty: 0.38,
    archetypes: [
      'sertao_lajedo',
      'sertao_morro',
      'sertao_desnivel',
      'sertao_tunel_pedra',
      'sertao_estreito_lama',
      'sertao_lajedo',
    ],
  },
  {
    id: 'fazenda_varzea',
    name: 'Propriedades e Riachos',
    badge: '3/5 • Propriedades e Riachos',
    startMeters: 432,
    endMeters: 648,
    difficulty: 0.58,
    archetypes: [
      'sertao_fazenda_roca',
      'sertao_rio_pinguela',
      'sertao_plano_curva',
      'sertao_fazenda_roca',
      'sertao_rio_pinguela',
      'sertao_morro',
    ],
  },
  {
    id: 'mata_densa_lama',
    name: 'Caatinga Densa e Lama',
    badge: '4/5 • Caatinga Densa',
    startMeters: 648,
    endMeters: 864,
    difficulty: 0.78,
    archetypes: [
      'sertao_mata_fechada',
      'sertao_estreito_lama',
      'sertao_desnivel',
      'sertao_rio_pinguela',
      'sertao_tunel_pedra',
      'sertao_mata_fechada',
    ],
  },
  {
    id: 'boqueirao_canyon',
    name: 'Boqueirão Rochoso Final',
    badge: '5/5 • Boqueirão Final',
    startMeters: 864,
    endMeters: 1080,
    difficulty: 1.0,
    archetypes: [
      'sertao_tunel_pedra',
      'sertao_lajedo',
      'sertao_estreito_lama',
      'sertao_rio_pinguela',
      'sertao_morro',
      'sertao_mata_fechada',
    ],
  },
];

export function getSertaoRegionByMeters(meters = 0) {
  const clamped = Math.max(0, Number(meters) || 0);
  const looped = clamped % SERTAO_TOTAL_TARGET_METERS;
  for (const reg of SERTAO_REGIONS) {
    if (looped >= reg.startMeters && looped < reg.endMeters) {
      return reg;
    }
  }
  return SERTAO_REGIONS[SERTAO_REGIONS.length - 1];
}

export const TRACK_BIOMES = {
  classic: {
    id: 'classic',
    name: 'Estrada da Vila',
    shortName: 'Vila Sertaneja',
    badge: '🛤️ Pista Clássica',
    lengthMeters: 168,
    archetypes: ['classic'],
  },
  sertao_brabo: {
    id: 'sertao_brabo',
    name: 'Estrada do Sertão Nordestino (1.080m)',
    shortName: 'Sertão Nordestino',
    badge: '🏜️ Sertão 1.080m',
    lengthMeters: SERTAO_TOTAL_TARGET_METERS,
    defaultSpanChunks: SERTAO_DEFAULT_SPAN_CHUNKS,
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
  lanes = [-2.2, 0, 2.2],
  out = null
) {
  const res = out || {};
  const z = Math.max(0, Math.min(segmentLength, zLocal));
  const u = z / segmentLength;

  if (!archetype || archetype === 'classic') {
    res.y = 0;
    res.slope = 0;
    res.bendX = 0;
    res.inTunnel = false;
    res.onBridge = false;
    res.inWaterHazard = false;
    res.inShallowWater = false;
    res.narrowFactor = 0;
    res.muddy = false;
    return res;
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
  } else if (archetype === 'sertao_lajedo') {
    // Degrau firme de lajedo rochoso natural com platô e suave transição
    const shelf = smoothstep(0.06, 0.34, u) * (1 - smoothstep(0.66, 0.94, u));
    y = 0.92 * shelf + Math.sin(u * Math.PI * 3) * 0.08 * shelf;
    bendX = Math.sin(u * Math.PI * 2) * 0.28 * Math.sin(u * Math.PI);
  } else if (archetype === 'sertao_fazenda_roca') {
    // Estrada rural de pequenas propriedades e currais com suave abaulamento
    const pulse = Math.sin(u * Math.PI);
    y = 0.24 * pulse;
    bendX = Math.sin(u * Math.PI) * 0.32;
  } else if (archetype === 'sertao_mata_fechada') {
    // Vale sombreado pela Caatinga densa com raízes nas margens
    const bowl = smoothstep(0.05, 0.36, u) * (1 - smoothstep(0.64, 0.95, u));
    y = -0.55 * bowl;
    bendX = -Math.sin(u * Math.PI) * 0.30;
    narrowFactor = bowl * 0.30;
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
    } else if (archetype === 'sertao_lajedo') {
      const s2 = smoothstep(0.06, 0.34, u2) * (1 - smoothstep(0.66, 0.94, u2));
      y2 = 0.92 * s2 + Math.sin(u2 * Math.PI * 3) * 0.08 * s2;
    } else if (archetype === 'sertao_fazenda_roca') {
      y2 = 0.24 * Math.sin(u2 * Math.PI);
    } else if (archetype === 'sertao_mata_fechada') {
      y2 = -0.55 * smoothstep(0.05, 0.36, u2) * (1 - smoothstep(0.64, 0.95, u2));
    } else if (archetype === 'sertao_plano_curva') {
      y2 = 0.46 * Math.sin(u2 * Math.PI);
    }
    slope = Math.atan2(y2 - y, eps);
  }

  res.y = y;
  res.slope = slope;
  res.bendX = bendX;
  res.inTunnel = inTunnel;
  res.onBridge = onBridge;
  res.inWaterHazard = inWaterHazard;
  res.inShallowWater = inShallowWater;
  res.narrowFactor = narrowFactor;
  res.muddy = muddy;
  return res;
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
    this._sertaoSpanChunks = SERTAO_DEFAULT_SPAN_CHUNKS; // 45 x 24m = 1.080m reais jogáveis (>= 1.000m)
    this._archetypeCursor = 0;
    this._lastSertaoArchetype = null;
    this._forcedArchetype = null;
    this._sertaoTotalChunksGenerated = 0;
  }

  configure({
    mode = 'alternating',
    startBiome = 'classic',
    classicSpanChunks = 7,
    sertaoSpanChunks = SERTAO_DEFAULT_SPAN_CHUNKS,
  } = {}) {
    this.mode = mode;
    this.activeBiome = mode === 'sertao_only' ? 'sertao_brabo' : mode === 'classic_only' ? 'classic' : startBiome;
    this._classicSpanChunks = Math.max(2, classicSpanChunks);
    this._sertaoSpanChunks = Math.max(4, sertaoSpanChunks);
    this._cycleChunks = 0;
    this._archetypeCursor = 0;
    this._lastSertaoArchetype = null;
    this._forcedArchetype = null;
    this._sertaoTotalChunksGenerated = 0;
  }

  setForcedArchetype(archetypeId = null) {
    this._forcedArchetype = archetypeId || null;
  }

  /**
   * Avança imediatamente para qualquer ponto dos 1.080m da Nova Pista do Sertão (usado no Modo de Teste).
   */
  jumpToSertaoMeters(targetMeters = 0) {
    const safeMeters = Math.max(0, Number(targetMeters) || 0);
    const targetChunk = Math.floor(safeMeters / SERTAO_SEGMENT_METERS);
    this.activeBiome = 'sertao_brabo';
    if (this.mode === 'classic_only') {
      this.mode = 'sertao_only';
    }
    this._cycleChunks = targetChunk % this._sertaoSpanChunks;
    this._sertaoTotalChunksGenerated = targetChunk;
    this._archetypeCursor = targetChunk;
    this._forcedArchetype = null;
    return getSertaoRegionByMeters(safeMeters);
  }

  nextSegmentSpec() {
    const biome = this.activeBiome;
    let archetype = 'classic';
    let region = SERTAO_REGIONS[0];
    let sertaoMeters = 0;
    let sertaoProgress = 0;
    let difficulty = 0.25;

    if (biome === 'sertao_brabo') {
      sertaoMeters = (this._cycleChunks % this._sertaoSpanChunks) * SERTAO_SEGMENT_METERS;
      const spanMeters = Math.max(SERTAO_SEGMENT_METERS, this._sertaoSpanChunks * SERTAO_SEGMENT_METERS);
      // Mapeia proporcionalmente para cobrir todas as 5 regiões mesmo em alternâncias curtas de teste
      const mappedMeters = (sertaoMeters / spanMeters) * SERTAO_TOTAL_TARGET_METERS;
      region = getSertaoRegionByMeters(mappedMeters);
      sertaoProgress = Math.min(1, mappedMeters / SERTAO_TOTAL_TARGET_METERS);
      difficulty = region.difficulty;

      if (this._forcedArchetype) {
        archetype = this._forcedArchetype;
        this._forcedArchetype = null;
      } else {
        const pool = region.archetypes;
        const offset = (this._archetypeCursor + Math.floor(this._sertaoTotalChunksGenerated / pool.length)) % pool.length;
        const altOffset = (offset + 1 + (this._sertaoTotalChunksGenerated % Math.max(1, pool.length - 1))) % pool.length;
        let candidate = pool[(this._sertaoTotalChunksGenerated % 3 === 1) ? altOffset : offset];
        // Evita repetição direta de trechos especiais seguidos (ex: dois túneis ou dois rios colados)
        if (candidate === this._lastSertaoArchetype && pool.length > 1) {
          const nextIdx = (pool.indexOf(candidate) + 1) % pool.length;
          candidate = pool[nextIdx];
        }
        archetype = candidate;
        this._archetypeCursor += 1;
      }
      this._lastSertaoArchetype = archetype;
      this._sertaoTotalChunksGenerated += 1;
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
    } else if (this.mode === 'sertao_only' && this._cycleChunks >= this._sertaoSpanChunks) {
      this._cycleChunks = 0;
    }

    return {
      biome,
      archetype,
      regionId: region.id,
      regionName: region.name,
      regionBadge: region.badge,
      sertaoMeters,
      sertaoProgress,
      difficulty,
      transitionEdge,
    };
  }
}
