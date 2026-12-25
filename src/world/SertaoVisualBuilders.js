import { Mesh } from '@babylonjs/core/Meshes/mesh.pure.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.pure.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.pure.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.pure.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.pure.js';

const MeshBuilder = {
  CreateBox,
  CreateCylinder,
  CreateSphere,
};

function makeRand(seed = 1337) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Ruído 2D/3D contínuo e determinístico sem dependências externas para esculpir
 * rochas, barrancos, cascas e relevo orgânico livre de facetas artificiais.
 */
export function fbm3(x, y, z, seed = 1) {
  const p = seed * 0.713;
  const n1 = Math.sin(x * 1.45 + p) * Math.cos(y * 1.32 - p * 0.5) * Math.sin(z * 1.51 + 0.4);
  const n2 = Math.sin(x * 3.1 - z * 2.4 + p * 1.7) * Math.cos(y * 2.9 + x * 1.8) * 0.5;
  const n3 = Math.sin(z * 5.7 + y * 4.8 - x * 3.9 + p * 2.3) * 0.25;
  return (n1 + n2 + n3) / 1.75;
}

/**
 * Converte um array de alturas (grayscale heightfield) em um Normal Map azul-violáceo (tangent-space)
 * pronto para uso como `bumpTexture` no Babylon.js.
 */
function buildNormalMapFromHeightfield(name, heightData, size, strength, scene) {
  const tex = new DynamicTexture(name, { width: size, height: size }, scene, true);
  const ctx = tex.getContext();
  const img = ctx?.createImageData?.(size, size);

  if (img && img.data) {
    const d = img.data;
    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const dx = (heightData[y * size + xp] - heightData[y * size + xm]) * strength;
        const dy = (heightData[yp * size + x] - heightData[ym * size + x]) * strength;
        const nz = 1.0;
        const len = Math.hypot(-dx, -dy, nz) || 1;
        const idx = (y * size + x) * 4;
        d[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
        d[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
        d[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 4;
  tex.update();
  return tex;
}

/**
 * Gera textura difusa orgânica + mapa de relevo (bump) para estradas de terra batida
 * com erosão suave, trilhos compactados, poeira lateral, grãos minerais e fissuras finas.
 */
export function createDetailedRoadTextures(scene, variant = 'sertao') {
  const size = 512;
  const diffTex = new DynamicTexture(`roadDiff_${variant}`, { width: size, height: size }, scene, true);
  const ctx = diffTex.getContext();
  const isRed = variant === 'sertao';
  const rand = makeRand(isRed ? 9127 : 3191);

  // Base cromática orgânica sem chapado uniforme
  const baseGrad = ctx.createLinearGradient(0, 0, size, 0);
  if (isRed) {
    baseGrad.addColorStop(0.0, '#b56e43');
    baseGrad.addColorStop(0.14, '#9e4b28');
    baseGrad.addColorStop(0.5, '#8e3b1d');
    baseGrad.addColorStop(0.86, '#9e4b28');
    baseGrad.addColorStop(1.0, '#b56e43');
  } else {
    baseGrad.addColorStop(0.0, '#b98856');
    baseGrad.addColorStop(0.14, '#a26438');
    baseGrad.addColorStop(0.5, '#95562c');
    baseGrad.addColorStop(0.86, '#a26438');
    baseGrad.addColorStop(1.0, '#b98856');
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Altura para normal map sincronizado com grãos e sulcos
  const hMap = new Float32Array(size * size);
  for (let py = 0; py < size; py++) {
    const vNorm = py / size;
    for (let px = 0; px < size; px++) {
      const uNorm = px / size;
      // 3 trilhos naturais + leve sulco de roda sinuoso ao longo da pista
      const sway = Math.sin(vNorm * Math.PI * 2) * 0.015;
      const trackA = Math.exp(-Math.pow((uNorm - (0.24 + sway)) / 0.065, 2));
      const trackB = Math.exp(-Math.pow((uNorm - (0.50 - sway * 0.6)) / 0.070, 2));
      const trackC = Math.exp(-Math.pow((uNorm - (0.76 + sway)) / 0.065, 2));
      const trackFactor = Math.max(trackA, trackB, trackC);
      const grain = (rand() - 0.5) * 0.28 + Math.sin(px * 0.14 + py * 0.09) * 0.12;
      hMap[py * size + px] = -trackFactor * 0.55 + grain;
    }
  }

  // Sombreamento sutil dos trilhos compactados e ondas suaves de terra batida
  for (const cx of [0.24, 0.5, 0.76]) {
    const g = ctx.createLinearGradient((cx - 0.11) * size, 0, (cx + 0.11) * size, 0);
    const dark = isRed ? 'rgba(66, 22, 9, 0.36)' : 'rgba(72, 36, 15, 0.32)';
    const none = isRed ? 'rgba(66, 22, 9, 0)' : 'rgba(72, 36, 15, 0)';
    g.addColorStop(0, none);
    g.addColorStop(0.5, dark);
    g.addColorStop(1, none);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  // Manchas largas de umidade/poeira suave sem bolinhas visíveis (com wrap vertical contínuo)
  for (let i = 0; i < 190; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 12 + rand() * 34;
    const ry = 18 + rand() * 52;
    const tint = rand();
    ctx.fillStyle = tint < 0.45
      ? (isRed ? 'rgba(116, 46, 22, 0.11)' : 'rgba(122, 70, 34, 0.10)')
      : (isRed ? 'rgba(202, 134, 84, 0.09)' : 'rgba(208, 162, 108, 0.09)');
    for (const dy of [-size, 0, size]) {
      ctx.beginPath();
      ctx.ellipse(x, y + dy, rx, ry, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Micro-textura granular (cascalho fino e areia misturada — tamanho sub-pixel a 1.8px)
  for (let i = 0; i < 9500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 1.4;
    const pick = rand();
    ctx.fillStyle = pick < 0.38
      ? (isRed ? 'rgba(74, 24, 10, 0.24)' : 'rgba(78, 40, 18, 0.22)')
      : pick < 0.78
        ? (isRed ? 'rgba(196, 128, 82, 0.20)' : 'rgba(204, 160, 106, 0.20)')
        : 'rgba(154, 138, 114, 0.22)';
    ctx.fillRect(x, y, r * 1.3, r);
    const ix = Math.min(size - 1, Math.floor(x));
    const iy = Math.min(size - 1, Math.floor(y));
    hMap[iy * size + ix] += pick > 0.7 ? 0.42 : -0.22;
  }

  // Fissuras secas delicadas e contínuas
  ctx.strokeStyle = isRed ? 'rgba(62, 20, 8, 0.22)' : 'rgba(72, 36, 14, 0.20)';
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 65; i++) {
    let sx = rand() * size;
    let sy = rand() * size;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    for (let seg = 0; seg < 4; seg++) {
      sx += (rand() - 0.5) * 18;
      sy += (rand() - 0.5) * 18;
      ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  }

  diffTex.wrapU = Texture.WRAP_ADDRESSMODE;
  diffTex.wrapV = Texture.WRAP_ADDRESSMODE;
  diffTex.anisotropicFilteringLevel = 8;
  diffTex.update();

  const bumpTex = buildNormalMapFromHeightfield(`roadBump_${variant}`, hMap, size, 2.2, scene);
  return { diffuseTex: diffTex, bumpTex };
}

/**
 * Gera texturas ricas para solo seco da Caatinga (manchas de folhas secas, argila rachada e pedrisco).
 */
export function createDetailedGroundTextures(scene, variant = 'sertao') {
  const size = 512;
  const diffTex = new DynamicTexture(`groundDiff_${variant}`, { width: size, height: size }, scene, true);
  const ctx = diffTex.getContext();
  const isRed = variant === 'sertao';
  const rand = makeRand(isRed ? 7411 : 4903);

  ctx.fillStyle = isRed ? '#a85a31' : '#b47b47';
  ctx.fillRect(0, 0, size, size);

  const hMap = new Float32Array(size * size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      hMap[py * size + px] = fbm3(px * 0.04, 0, py * 0.04, isRed ? 3 : 7) * 0.45 + (rand() - 0.5) * 0.25;
    }
  }

  for (let i = 0; i < 480; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 6 + rand() * 24;
    const ry = 4 + rand() * 16;
    const pick = rand();
    ctx.fillStyle = pick < 0.35
      ? (isRed ? 'rgba(130, 62, 28, 0.22)' : 'rgba(148, 90, 44, 0.20)')
      : pick < 0.72
        ? 'rgba(164, 146, 78, 0.16)'
        : 'rgba(128, 118, 98, 0.18)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 7000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 1.8;
    ctx.fillStyle = rand() < 0.5 ? 'rgba(84, 42, 18, 0.20)' : 'rgba(218, 174, 112, 0.18)';
    ctx.fillRect(x, y, r, r);
  }

  diffTex.wrapU = Texture.WRAP_ADDRESSMODE;
  diffTex.wrapV = Texture.WRAP_ADDRESSMODE;
  diffTex.uScale = 5;
  diffTex.vScale = 4;
  diffTex.anisotropicFilteringLevel = 6;
  diffTex.update();

  const bumpTex = buildNormalMapFromHeightfield(`groundBump_${variant}`, hMap, size, 1.8, scene);
  bumpTex.uScale = 5;
  bumpTex.vScale = 4;
  return { diffuseTex: diffTex, bumpTex };
}

/**
 * Gera texturas naturais de rocha arenito estratificada (camadas horizontais e grão mineral).
 */
export function createDetailedRockTextures(scene) {
  const size = 256;
  const diffTex = new DynamicTexture('sertaoRockDiffTex', { width: size, height: size }, scene, true);
  const ctx = diffTex.getContext();
  const rand = makeRand(5521);

  ctx.fillStyle = '#c4724a';
  ctx.fillRect(0, 0, size, size);

  const hMap = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const strata = Math.sin(y * 0.18) * 0.35 + Math.sin(y * 0.45 + 1.1) * 0.18;
    const shade = Math.round(168 + strata * 34);
    ctx.fillStyle = `rgba(${Math.min(255, shade + 26)}, ${Math.max(60, shade - 36)}, ${Math.max(38, shade - 62)}, 0.40)`;
    ctx.fillRect(0, y, size, 2);

    for (let x = 0; x < size; x++) {
      hMap[y * size + x] = strata * 0.6 + fbm3(x * 0.08, y * 0.08, 1, 11) * 0.5 + (rand() - 0.5) * 0.25;
    }
  }

  // Veios e fraturas naturais na pedra
  for (let i = 0; i < 1800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() < 0.5 ? 'rgba(54, 24, 12, 0.22)' : 'rgba(214, 148, 102, 0.16)';
    ctx.fillRect(x, y, 1.5 + rand() * 3, 1 + rand() * 1.5);
  }

  diffTex.wrapU = Texture.WRAP_ADDRESSMODE;
  diffTex.wrapV = Texture.WRAP_ADDRESSMODE;
  diffTex.update();

  const bumpTex = buildNormalMapFromHeightfield('sertaoRockBumpTex', hMap, size, 2.8, scene);
  return { diffuseTex: diffTex, bumpTex };
}

/**
 * Gera textura de madeira envelhecida com nós, veios e desgaste para pinguelas e cercas.
 */
export function createDetailedWoodTextures(scene) {
  const size = 256;
  const diffTex = new DynamicTexture('sertaoWoodDiffTex', { width: size, height: size }, scene, true);
  const ctx = diffTex.getContext();
  const rand = makeRand(6637);

  ctx.fillStyle = '#7e522d';
  ctx.fillRect(0, 0, size, size);

  const hMap = new Float32Array(size * size);
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      const grain = Math.sin(x * 0.35 + fbm3(x * 0.03, y * 0.015, 0, 5) * 4.5);
      hMap[y * size + x] = grain * 0.45 + (rand() - 0.5) * 0.15;
    }
  }

  for (let x = 0; x < size; x += 2) {
    const tone = rand();
    ctx.fillStyle = tone < 0.45 ? 'rgba(58, 34, 16, 0.22)' : 'rgba(164, 118, 72, 0.16)';
    ctx.fillRect(x, 0, 1 + rand() * 2, size);
  }
  // Nós suaves na madeira
  for (let i = 0; i < 6; i++) {
    const kx = rand() * size;
    const ky = rand() * size;
    ctx.strokeStyle = 'rgba(48, 26, 10, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(kx, ky, 4 + rand() * 4, 10 + rand() * 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  diffTex.wrapU = Texture.WRAP_ADDRESSMODE;
  diffTex.wrapV = Texture.WRAP_ADDRESSMODE;
  diffTex.update();

  const bumpTex = buildNormalMapFromHeightfield('sertaoWoodBumpTex', hMap, size, 2.0, scene);
  return { diffuseTex: diffTex, bumpTex };
}

/**
 * Gera textura + bump map ondulado suave para a superfície de água do córrego (com transparência).
 */
export function createDetailedWaterTextures(scene) {
  const size = 256;
  const diffTex = new DynamicTexture('sertaoWaterDiffTex2', { width: size, height: size }, scene, true);
  const ctx = diffTex.getContext();
  const rand = makeRand(2287);

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#18545c');
  grad.addColorStop(0.5, '#246c74');
  grad.addColorStop(1, '#164d55');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Cáusticas suaves e refrações orgânicas sem bandas horizontais
  for (let i = 0; i < 150; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 12 + rand() * 24;
    const ry = 8 + rand() * 16;
    const rot = (rand() - 0.5) * 1.4;
    ctx.fillStyle = rand() < 0.55 ? 'rgba(130, 214, 218, 0.14)' : 'rgba(12, 48, 54, 0.24)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  const hMap = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const angY = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const angX = (x / size) * Math.PI * 2;
      hMap[y * size + x] =
        fbm3(Math.cos(angX) * 1.4, Math.sin(angY) * 1.4, Math.sin(angX) * 1.2 + Math.cos(angY) * 1.2, 17) * 0.65 +
        Math.sin(angX * 2.0 + angY * 3.0) * 0.14;
    }
  }

  diffTex.wrapU = Texture.WRAP_ADDRESSMODE;
  diffTex.wrapV = Texture.WRAP_ADDRESSMODE;
  diffTex.uScale = 3;
  diffTex.vScale = 2;
  diffTex.update();

  const bumpTex = buildNormalMapFromHeightfield('sertaoWaterBumpTex', hMap, size, 1.15, scene);
  bumpTex.uScale = 3;
  bumpTex.vScale = 2;
  return { diffuseTex: diffTex, bumpTex };
}

/**
 * Constrói uma rocha natural estratificada com ruído contínuo 3D e Ambient Occlusion assado nos vértices.
 * Substitui poliedros prismáticos simples mantendo baixa contagem de polígonos (~160 tris).
 */
export function createOrganicRockMesh(
  name,
  scene,
  {
    rx = 1.0,
    ry = 0.85,
    rz = 1.0,
    seed = 1,
    latSteps = 7,
    lonSteps = 10,
    flattenBottom = true,
    baseColor = [0.54, 0.48, 0.44],
    topColor = [1.0, 0.96, 0.91],
    strataColor = [0.84, 0.72, 0.64],
  } = {}
) {
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (let lat = 0; lat <= latSteps; lat++) {
    const v = lat / latSteps;
    const phi = v * Math.PI; // 0 (topo) -> PI (base)
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    for (let lon = 0; lon <= lonSteps; lon++) {
      const u = lon / lonSteps;
      const theta = u * Math.PI * 2;
      const nx = sinPhi * Math.cos(theta);
      const ny = cosPhi;
      const nz = sinPhi * Math.sin(theta);

      // Ruído multi-camada + leve achatamento horizontal de arenito
      const n = fbm3(nx * 1.4, ny * 2.2, nz * 1.4, seed);
      const strataShelf = Math.sin(ny * 7.5 + seed) * 0.08;
      const disp = 1.0 + n * 0.28 + strataShelf;

      let x = nx * rx * disp;
      let y = ny * ry * disp;
      let z = nz * rz * disp;

      if (flattenBottom && y < -ry * 0.32) {
        y = -ry * 0.32 + (y + ry * 0.32) * 0.18;
      }
      positions.push(x, y, z);
      uvs.push(u * 2, v * 1.4);

      // Vertex Color com estratificação e AO natural na base
      const upT = Math.max(0, Math.min(1, (ny + 0.6) / 1.6));
      const strataMix = 0.5 + 0.5 * Math.sin(ny * 9.0 + seed * 1.7);
      const ao = 0.52 + 0.48 * Math.pow(upT, 0.7);
      const r = (baseColor[0] * (1 - upT) + (topColor[0] * (1 - strataMix * 0.35) + strataColor[0] * strataMix * 0.35) * upT) * ao;
      const g = (baseColor[1] * (1 - upT) + (topColor[1] * (1 - strataMix * 0.35) + strataColor[1] * strataMix * 0.35) * upT) * ao;
      const b = (baseColor[2] * (1 - upT) + (topColor[2] * (1 - strataMix * 0.35) + strataColor[2] * strataMix * 0.35) * upT) * ao;
      colors.push(r, g, b, 1);
    }
  }

  const row = lonSteps + 1;
  for (let lat = 0; lat < latSteps; lat++) {
    for (let lon = 0; lon < lonSteps; lon++) {
      const a = lat * row + lon;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      // Winding externo (normais apontam para fora do volume)
      indices.push(a, c, b, b, c, d);
    }
  }

  const normals = [];
  VertexData.ComputeNormals(positions, indices, normals);

  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.uvs = uvs;
  vd.colors = colors;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  mesh.isPickable = false;
  return mesh;
}

/**
 * Constrói arco/portal orgânico do túnel rochoso integrado aos barrancos com aberturas de luz
 * no teto e profundidade sombreada por AO nos vértices.
 */
export function createTunnelVaultSectionMesh(name, scene, {
  zCenter = 12,
  depth = 19.5,
  halfSpan = 4.35,
  archHeight = 5.45,
  seed = 1,
} = {}) {
  const zSteps = 8;
  const arcSteps = 12;
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (let zi = 0; zi <= zSteps; zi++) {
    const v = zi / zSteps;
    const z = zCenter - depth * 0.5 + v * depth;
    const taper = 1.0 - Math.sin(v * Math.PI) * 0.06;
    const entryFade = Math.sin(v * Math.PI); // Entrada e saída descem suavemente nas margens

    for (let ai = 0; ai <= arcSteps; ai++) {
      const u = ai / arcSteps; // 0 (base direita) -> 0.5 (topo arco) -> 1 (base esquerda)
      // Ângulo vai de -0.15 rad a PI + 0.15 rad formando arco abobadado bem aberto
      const ang = -0.12 + u * (Math.PI + 0.24);
      const baseCos = Math.cos(ang);
      const baseSin = Math.sin(ang);

      const n = fbm3(baseCos * 1.9, baseSin * 1.7, z * 0.22, seed);
      const rX = (halfSpan + 0.45 * n) * taper;
      const rY = (archHeight - (1 - entryFade) * 0.35 + 0.42 * n);

      const x = baseCos * rX;
      const y = Math.max(-0.55, baseSin * rY + 0.55);

      positions.push(x, y, z);
      uvs.push(u * 2.5, v * 2.0);

      // Interior mais sombreado perto das frestas; bordas aquecidas pelo sol externo
      const depthDark = 0.56 + 0.44 * (1 - entryFade * 0.65);
      const heightLight = 0.72 + 0.28 * Math.max(0, baseSin);
      const strata = 0.88 + 0.12 * Math.sin(y * 3.8 + n * 2.0);
      const shade = depthDark * heightLight * strata;
      colors.push(0.95 * shade, 0.76 * shade, 0.66 * shade, 1);
    }
  }

  const row = arcSteps + 1;
  for (let zi = 0; zi < zSteps; zi++) {
    for (let ai = 0; ai < arcSteps; ai++) {
      const a = zi * row + ai;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      // Winding voltado PARA DENTRO do arco (visível ao jogador dentro do túnel)
      indices.push(a, b, c, b, d, c);
    }
  }

  const normals = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.uvs = uvs;
  vd.colors = colors;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  mesh.isPickable = false;
  return mesh;
}

/**
 * Constrói serrote / chapada nordestina contínua com camadas de arenito e crista irregular,
 * eliminando silhuetas de cones artificiais no horizonte.
 */
export function createStratifiedSerroteMesh(name, scene, {
  radiusX = 7.8,
  radiusZ = 12.2,
  height = 5.8,
  seed = 1,
} = {}) {
  const rings = 5;
  const radialSteps = 12;
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (let ri = 0; ri <= rings; ri++) {
    const v = ri / rings; // 0 (base enterrada) -> 1 (topo plano/irregular da chapada)
    const radiusScale = v < 0.68
      ? 1.0 - v * 0.62
      : v < 0.92
        ? 0.58 - (v - 0.68) * 0.35
        : 0.48 * (1 - (v - 0.92) / 0.08 * 0.65);

    for (let ai = 0; ai <= radialSteps; ai++) {
      const u = ai / radialSteps;
      const ang = u * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const n = fbm3(ca * 1.6, v * 2.5, sa * 1.6, seed);

      const rx = radiusX * radiusScale * (1 + n * 0.24);
      const rz = radiusZ * radiusScale * (1 + n * 0.20);
      const x = ca * rx;
      const z = sa * rz;
      const y = -0.35 + v * height * (1 + (v > 0.75 ? n * 0.09 : n * 0.04));

      positions.push(x, y, z);
      uvs.push(u * 2.0, v * 1.2);

      // Degraus de cor arenito-avermelhado com topo mais claro ao sol e base sombreada
      const ao = 0.62 + 0.38 * Math.pow(v, 0.65);
      const band = Math.sin(v * 14.0 + seed) * 0.08;
      colors.push((0.94 + band) * ao, (0.76 + band * 0.6) * ao, (0.62 + band * 0.4) * ao, 1);
    }
  }

  const row = radialSteps + 1;
  for (let ri = 0; ri < rings; ri++) {
    for (let ai = 0; ai < radialSteps; ai++) {
      const a = ri * row + ai;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const normals = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.uvs = uvs;
  vd.colors = colors;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  mesh.isPickable = false;
  return mesh;
}

/**
 * Constrói árvore retorcida natural da Caatinga com raízes aparentes fincadas no solo,
 * tronco curvo segmentado e galhos assimétricos.
 */
export function buildNaturalCrookedTree(parent, name, scene, barkMat, leafMat, x, y, z, seed = 1, isDry = false) {
  const rand = makeRand(Math.round((seed + Math.abs(x) + Math.abs(z)) * 97));
  const scale = 0.85 + rand() * 0.42;
  const leanDir = x >= 0 ? -1 : 1;

  // Raízes aparentes abraçando e entrando no terreno
  for (let r = 0; r < 3; r++) {
    const rAng = (r / 3) * Math.PI * 2 + rand() * 0.7;
    const rootLeg = MeshBuilder.CreateCylinder(
      `${name}_rt_${r}`,
      { diameterTop: 0.08 * scale, diameterBottom: 0.20 * scale, height: 0.68 * scale, tessellation: 5 },
      scene
    );
    rootLeg.material = barkMat;
    rootLeg.parent = parent;
    rootLeg.position = new Vector3(
      x + Math.cos(rAng) * 0.22 * scale,
      y + 0.14 * scale,
      z + Math.sin(rAng) * 0.22 * scale
    );
    rootLeg.rotation.y = -rAng;
    rootLeg.rotation.z = 0.82;
  }

  // Tronco inferior tortuoso
  const trunk1H = 1.45 * scale;
  const tilt1 = leanDir * (0.14 + rand() * 0.12);
  const trunk1 = MeshBuilder.CreateCylinder(
    `${name}_t1`,
    { diameterTop: 0.22 * scale, diameterBottom: 0.36 * scale, height: trunk1H, tessellation: 7 },
    scene
  );
  trunk1.material = barkMat;
  trunk1.parent = parent;
  trunk1.position = new Vector3(x, y + trunk1H * 0.45, z);
  trunk1.rotation.z = tilt1;
  trunk1.rotation.x = (rand() - 0.5) * 0.12;

  // Tronco superior curvando em direção oposta
  const trunk2H = 1.35 * scale;
  const top1X = x - Math.sin(tilt1) * trunk1H * 0.75;
  const top1Y = y + trunk1H * 0.85;
  const tilt2 = -leanDir * (0.18 + rand() * 0.16);
  const trunk2 = MeshBuilder.CreateCylinder(
    `${name}_t2`,
    { diameterTop: 0.12 * scale, diameterBottom: 0.21 * scale, height: trunk2H, tessellation: 6 },
    scene
  );
  trunk2.material = barkMat;
  trunk2.parent = parent;
  trunk2.position = new Vector3(top1X, top1Y + trunk2H * 0.42, z);
  trunk2.rotation.z = tilt2;

  // 2 galhos secundários assimétricos
  for (let b = 0; b < 2; b++) {
    const bSide = b === 0 ? leanDir : -leanDir;
    const bLen = (0.95 + rand() * 0.45) * scale;
    const branch = MeshBuilder.CreateCylinder(
      `${name}_br_${b}`,
      { diameterTop: 0.05 * scale, diameterBottom: 0.13 * scale, height: bLen, tessellation: 5 },
      scene
    );
    branch.material = barkMat;
    branch.parent = parent;
    branch.position = new Vector3(
      top1X + bSide * 0.32 * scale,
      top1Y + (0.45 + b * 0.38) * scale,
      z + (rand() - 0.5) * 0.35
    );
    branch.rotation.z = -bSide * (0.68 + rand() * 0.25);
    branch.rotation.x = (rand() - 0.5) * 0.35;

    if (!isDry && leafMat) {
      const tuft = MeshBuilder.CreateSphere(
        `${name}_lf_${b}`,
        { diameter: (1.35 + rand() * 0.45) * scale, segments: 6 },
        scene
      );
      tuft.material = leafMat;
      tuft.parent = parent;
      tuft.scaling = new Vector3(1.25, 0.52, 1.15);
      tuft.position = new Vector3(
        top1X + bSide * 0.72 * scale,
        top1Y + (0.95 + b * 0.35) * scale,
        z + (rand() - 0.5) * 0.4
      );
    }
  }

  if (!isDry && leafMat) {
    const mainCrown = MeshBuilder.CreateSphere(
      `${name}_crown`,
      { diameter: 1.95 * scale, segments: 7 },
      scene
    );
    mainCrown.material = leafMat;
    mainCrown.parent = parent;
    mainCrown.scaling = new Vector3(1.35, 0.48, 1.25);
    mainCrown.position = new Vector3(top1X - Math.sin(tilt2) * trunk2H * 0.65, top1Y + trunk2H * 0.92, z);
  }
}
