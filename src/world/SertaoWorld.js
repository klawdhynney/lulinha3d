import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.pure.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { LoadAssetContainerAsync, ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import '@babylonjs/loaders/glTF/2.0/glTFLoader.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.pure.js';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder.pure.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.pure.js';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder.pure.js';
import { CreatePolyhedron } from '@babylonjs/core/Meshes/Builders/polyhedronBuilder.pure.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.pure.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.pure.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.pure.js';
import {
  BiomeDirector,
  evaluateSegmentTerrain,
  getTrackBiome,
} from './TrackBiomes.js';

const MeshBuilder = {
  CreateBox,
  CreateCapsule,
  CreateCylinder,
  CreateDisc,
  CreatePolyhedron,
  CreateSphere,
};

const SKY_CELESTIAL_STAGES = [
  {
    pos: new Vector3(-22, 27, 118),
    sun: new Color3(1.0, 0.94, 0.72),
    halo: new Color3(1.0, 0.88, 0.60),
    haloAlpha: 0.24,
    cloud: new Color3(0.98, 0.97, 0.95),
  },
  {
    pos: new Vector3(-4, 34, 118),
    sun: new Color3(1.0, 0.98, 0.84),
    halo: new Color3(1.0, 0.94, 0.70),
    haloAlpha: 0.26,
    cloud: new Color3(1.0, 0.99, 0.97),
  },
  {
    pos: new Vector3(18, 16, 118),
    sun: new Color3(1.0, 0.72, 0.36),
    halo: new Color3(1.0, 0.46, 0.22),
    haloAlpha: 0.34,
    cloud: new Color3(1.0, 0.82, 0.68),
  },
  {
    pos: new Vector3(20, 29, 118),
    sun: new Color3(0.94, 0.96, 1.0),
    halo: new Color3(0.68, 0.78, 1.0),
    haloAlpha: 0.22,
    cloud: new Color3(0.62, 0.68, 0.82),
  },
];

/**
 * Estrada de terra e cenário sólido do Sertão Nordestino usando Object Pooling:
 * - Chão sólido contínuo (estrada de terra batida com marcas de trilha + solo da Caatinga).
 * - Natureza enriquecida: Juazeiros galhados, Ipê-Amarelo, Mulungu, Mandacaru, Palma, Xique-Xique, lajedos e cupinzeiros.
 * - Fauna ambiente: aves planando e pombas asa-branca na beira levantando voo ao passar.
 */
export class SertaoWorld {
  constructor(scene) {
    this.scene = scene;
    this.segmentLength = 24;
    this.segmentCount = 6;
    this.startOffsetZ = -24;
    this.speed = 16;
    this.segments = [];
    this._perchingBirds = [];
    this._roadsideFlocks = [];
    this._flyingBirds = [];
    this._clouds = [];
    this._sunMesh = null;
    this._sunHaloMesh = null;
    this._sunMat = null;
    this._sunHaloMat = null;
    this._nightFactor = 0;
    this._cloudiness = 0;
    this._rainAmount = 0;
    this._stars = [];
    this._starMat = null;
    this._comets = [];
    this._cometMat = null;
    this._rainDrops = [];
    this._rainRoot = null;
    this._homeDiorama = null;
    this._homeAnimals = [];
    this._homePhaseMarkers = [];
    this._homeMode = false;
    this._scenerySlots = [];
    this._sceneryContainers = new Map();
    this._sertaoPool = [];
    this._activeSlots = [];
    this._dustMotes = [];
    this._sertaoWaterTex = null;
    this._time = 0;

    this.biomeDirector = new BiomeDirector();
    this._trackProfile = {
      mode: 'alternating',
      startBiome: 'classic',
      classicSpanChunks: 7,
      sertaoSpanChunks: 7,
    };

    this._materials = this._createMaterials();
    this._createPool();
    this._createSertaoPool();
    this._createDustMotes();
    this.sceneryReady = this._loadSceneryGlbs();
    this._createAmbientBirds();
    this._createSkyClouds();
    this._createSertaoSun();
    this._createNightSky();
    this._createRainSystem();
    this._createHomeDiorama();
    this.reset();
  }

  _createRedSertaoRoadTexture() {
    const size = 512;
    const tex = new DynamicTexture('sertaoRedRoadTex', { width: size, height: size }, this.scene, true);
    const ctx = tex.getContext();

    // Terra avermelhada / laterítica típica do Sertão nordestino
    ctx.fillStyle = '#993e20';
    ctx.fillRect(0, 0, size, size);

    // Trilhos irregulares mais escuros e compactados
    for (const cx of [0.22, 0.5, 0.78]) {
      const grad = ctx.createLinearGradient((cx - 0.13) * size, 0, (cx + 0.13) * size, 0);
      grad.addColorStop(0, 'rgba(92, 30, 12, 0)');
      grad.addColorStop(0.5, 'rgba(76, 26, 10, 0.48)');
      grad.addColorStop(1, 'rgba(92, 30, 12, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }

    // Poeira ocre-avermelhada nas margens
    const edgeL = ctx.createLinearGradient(0, 0, size * 0.16, 0);
    edgeL.addColorStop(0, 'rgba(182, 104, 58, 0.60)');
    edgeL.addColorStop(1, 'rgba(182, 104, 58, 0)');
    ctx.fillStyle = edgeL;
    ctx.fillRect(0, 0, size * 0.16, size);

    const edgeR = ctx.createLinearGradient(size * 0.84, 0, size, 0);
    edgeR.addColorStop(0, 'rgba(182, 104, 58, 0)');
    edgeR.addColorStop(1, 'rgba(182, 104, 58, 0.60)');
    ctx.fillStyle = edgeR;
    ctx.fillRect(size * 0.84, 0, size * 0.16, size);

    let seed = 4242;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 3600; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1.0 + rand() * 3.0;
      const pick = rand();
      ctx.fillStyle = pick < 0.35
        ? 'rgba(74, 24, 10, 0.32)'
        : pick < 0.72
          ? 'rgba(190, 110, 62, 0.25)'
          : 'rgba(132, 118, 96, 0.26)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rachaduras sutis de chão seco batido
    ctx.strokeStyle = 'rgba(64, 22, 10, 0.28)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 38; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (rand() - 0.5) * 32, sy + (rand() - 0.5) * 28);
      ctx.stroke();
    }

    tex.wrapU = Texture.WRAP_ADDRESSMODE;
    tex.wrapV = Texture.WRAP_ADDRESSMODE;
    tex.anisotropicFilteringLevel = 4;
    tex.update();
    return tex;
  }

  _createRedCaatingaTexture() {
    const size = 512;
    const tex = new DynamicTexture('sertaoRedCaatingaTex', { width: size, height: size }, this.scene, true);
    const ctx = tex.getContext();

    ctx.fillStyle = '#a85a31';
    ctx.fillRect(0, 0, size, size);

    let seed = 8181;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 1600; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rx = 2 + rand() * 8;
      const ry = 1.5 + rand() * 5;
      const p = rand();
      ctx.fillStyle = p < 0.4
        ? 'rgba(130, 62, 28, 0.34)'
        : p < 0.78
          ? 'rgba(196, 134, 68, 0.26)'
          : 'rgba(138, 128, 92, 0.28)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    tex.wrapU = Texture.WRAP_ADDRESSMODE;
    tex.wrapV = Texture.WRAP_ADDRESSMODE;
    tex.uScale = 5;
    tex.vScale = 4;
    tex.anisotropicFilteringLevel = 4;
    tex.update();
    return tex;
  }

  _createCreekWaterTexture() {
    const size = 256;
    const tex = new DynamicTexture('sertaoCreekWaterTex', { width: size, height: size }, this.scene, true);
    const ctx = tex.getContext();

    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#2c7e8c');
    grad.addColorStop(0.5, '#3b9aa6');
    grad.addColorStop(1, '#266d7a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(220, 248, 255, 0.34)';
    ctx.lineWidth = 2.2;
    for (let y = 16; y < size; y += 26) {
      ctx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const wy = y + Math.sin((x / size) * Math.PI * 4 + y * 0.2) * 4;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }

    tex.wrapU = Texture.WRAP_ADDRESSMODE;
    tex.wrapV = Texture.WRAP_ADDRESSMODE;
    tex.uScale = 6;
    tex.vScale = 2;
    tex.update();
    this._sertaoWaterTex = tex;
    return tex;
  }

  _createDirtRoadTexture() {
    const size = 1024;
    const tex = new DynamicTexture('sertaoDirtRoadTex', { width: size, height: size }, this.scene, true);
    const ctx = tex.getContext();

    // Base argila avermelhada / ocre quente de estrada de terra batida
    ctx.fillStyle = '#9c5c31';
    ctx.fillRect(0, 0, size, size);

    // Sombreamento sutil demarcando as 3 trilhas naturais
    const trackCenters = [0.24, 0.5, 0.76];
    for (const cx of trackCenters) {
      const grad = ctx.createLinearGradient((cx - 0.14) * size, 0, (cx + 0.14) * size, 0);
      grad.addColorStop(0, 'rgba(92, 46, 20, 0)');
      grad.addColorStop(0.5, 'rgba(84, 42, 18, 0.42)');
      grad.addColorStop(1, 'rgba(92, 46, 20, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }

    // Bordas mais claras e empoeiradas da estrada
    const edgeLeft = ctx.createLinearGradient(0, 0, size * 0.15, 0);
    edgeLeft.addColorStop(0, 'rgba(186, 132, 82, 0.55)');
    edgeLeft.addColorStop(1, 'rgba(186, 132, 82, 0)');
    ctx.fillStyle = edgeLeft;
    ctx.fillRect(0, 0, size * 0.16, size);

    const edgeRight = ctx.createLinearGradient(size * 0.85, 0, size, 0);
    edgeRight.addColorStop(0, 'rgba(186, 132, 82, 0)');
    edgeRight.addColorStop(1, 'rgba(186, 132, 82, 0.55)');
    ctx.fillStyle = edgeRight;
    ctx.fillRect(size * 0.84, 0, size * 0.16, size);

    // Sulcos sutis de roda de carroça e textura de terra compactada
    for (const rx of [0.18, 0.31, 0.69, 0.82]) {
      const rutGrad = ctx.createLinearGradient((rx - 0.025) * size, 0, (rx + 0.025) * size, 0);
      rutGrad.addColorStop(0, 'rgba(68, 34, 14, 0)');
      rutGrad.addColorStop(0.5, 'rgba(68, 34, 14, 0.24)');
      rutGrad.addColorStop(1, 'rgba(68, 34, 14, 0)');
      ctx.fillStyle = rutGrad;
      ctx.fillRect(0, 0, size, size);
    }

    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 8200; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1.2 + rand() * 3.6;
      const pick = rand();
      ctx.fillStyle =
        pick < 0.34
          ? 'rgba(116, 62, 28, 0.30)'
          : pick < 0.70
          ? 'rgba(184, 126, 76, 0.26)'
          : pick < 0.92
          ? 'rgba(216, 172, 120, 0.22)'
          : 'rgba(88, 52, 28, 0.34)';
      ctx.fillRect(x, y, r, r * (1.2 + rand() * 2.4));
    }

    // Pedregulhos visíveis nas bordas da estrada
    for (let i = 0; i < 240; i++) {
      const isLeft = rand() < 0.5;
      const px = isLeft ? rand() * size * 0.14 : size * (0.86 + rand() * 0.14);
      const py = rand() * size;
      const pr = 2.0 + rand() * 3.8;
      ctx.fillStyle = rand() < 0.5 ? 'rgba(142, 118, 92, 0.42)' : 'rgba(96, 72, 52, 0.36)';
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(66, 30, 12, 0.28)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 120; i++) {
      let cx = rand() * size;
      let cy = rand() * size;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 3; s++) {
        cx += (rand() - 0.5) * 52;
        cy += (rand() - 0.5) * 52;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    tex.wrapU = Texture.WRAP_ADDRESSMODE;
    tex.wrapV = Texture.WRAP_ADDRESSMODE;
    tex.vScale = 3.0;
    tex.anisotropicFilteringLevel = 8;
    tex.update();
    return tex;
  }

  _createCaatingaGroundTexture() {
    const size = 1024;
    const tex = new DynamicTexture('sertaoCaatingaTex', { width: size, height: size }, this.scene, true);
    const ctx = tex.getContext();

    ctx.fillStyle = '#bd854d';
    ctx.fillRect(0, 0, size, size);

    let seed = 4242;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Manchas naturais de solo argiloso, areia clara e vegetação rasteira seca
    for (let i = 0; i < 6500; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1.8 + rand() * 7.2;
      const pick = rand();
      ctx.fillStyle =
        pick < 0.34
          ? 'rgba(146, 94, 50, 0.30)'
          : pick < 0.68
          ? 'rgba(214, 166, 106, 0.28)'
          : pick < 0.88
          ? 'rgba(132, 128, 64, 0.20)'
          : 'rgba(166, 138, 96, 0.26)';
      ctx.fillRect(x, y, r, r);
    }

    // Rachaduras de solo seco do sertão
    ctx.strokeStyle = 'rgba(104, 64, 34, 0.22)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 140; i++) {
      let cx = rand() * size;
      let cy = rand() * size;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 3; s++) {
        cx += (rand() - 0.5) * 44;
        cy += (rand() - 0.5) * 44;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    tex.wrapU = Texture.WRAP_ADDRESSMODE;
    tex.wrapV = Texture.WRAP_ADDRESSMODE;
    tex.uScale = 5;
    tex.vScale = 4;
    tex.anisotropicFilteringLevel = 8;
    tex.update();
    return tex;
  }

  _buildShadowDiscMaterial() {
    const tex = new DynamicTexture('treeShadowTex', { width: 128, height: 128 }, this.scene, true);
    const ctx = tex.getContext();
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(38, 22, 10, 0.40)');
    grad.addColorStop(0.65, 'rgba(38, 22, 10, 0.15)');
    grad.addColorStop(1, 'rgba(38, 22, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    tex.hasAlpha = true;
    tex.update();

    const mat = new StandardMaterial('treeShadowMat', this.scene);
    mat.diffuseTexture = tex;
    mat.opacityTexture = tex;
    mat.specularColor = Color3.Black();
    mat.emissiveColor = Color3.Black();
    mat.disableLighting = true;
    mat.useAlphaFromDiffuseTexture = true;
    return mat;
  }

  _createMaterials() {
    const makeMat = (name, r, g, b) => {
      const mat = new StandardMaterial(name, this.scene);
      mat.diffuseColor = new Color3(r, g, b);
      mat.specularColor = Color3.Black();
      return mat;
    };

    const roadMat = new StandardMaterial('sertaoDirtRoadMat', this.scene);
    roadMat.diffuseTexture = this._createDirtRoadTexture();
    roadMat.specularColor = Color3.Black();

    const groundMat = new StandardMaterial('sertaoCaatingaMat', this.scene);
    groundMat.diffuseTexture = this._createCaatingaGroundTexture();
    groundMat.specularColor = Color3.Black();

    const redRoadMat = new StandardMaterial('sertaoRedRoadMat', this.scene);
    redRoadMat.diffuseTexture = this._createRedSertaoRoadTexture();
    redRoadMat.specularColor = Color3.Black();

    const redGroundMat = new StandardMaterial('sertaoRedCaatingaMat', this.scene);
    redGroundMat.diffuseTexture = this._createRedCaatingaTexture();
    redGroundMat.specularColor = Color3.Black();

    const waterMat = new StandardMaterial('sertaoCreekWaterMat', this.scene);
    waterMat.diffuseTexture = this._createCreekWaterTexture();
    waterMat.emissiveColor = new Color3(0.08, 0.22, 0.26);
    waterMat.specularColor = new Color3(0.55, 0.65, 0.70);
    waterMat.alpha = 0.86;

    const mudMat = makeMat('sertaoMudMat', 0.28, 0.14, 0.08);
    mudMat.specularColor = new Color3(0.32, 0.24, 0.18);

    const sandstoneMat = makeMat('sertaoSandstone', 0.66, 0.34, 0.20);
    const sandstoneDarkMat = makeMat('sertaoSandstoneDark', 0.48, 0.25, 0.15);
    const plankMat = makeMat('sertaoBridgePlank', 0.52, 0.33, 0.17);
    const bridgeRailMat = makeMat('sertaoBridgeRail', 0.38, 0.23, 0.12);

    return {
      road: roadMat,
      sand: groundMat,
      redRoad: redRoadMat,
      redGround: redGroundMat,
      creekWater: waterMat,
      mudPatch: mudMat,
      sandstone: sandstoneMat,
      sandstoneDark: sandstoneDarkMat,
      bridgePlank: plankMat,
      bridgeRail: bridgeRailMat,
      shadowDisc: this._buildShadowDiscMaterial(),
      shoulder: makeMat('sertaoShoulder', 0.68, 0.45, 0.25),
      wood: makeMat('sertaoWood', 0.42, 0.27, 0.15),
      woodPale: makeMat('sertaoWoodPale', 0.58, 0.50, 0.40),
      wire: makeMat('sertaoWire', 0.25, 0.22, 0.20),
      mandacaru: makeMat('sertaoMandacaru', 0.22, 0.50, 0.20),
      mandacaruLight: makeMat('sertaoMandacaruLight', 0.30, 0.56, 0.22),
      palma: makeMat('sertaoPalma', 0.27, 0.54, 0.22),
      macambira: makeMat('sertaoMacambira', 0.28, 0.44, 0.20),
      flowerWhite: makeMat('cactusFlowerWhite', 0.96, 0.94, 0.84),
      flowerRed: makeMat('cactusCrownRed', 0.85, 0.20, 0.16),
      canopyDeep: makeMat('juazeiroDeep', 0.23, 0.41, 0.15),
      canopyMid: makeMat('juazeiroMid', 0.30, 0.49, 0.18),
      canopyBright: makeMat('juazeiroBright', 0.42, 0.58, 0.22),
      ipeGold: makeMat('ipeAmareloFlower', 0.96, 0.78, 0.14),
      mulunguCoral: makeMat('mulunguFlower', 0.92, 0.32, 0.16),
      dryGrass: makeMat('capimSeco', 0.74, 0.60, 0.26),
      rockA: makeMat('sertaoLajedoA', 0.54, 0.47, 0.40),
      rockB: makeMat('sertaoLajedoB', 0.64, 0.52, 0.40),
      termite: makeMat('sertaoCupim', 0.62, 0.34, 0.19),
      hill: makeMat('sertaoSerrote', 0.72, 0.46, 0.28),
      hillFar: makeMat('sertaoSerroteFar', 0.68, 0.50, 0.36),
      roof: makeMat('sertaoRoof', 0.70, 0.27, 0.14),
      door: makeMat('sertaoDoor', 0.35, 0.20, 0.10),
      shutterBlue: makeMat('houseShutter', 0.24, 0.48, 0.74),
      shutterGreen: makeMat('houseShutterGreen', 0.22, 0.54, 0.34),
      clayPot: makeMat('poteBarro', 0.72, 0.36, 0.19),
      birdBody: makeMat('birdBody', 0.88, 0.86, 0.82),
      birdWing: makeMat('birdWingTip', 0.96, 0.96, 0.94),
      birdHawk: makeMat('carcaraBody', 0.30, 0.22, 0.16),
      birdBeak: makeMat('birdBeak', 0.90, 0.72, 0.26),
      cloud: makeMat('sertaoCloud', 0.98, 0.97, 0.95),
      houseColors: [
        makeMat('houseClay', 0.92, 0.78, 0.46),
        makeMat('houseBlue', 0.36, 0.62, 0.84),
        makeMat('houseWhite', 0.95, 0.92, 0.85),
        makeMat('houseTerracotta', 0.89, 0.62, 0.46),
      ],
    };
  }

  _optimizeStaticMeshes(root) {
    for (const mesh of root.getChildMeshes()) {
      mesh.isPickable = false;
    }
  }

  _mergeStaticMeshesByMaterial(root, segIndex) {
    root.computeWorldMatrix(true);
    const meshes = root.getChildMeshes(false);

    // Achata a hierarquia estática diretamente sob `root` preservando world transforms,
    // evitando que o dispose de um mesh pai remova filhos de outros materiais antes do merge.
    for (const mesh of meshes) {
      mesh.computeWorldMatrix(true);
    }
    for (const mesh of meshes) {
      if (mesh.parent !== root) {
        mesh.setParent(root);
      }
      mesh.computeWorldMatrix(true);
    }

    const byMaterial = new Map();
    for (const mesh of meshes) {
      if (!mesh.material || mesh.getTotalVertices() === 0) continue;
      let group = byMaterial.get(mesh.material);
      if (!group) {
        group = [];
        byMaterial.set(mesh.material, group);
      }
      group.push(mesh);
    }

    let groupIdx = 0;
    for (const [mat, group] of byMaterial.entries()) {
      if (group.length < 2) continue;
      const merged = Mesh.MergeMeshes(group, true, true, undefined, false, false);
      if (merged) {
        merged.name = `sertaoMerged_${segIndex}_${groupIdx++}`;
        merged.material = mat;
        merged.parent = root;
        merged.isPickable = false;
      }
    }

    // Remove APENAS TransformNodes puros vazios (Mesh também herda de TransformNode no Babylon.js!)
    for (const node of root.getChildTransformNodes(false)) {
      if (node.getClassName() === 'TransformNode' && node.getChildren().length === 0) {
        node.dispose();
      }
    }
  }

  _createPool() {
    for (let i = 0; i < this.segmentCount; i++) {
      const seg = this._buildSegment(i);
      seg.position.z = this.startOffsetZ + i * this.segmentLength;
      this.segments.push(seg);
    }
  }

  _buildRibbonSurface(name, xStops, zSteps, widthFn, yFn, uScale, vScale, mat, parent) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    const cols = xStops.length;

    for (let zi = 0; zi <= zSteps; zi++) {
      const z = (zi / zSteps) * this.segmentLength;
      const v = (zi / zSteps) * vScale;
      for (let xi = 0; xi < cols; xi++) {
        const baseX = xStops[xi];
        const x = widthFn(baseX, z);
        const y = yFn(z, x);
        positions.push(x, y, z);
        normals.push(0, 1, 0);
        uvs.push((xi / (cols - 1)) * uScale, v);
      }
    }

    for (let zi = 0; zi < zSteps; zi++) {
      for (let xi = 0; xi < cols - 1; xi++) {
        const a = zi * cols + xi;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    VertexData.ComputeNormals(positions, indices, normals);
    const mesh = new Mesh(name, this.scene);
    const vd = new VertexData();
    vd.positions = positions;
    vd.normals = normals;
    vd.uvs = uvs;
    vd.indices = indices;
    vd.applyToMesh(mesh);
    mesh.material = mat;
    mesh.parent = parent;
    mesh.isPickable = false;
    return mesh;
  }

  _createSertaoPool() {
    const archetypes = [
      'sertao_plano_curva',
      'sertao_morro',
      'sertao_rio_pinguela',
      'sertao_tunel_pedra',
      'sertao_estreito_lama',
      'sertao_desnivel',
      'sertao_morro',
      'sertao_plano_curva',
    ];
    archetypes.forEach((archetype, idx) => {
      const built = this._buildSertaoSegment(archetype, idx);
      built.root.setEnabled(false);
      this._sertaoPool.push(built);
    });
  }

  _buildSertaoSegment(archetype, idx) {
    const root = new TransformNode(`sertaoNewSeg_${archetype}_${idx}`, this.scene);
    const lanes = [-2.2, 0, 2.2];
    const zSteps = 16;
    const isNarrow = archetype === 'sertao_estreito_lama';
    const isRiver = archetype === 'sertao_rio_pinguela';
    const isTunnel = archetype === 'sertao_tunel_pedra';

    const terrainY = (z, x = 0) => {
      const info = evaluateSegmentTerrain(archetype, z, x, this.segmentLength, [], lanes);
      if (isRiver) return info.y;
      const distSide = Math.max(0, Math.abs(x) - 4.4);
      const edgeBlend = Math.min(1, z / 3.5, (this.segmentLength - z) / 3.5);
      const bankRise = distSide > 0.2
        ? Math.min(1.6, distSide * (isNarrow ? 0.14 : 0.055)) * edgeBlend
        : 0;
      return info.y + bankRise;
    };

    const roadXFn = (baseX, z) => {
      const info = evaluateSegmentTerrain(archetype, z, baseX, this.segmentLength, [], lanes);
      const pinch = isNarrow ? 1 - info.narrowFactor * 0.12 : 1;
      return baseX * pinch + info.bendX * 0.35;
    };

    // Malha principal da estrada vermelha com relevo esculpido (subidas, descidas, barrancos)
    this._buildRibbonSurface(
      `redRoadMesh_${idx}`,
      [-4.4, -2.2, 0, 2.2, 4.4],
      zSteps,
      roadXFn,
      (z, x) => terrainY(z, x) + 0.015,
      1.0,
      2.0,
      this._materials.redRoad,
      root
    );

    // Solo externo da Caatinga avermelhada nos dois lados
    [-1, 1].forEach((sideSign, sIdx) => {
      const outerXStops = sideSign < 0
        ? [-32, -16, -8.5, -4.3]
        : [4.3, 8.5, 16, 32];
      this._buildRibbonSurface(
        `redGroundMesh_${idx}_${sIdx}`,
        outerXStops,
        zSteps,
        (baseX, z) => {
          if (Math.abs(baseX) < 5) return roadXFn(baseX, z);
          return baseX;
        },
        (z, x) => terrainY(z, x) - 0.02,
        1.0,
        1.0,
        this._materials.redGround,
        root
      );
    });

    // Cercas rústicas de régua de madeira acompanhando o relevo e a curva da pista
    [-5.0, 5.0].forEach((baseFenceX, fSide) => {
      for (let z = 1.5; z < this.segmentLength; z += 4.5) {
        const xOff = isNarrow ? baseFenceX * 0.86 : baseFenceX;
        const tInfo = evaluateSegmentTerrain(archetype, z, xOff, this.segmentLength, [], lanes);
        const fx = xOff + tInfo.bendX * 0.35;
        const fy = tInfo.y;
        const post = MeshBuilder.CreateCylinder(
          `sPost_${idx}_${fSide}_${z}`,
          { diameterTop: 0.14, diameterBottom: 0.18, height: 1.15, tessellation: 6 },
          this.scene
        );
        post.material = this._materials.wood;
        post.parent = root;
        post.position = new Vector3(fx, fy + 0.52, z);
        post.rotation.z = (fSide === 0 ? 1 : -1) * 0.05;

        if (z + 4.5 < this.segmentLength) {
          const zNext = z + 4.5;
          const tNext = evaluateSegmentTerrain(archetype, zNext, xOff, this.segmentLength, [], lanes);
          const midY = (fy + tNext.y) * 0.5;
          const railPitch = -Math.atan2(tNext.y - fy, 4.5);
          [0.42, 0.82].forEach((ry, rIdx) => {
            const rail = MeshBuilder.CreateBox(
              `sRail_${idx}_${fSide}_${z}_${rIdx}`,
              { width: 0.06, height: 0.075, depth: 4.58 },
              this.scene
            );
            rail.material = this._materials.woodPale;
            rail.parent = root;
            rail.position = new Vector3(fx, midY + ry, z + 2.25);
            rail.rotation.x = railPitch;
          });
        }
      }
    });

    // Vegetação da Caatinga, pedras, casas simples e serrotes acompanhando a elevação
    const sideMain = idx % 2 === 0 ? -1 : 1;
    for (const plant of [
      { file: 'env_mandacaru.glb', x: sideMain * 6.5, z: 4.8, scale: 1.05 },
      { file: 'env_xiquexique.glb', x: -sideMain * 6.0, z: 10.5, scale: 1.0 },
      { file: 'env_mandacaru.glb', x: -sideMain * 6.8, z: 17.5, scale: 0.95 },
      { file: 'env_palma.glb', x: sideMain * 6.2, z: 20.5, scale: 1.0 },
    ]) {
      const py = terrainY(plant.z, plant.x);
      this._scenerySlots.push({
        file: plant.file,
        parent: root,
        x: plant.x,
        y: py - 0.04,
        z: plant.z,
        rotY: ((idx + plant.z) * 0.9) % (Math.PI * 2),
        scale: plant.scale,
      });
    }

    if (idx % 2 === 0) {
      const hy = terrainY(12.0, 12.6);
      this._scenerySlots.push({
        file: 'env_house.glb',
        parent: root,
        x: 12.6,
        y: hy - 0.04,
        z: 12.0,
        rotY: -0.18,
        scale: 0.96,
      });
      this._addSerroteHill(root, 100 + idx, -20.5, 13.5);
    } else {
      const ty = terrainY(15.0, -9.2);
      this._scenerySlots.push({
        file: 'env_juazeiro.glb',
        parent: root,
        x: -9.2,
        y: ty - 0.04,
        z: 15.0,
        rotY: idx * 0.6,
        scale: 1.08,
      });
      this._addSerroteHill(root, 100 + idx, 21.0, 12.0);
    }

    // Árvores secas retorcidas + pedras nas margens e pequenos barrancos de pedra
    [5.5, 14.2, 21.0].forEach((rz, ri) => {
      const rx = (ri % 2 === 0 ? 1 : -1) * (5.8 + (ri % 3) * 0.9);
      const ry = terrainY(rz, rx);
      const trunk = MeshBuilder.CreateCylinder(
        `sDryTree_${idx}_${ri}`,
        { diameterTop: 0.14, diameterBottom: 0.30, height: 2.35, tessellation: 6 },
        this.scene
      );
      trunk.material = this._materials.wood;
      trunk.parent = root;
      trunk.position = new Vector3(rx, ry + 1.1, rz);
      trunk.rotation.z = (rx > 0 ? -1 : 1) * 0.24;

      const branch = MeshBuilder.CreateCylinder(
        `sDryBranch_${idx}_${ri}`,
        { diameterTop: 0.06, diameterBottom: 0.13, height: 1.25, tessellation: 5 },
        this.scene
      );
      branch.material = this._materials.woodPale;
      branch.parent = trunk;
      branch.position = new Vector3(rx > 0 ? -0.32 : 0.32, 0.72, 0.12);
      branch.rotation.z = (rx > 0 ? 1 : -1) * 0.72;
    });

    // Elementos específicos de cada módulo natural do Sertão
    const bridgeMeshes = [];
    const hazardRocks = [];

    if (isRiver) {
      // Lâmina d'água do córrego + leito úmido de pedras
      const water = MeshBuilder.CreateBox(
        `creekWater_${idx}`,
        { width: 58, height: 0.08, depth: 12.2 },
        this.scene
      );
      water.material = this._materials.creekWater;
      water.parent = root;
      water.position = new Vector3(0, -0.34, 12.0);
      water.isPickable = false;

      // Pedras de margem ao longo das bordas do riacho
      for (let rx = -14; rx <= 14; rx += 3.5) {
        if (Math.abs(rx) < 4.5) continue;
        [6.2, 17.8].forEach((rz, bi) => {
          const rock = MeshBuilder.CreatePolyhedron(
            `creekBankRock_${idx}_${rx}_${bi}`,
            { type: 1, size: 0.55 },
            this.scene
          );
          rock.material = this._materials.rockA;
          rock.parent = root;
          rock.scaling = new Vector3(1.3, 0.55, 1.1);
          rock.position = new Vector3(rx, -0.26, rz);
        });
      }

      // Constrói as 3 pinguelas de madeira opcionais (2 ativas por travessia) e pedras no vão sem ponte
      for (let laneIdx = 0; laneIdx < 3; laneIdx++) {
        const lx = lanes[laneIdx];
        const bGroup = new TransformNode(`pinguela_${idx}_${laneIdx}`, this.scene);
        bGroup.parent = root;
        for (let z = 4.6; z <= 19.4; z += 0.85) {
          const bY = evaluateSegmentTerrain(archetype, z, lx, this.segmentLength, [0, 1, 2], lanes).y;
          const plank = MeshBuilder.CreateBox(
            `plank_${idx}_${laneIdx}_${z}`,
            { width: 1.52, height: 0.14, depth: 0.66 },
            this.scene
          );
          plank.material = this._materials.bridgePlank;
          plank.parent = bGroup;
          plank.position = new Vector3(lx, bY - 0.05, z);
          plank.isPickable = false;
        }
        // Longarinas inferiores e mourões rústicos da pinguela
        [-0.58, 0.58].forEach((sx, sIdx) => {
          const stringer = MeshBuilder.CreateBox(
            `bStringer_${idx}_${laneIdx}_${sIdx}`,
            { width: 0.14, height: 0.18, depth: 15.6 },
            this.scene
          );
          stringer.material = this._materials.bridgeRail;
          stringer.parent = bGroup;
          stringer.position = new Vector3(lx + sx, 0.06, 12.0);
          stringer.isPickable = false;

          [5.2, 12.0, 18.8].forEach((pz, pIdx) => {
            const pSt = MeshBuilder.CreateCylinder(
              `bStanchion_${idx}_${laneIdx}_${sIdx}_${pIdx}`,
              { diameter: 0.13, height: 0.95, tessellation: 6 },
              this.scene
            );
            pSt.material = this._materials.wood;
            pSt.parent = bGroup;
            pSt.position = new Vector3(lx + sx * 1.15, 0.12, pz);
            pSt.isPickable = false;
          });
        });
        bridgeMeshes.push(bGroup);

        const hGroup = new TransformNode(`creekHazard_${idx}_${laneIdx}`, this.scene);
        hGroup.parent = root;
        for (let hi = 0; hi < 3; hi++) {
          const hRock = MeshBuilder.CreatePolyhedron(
            `creekHazRock_${idx}_${laneIdx}_${hi}`,
            { type: 1, size: 0.48 },
            this.scene
          );
          hRock.material = this._materials.sandstoneDark;
          hRock.parent = hGroup;
          hRock.scaling = new Vector3(1.25, 0.72, 1.1);
          hRock.position = new Vector3(lx + (hi - 1) * 0.38, -0.24, 9.2 + hi * 2.7);
          hRock.isPickable = false;
        }
        hGroup.setEnabled(false);
        hazardRocks.push(hGroup);
      }
    } else if (isTunnel) {
      // Túnel natural entre paredões de arenito avermelhado com aberturas de luz no alto (y = 5.5m)
      [5.2, 9.6, 14.0, 18.4].forEach((az, ai) => {
        const floorY = terrainY(az, 0);
        [-4.5, 4.5].forEach((px, pSide) => {
          const pillar = MeshBuilder.CreatePolyhedron(
            `tunnelPillar_${idx}_${ai}_${pSide}`,
            { type: 2, size: 2.35 },
            this.scene
          );
          pillar.material = pSide === 0 ? this._materials.sandstone : this._materials.sandstoneDark;
          pillar.parent = root;
          pillar.scaling = new Vector3(1.15, 2.55, 1.18);
          pillar.position = new Vector3(px, floorY + 2.35, az);
          pillar.rotation.y = (ai + pSide) * 0.7;
        });

        const archTop = MeshBuilder.CreatePolyhedron(
          `tunnelArch_${idx}_${ai}`,
          { type: 2, size: 2.4 },
          this.scene
        );
        archTop.material = this._materials.sandstone;
        archTop.parent = root;
        archTop.scaling = new Vector3(2.95, 0.72, 0.92);
        archTop.position = new Vector3(0, floorY + 5.95, az);
        archTop.rotation.z = (ai % 2 === 0 ? 1 : -1) * 0.06;
      });
    } else if (isNarrow) {
      // Paredões baixos apertando visualmente o trecho estreito + poças de lama brilhante
      for (let nz = 3.5; nz < 21.0; nz += 3.8) {
        const ny = terrainY(nz, 0);
        [-4.1, 4.1].forEach((nx, nSide) => {
          const gorgeRock = MeshBuilder.CreatePolyhedron(
            `gorgeWall_${idx}_${nz}_${nSide}`,
            { type: 1, size: 1.55 },
            this.scene
          );
          gorgeRock.material = nSide === 0 ? this._materials.sandstone : this._materials.rockA;
          gorgeRock.parent = root;
          gorgeRock.scaling = new Vector3(0.92, 1.25, 1.45);
          gorgeRock.position = new Vector3(nx, ny + 0.65, nz);
        });
      }
      [-2.2, 0.2, 2.1].forEach((mx, mi) => {
        const mz = 7.5 + mi * 4.4;
        const my = terrainY(mz, mx);
        const mudDisc = MeshBuilder.CreateDisc(
          `mudSlick_${idx}_${mi}`,
          { radius: 0.98, tessellation: 12 },
          this.scene
        );
        mudDisc.material = this._materials.mudPatch;
        mudDisc.parent = root;
        mudDisc.rotation.x = Math.PI / 2;
        mudDisc.scaling = new Vector3(1.1, 1.45, 1);
        mudDisc.position = new Vector3(mx, my + 0.025, mz);
      });
    } else if (archetype === 'sertao_morro' || archetype === 'sertao_desnivel') {
      // Afloramentos rochosos nos barrancos reforçando o relevo do morro/desnível
      for (let bz = 4.0; bz < 20.5; bz += 5.2) {
        [-4.8, 4.8].forEach((bx, bi) => {
          const by = terrainY(bz, bx);
          const stone = MeshBuilder.CreatePolyhedron(
            `reliefBoulder_${idx}_${bz}_${bi}`,
            { type: 1, size: 0.95 },
            this.scene
          );
          stone.material = bi % 2 === 0 ? this._materials.sandstoneDark : this._materials.rockA;
          stone.parent = root;
          stone.scaling = new Vector3(1.25, 0.85, 1.4);
          stone.position = new Vector3(bx, by + 0.36, bz);
        });
      }
    }

    // Combina estáticos no segmento mantendo pinguelas e rochas do riacho livres para toggle dinâmico
    for (const bg of bridgeMeshes) bg.parent = null;
    for (const hg of hazardRocks) hg.parent = null;
    this._mergeStaticMeshesByMaterial(root, 200 + idx);
    for (const bg of bridgeMeshes) bg.parent = root;
    for (const hg of hazardRocks) hg.parent = root;

    this._optimizeStaticMeshes(root);
    return {
      root,
      biome: 'sertao_brabo',
      archetype,
      bridgeMeshes,
      hazardRocks,
      bridgeLanes: [0, 1],
    };
  }

  _createDustMotes() {
    const dustMat = new StandardMaterial('sertaoDustMoteMat', this.scene);
    dustMat.diffuseColor = new Color3(0.86, 0.56, 0.36);
    dustMat.emissiveColor = new Color3(0.28, 0.14, 0.06);
    dustMat.specularColor = Color3.Black();
    dustMat.alpha = 0.42;

    for (let i = 0; i < 12; i++) {
      const m = MeshBuilder.CreateSphere(`dustMote_${i}`, { diameter: 0.11, segments: 4 }, this.scene);
      m.material = dustMat;
      m.isPickable = false;
      m.doNotSyncBoundingInfo = true;
      m.setEnabled(false);
      m.position.set(((i * 7) % 10) - 5, 0.25 + (i % 4) * 0.28, 4 + i * 2.5);
      this._dustMotes.push({ mesh: m, phase: i * 0.7, speedX: (i % 2 === 0 ? 1 : -1) * 0.75 });
    }
  }

  _buildSegment(index) {
    const root = new TransformNode(`sertaoSegment_${index}`, this.scene);

    // Estrada de terra batida sólida (largura 8.8 cobrindo as 3 trilhas -2.2, 0, +2.2)
    const road = MeshBuilder.CreateBox(
      `road_${index}`,
      { width: 8.8, height: 0.36, depth: this.segmentLength },
      this.scene
    );
    road.material = this._materials.road;
    road.parent = root;
    road.position = new Vector3(0, -0.18, this.segmentLength / 2);

    // Chão amplo sólido da Caatinga
    const ground = MeshBuilder.CreateBox(
      `caatinga_${index}`,
      { width: 64, height: 0.32, depth: this.segmentLength },
      this.scene
    );
    ground.material = this._materials.sand;
    ground.parent = root;
    ground.position = new Vector3(0, -0.22, this.segmentLength / 2);

    // Pequenos barrancos de cascalho / terra e capim seco nas margens da estrada
    [-4.45, 4.45].forEach((bx, sideIdx) => {
      for (let z = 3; z < this.segmentLength; z += 7.5) {
        const berm = MeshBuilder.CreateSphere(
          `berm_${index}_${sideIdx}_${z}`,
          { diameter: 1.4, segments: 5 },
          this.scene
        );
        berm.material = this._materials.shoulder;
        berm.parent = root;
        berm.scaling = new Vector3(0.65, 0.18, 2.2);
        berm.position = new Vector3(bx + (sideIdx === 0 ? -0.15 : 0.15), -0.02, z);
      }
    });

    // Cercas rústicas de estacas de sabiá e arame farpado nas laterais
    const perchSpots = [];
    [-5.05, 5.05].forEach((xPos, sideIdx) => {
      [0.42, 0.84].forEach((yWire, wIdx) => {
        const wire = MeshBuilder.CreateBox(
          `wire_${index}_${sideIdx}_${wIdx}`,
          { width: 0.04, height: 0.035, depth: this.segmentLength },
          this.scene
        );
        wire.material = this._materials.wire;
        wire.parent = root;
        wire.position = new Vector3(xPos, yWire, this.segmentLength / 2);
      });

      for (let z = 2; z < this.segmentLength; z += 4.8) {
        const post = MeshBuilder.CreateCylinder(
          `post_${index}_${sideIdx}_${z}`,
          { diameterTop: 0.14, diameterBottom: 0.18, height: 1.08, tessellation: 6 },
          this.scene
        );
        post.material = Math.round(z) % 2 === 0 ? this._materials.wood : this._materials.woodPale;
        post.parent = root;
        post.position = new Vector3(xPos, 0.46, z);
        post.rotation.z = ((Math.round(z) + index) % 2 === 0 ? 1 : -1) * 0.05;

        if ((index + Math.round(z)) % 7 === 0) {
          perchSpots.push({ name: `perch_${index}_${sideIdx}_${z}`, x: xPos, y: 1.02, z });
        }
      }
    });

    // Flora regional diversificada e árvores galhadas em 3D estilizado (.glb)
    const mainSide = index % 2 === 0 ? -1 : 1;
    this._scenerySlots.push(
      { file: 'env_mandacaru.glb', parent: root, x: mainSide * 6.8, y: -0.05, z: 6.2, rotY: (index * 1.1) % (Math.PI * 2), scale: 1.0 },
      { file: 'env_palma.glb', parent: root, x: -mainSide * 6.0, y: -0.05, z: 8.0, rotY: (index * 0.8) % (Math.PI * 2), scale: 1.0 },
      { file: 'env_xiquexique.glb', parent: root, x: mainSide * 6.2, y: -0.05, z: 12.2, rotY: (index * 1.4) % (Math.PI * 2), scale: 1.0 },
      { file: 'env_coroa.glb', parent: root, x: -mainSide * 5.8, y: -0.05, z: 16.5, rotY: (index * 0.9) % (Math.PI * 2), scale: 1.0 },
    );
    this._addGroundShadow(root, `mandSh_${index}`, mainSide * 6.8, 6.2, 1.25);
    this._addJuremaShrub(root, `jurema_${index}`, mainSide * 7.8, 18.6);

    if (index % 3 === 0) {
      this._scenerySlots.push({ file: 'env_ipe.glb', parent: root, x: -mainSide * 8.8, y: -0.05, z: 20.0, rotY: index * 0.7, scale: 1.05 });
      this._addGroundShadow(root, `treeSh_${index}`, -mainSide * 8.8, 20.0, 2.55);
    } else if (index % 3 === 1) {
      this._scenerySlots.push({ file: 'env_juazeiro.glb', parent: root, x: -mainSide * 8.6, y: -0.05, z: 20.0, rotY: index * 0.5, scale: 1.05 });
      this._addGroundShadow(root, `treeSh_${index}`, -mainSide * 8.6, 20.0, 2.75);
    } else {
      this._addFloweringTree(root, `mulungu_${index}`, -mainSide * 8.8, 20.0, this._materials.mulunguCoral);
    }

    this._addDryGrassAndRocks(root, index, mainSide);

    if (index % 2 === 0) {
      this._scenerySlots.push({ file: 'env_house.glb', parent: root, x: 12.2, y: -0.05, z: 12.5, rotY: 0, scale: 1.0 });
      this._addGroundShadow(root, `houseSh_${index}`, 12.2, 12.5, 3.4);
      this._addSerroteHill(root, index, -19.5, 13.0);
      if (index % 3 === 0) {
        this._addRuralAccent(root, index, -6.2, 19.2);
      } else {
        this._scenerySlots.push({ file: 'env_barrel_jar.glb', parent: root, x: -6.2, y: -0.05, z: 19.2, rotY: 0.4, scale: 1.0 });
        this._addGroundShadow(root, `barrelSh_${index}`, -6.2, 19.2, 0.48);
      }
    } else {
      this._scenerySlots.push({ file: 'env_house.glb', parent: root, x: -12.2, y: -0.05, z: 11.0, rotY: Math.PI, scale: 1.0 });
      this._addGroundShadow(root, `houseSh_${index}`, -12.2, 11.0, 3.4);
      this._addSerroteHill(root, index, 20.0, 14.0);
      if (index % 3 === 0) {
        this._addRuralAccent(root, index, 6.2, 18.0);
      } else {
        this._scenerySlots.push({ file: 'env_barrel_jar.glb', parent: root, x: 6.2, y: -0.05, z: 18.0, rotY: -0.4, scale: 1.0 });
        this._addGroundShadow(root, `barrelSh_${index}`, 6.2, 18.0, 0.48);
      }
    }

    // Combina toda a geometria estática do segmento por material (reduz drasticamente draw calls no mobile)
    this._mergeStaticMeshesByMaterial(root, index);

    // Adiciona fauna animada após o merge para manter articulação independente
    for (const spot of perchSpots) {
      this._addPerchingBird(root, spot.name, spot.x, spot.y, spot.z);
    }
    this._addRoadsideBirdFlock(root, index, mainSide * 3.75, 13.5, mainSide);

    this._optimizeStaticMeshes(root);
    return root;
  }

  _addRuralAccent(parent, index, x, z) {
    // Alterna placa rústica de madeira e pote/barril sertanejo para evitar repetição visual idêntica
    if (index % 3 === 0) {
      const post = MeshBuilder.CreateCylinder(`signPost_${index}`, { diameter: 0.14, height: 1.75, tessellation: 6 }, this.scene);
      post.material = this._materials.wood;
      post.parent = parent;
      post.position = new Vector3(x, 0.82, z);

      const board = MeshBuilder.CreateBox(`signBoard_${index}`, { width: 1.05, height: 0.32, depth: 0.08 }, this.scene);
      board.material = this._materials.woodPale;
      board.parent = post;
      board.position = new Vector3(x > 0 ? -0.15 : 0.15, 0.52, 0);
      board.rotation.y = x > 0 ? -0.35 : 0.35;
      board.rotation.z = 0.06;
    } else {
      const barrel = MeshBuilder.CreateCylinder(`barrel_${index}`, { diameterTop: 0.58, diameterBottom: 0.52, height: 0.82, tessellation: 8 }, this.scene);
      barrel.material = this._materials.wood;
      barrel.parent = parent;
      barrel.position = new Vector3(x, 0.36, z);
      this._addGroundShadow(parent, `barrelSh_${index}`, x, z, 0.48);

      const jar = MeshBuilder.CreateSphere(`jar_${index}`, { diameter: 0.42, segments: 6 }, this.scene);
      jar.material = this._materials.clayPot;
      jar.parent = parent;
      jar.scaling = new Vector3(1, 1.22, 1);
      jar.position = new Vector3(x + (x > 0 ? 0.55 : -0.55), 0.22, z + 0.35);
    }
  }

  _addGroundShadow(parent, name, x, z, radius) {
    const disc = MeshBuilder.CreateDisc(name, { radius, tessellation: 14 }, this.scene);
    disc.material = this._materials.shadowDisc;
    disc.parent = parent;
    disc.rotation.x = Math.PI / 2;
    disc.position = new Vector3(x, -0.04, z);
  }

  _addMandacaru(parent, name, x, z) {
    const trunk = MeshBuilder.CreateCylinder(
      `${name}_trunk`,
      { diameterTop: 0.44, diameterBottom: 0.58, height: 3.15, tessellation: 10 },
      this.scene
    );
    trunk.material = this._materials.mandacaru;
    trunk.parent = parent;
    trunk.position = new Vector3(x, 1.48, z);

    const tip = MeshBuilder.CreateSphere(`${name}_tip`, { diameter: 0.44, segments: 8 }, this.scene);
    tip.material = this._materials.mandacaruLight;
    tip.parent = trunk;
    tip.position = new Vector3(0, 1.56, 0);

    // Flor branca no topo do mandacaru
    const topFlower = MeshBuilder.CreateSphere(`${name}_topFl`, { diameter: 0.22, segments: 6 }, this.scene);
    topFlower.material = this._materials.flowerWhite;
    topFlower.parent = tip;
    topFlower.position = new Vector3(0, 0.22, 0);

    [
      { dx: -0.45, dy: 0.35, rot: 0.38 },
      { dx: 0.44, dy: -0.05, rot: -0.42 },
      { dx: -0.35, dy: -0.45, rot: 0.32 },
    ].forEach((cfg, idx) => {
      const arm = MeshBuilder.CreateCapsule(
        `${name}_arm_${idx}`,
        { radius: 0.18, height: 1.05, tessellation: 9 },
        this.scene
      );
      arm.material = idx === 1 ? this._materials.mandacaruLight : this._materials.mandacaru;
      arm.parent = trunk;
      arm.position = new Vector3(cfg.dx, cfg.dy, 0);
      arm.rotation.z = cfg.rot;

      const bud = MeshBuilder.CreateSphere(`${name}_bud_${idx}`, { diameter: 0.20, segments: 6 }, this.scene);
      bud.material = idx % 2 === 0 ? this._materials.flowerWhite : this._materials.flowerRed;
      bud.parent = arm;
      bud.position = new Vector3(0, 0.52, 0);
    });

    // Broto jovem na base do mandacaru
    const shoot = MeshBuilder.CreateCapsule(`${name}_shoot`, { radius: 0.13, height: 0.68, tessellation: 8 }, this.scene);
    shoot.material = this._materials.mandacaruLight;
    shoot.parent = trunk;
    shoot.position = new Vector3(0.32, -1.12, 0.22);
    shoot.rotation.z = -0.22;

    this._addGroundShadow(parent, `${name}_sh`, x, z, 1.25);
  }

  _addPalmaCluster(parent, name, x, z) {
    const root = new TransformNode(name, this.scene);
    root.parent = parent;
    root.position = new Vector3(x, -0.06, z);

    const pads = [
      { px: 0, py: 0.34, pz: 0, rx: 0, rz: 0.08, s: 1.0 },
      { px: -0.26, py: 0.72, pz: 0.06, rx: 0.12, rz: 0.45, s: 0.85 },
      { px: 0.28, py: 0.68, pz: -0.05, rx: -0.1, rz: -0.42, s: 0.85 },
      { px: 0.02, py: 0.86, pz: 0.08, rx: 0.18, rz: -0.12, s: 0.78 },
    ];
    pads.forEach((p, idx) => {
      const pad = MeshBuilder.CreateSphere(`${name}_pad_${idx}`, { diameter: 0.62 * p.s, segments: 6 }, this.scene);
      pad.material = idx % 2 === 0 ? this._materials.palma : this._materials.mandacaruLight;
      pad.parent = root;
      pad.scaling = new Vector3(0.75, 1.15, 0.28);
      pad.position = new Vector3(p.px, p.py, p.pz);
      pad.rotation.set(p.rx, 0.25 * idx, p.rz);
    });
  }

  _addXiqueXique(parent, name, x, z) {
    const root = new TransformNode(name, this.scene);
    root.parent = parent;
    root.position = new Vector3(x, -0.06, z);

    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.4;
      const limb = MeshBuilder.CreateCapsule(
        `${name}_limb_${i}`,
        { radius: 0.14, height: 0.95, tessellation: 6 },
        this.scene
      );
      limb.material = this._materials.mandacaruLight;
      limb.parent = root;
      limb.position = new Vector3(Math.cos(ang) * 0.35, 0.35, Math.sin(ang) * 0.35);
      limb.rotation.z = -Math.cos(ang) * 0.65;
      limb.rotation.x = Math.sin(ang) * 0.65;
    }
  }

  _addCoroaAndMacambira(parent, name, x, z) {
    const body = MeshBuilder.CreateSphere(`${name}_body`, { diameter: 0.65, segments: 7 }, this.scene);
    body.material = this._materials.mandacaru;
    body.parent = parent;
    body.scaling = new Vector3(1, 0.72, 1);
    body.position = new Vector3(x, 0.14, z);

    const crown = MeshBuilder.CreateCylinder(`${name}_crown`, { diameter: 0.26, height: 0.18, tessellation: 7 }, this.scene);
    crown.material = this._materials.flowerRed;
    crown.parent = body;
    crown.position = new Vector3(0, 0.34, 0);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = MeshBuilder.CreateCylinder(
        `${name}_mac_${i}`,
        { diameterTop: 0.015, diameterBottom: 0.12, height: 0.56, tessellation: 4 },
        this.scene
      );
      spike.material = this._materials.macambira;
      spike.parent = parent;
      spike.position = new Vector3(x + 0.75 + Math.cos(a) * 0.22, 0.12, z + 0.3 + Math.sin(a) * 0.22);
      spike.rotation.z = -Math.cos(a) * 0.95;
      spike.rotation.x = Math.sin(a) * 0.95;
    }
  }

  _addJuremaShrub(parent, name, x, z) {
    const root = new TransformNode(name, this.scene);
    root.parent = parent;
    root.position = new Vector3(x, -0.06, z);

    [
      { rx: 0.25, rz: 0.35, h: 1.3 },
      { rx: -0.20, rz: -0.42, h: 1.4 },
      { rx: 0.35, rz: -0.15, h: 1.15 },
    ].forEach((b, i) => {
      const branch = MeshBuilder.CreateCylinder(
        `${name}_br_${i}`,
        { diameterTop: 0.04, diameterBottom: 0.12, height: b.h, tessellation: 5 },
        this.scene
      );
      branch.material = this._materials.woodPale;
      branch.parent = root;
      branch.position = new Vector3(Math.sin(b.rz) * -0.25, b.h * 0.44, Math.sin(b.rx) * 0.2);
      branch.rotation.set(b.rx, 0, b.rz);

      const leaf = MeshBuilder.CreateSphere(`${name}_lf_${i}`, { diameter: 0.72, segments: 5 }, this.scene);
      leaf.material = this._materials.canopyBright;
      leaf.parent = branch;
      leaf.scaling = new Vector3(1.3, 0.45, 1.1);
      leaf.position = new Vector3(0, b.h * 0.48, 0);
    });
  }

  _buildBranchedTrunk(parent, name, x, z) {
    const root = new TransformNode(name, this.scene);
    root.parent = parent;
    root.position = new Vector3(x, -0.06, z);

    const trunk = MeshBuilder.CreateCylinder(
      `${name}_trunk`,
      { diameterTop: 0.34, diameterBottom: 0.62, height: 1.9, tessellation: 9 },
      this.scene
    );
    trunk.material = this._materials.wood;
    trunk.parent = root;
    trunk.position = new Vector3(0, 0.88, 0);
    trunk.rotation.z = 0.06;

    // Raízes aparentes na base do tronco
    [0.2, 2.2, 4.3].forEach((ang, ri) => {
      const flare = MeshBuilder.CreateCylinder(
        `${name}_root_${ri}`,
        { diameterTop: 0.14, diameterBottom: 0.26, height: 0.55, tessellation: 6 },
        this.scene
      );
      flare.material = this._materials.wood;
      flare.parent = root;
      flare.position = new Vector3(Math.cos(ang) * 0.24, 0.20, Math.sin(ang) * 0.24);
      flare.rotation.z = -Math.cos(ang) * 0.55;
      flare.rotation.x = Math.sin(ang) * 0.55;
    });

    [
      { rotZ: 0.48, rotX: 0.15, dx: -0.35, dz: 0.12 },
      { rotZ: -0.45, rotX: -0.18, dx: 0.36, dz: -0.15 },
      { rotZ: -0.12, rotX: 0.42, dx: 0.08, dz: 0.35 },
    ].forEach((cfg, i) => {
      const limb = MeshBuilder.CreateCylinder(
        `${name}_limb_${i}`,
        { diameterTop: 0.12, diameterBottom: 0.28, height: 1.48, tessellation: 7 },
        this.scene
      );
      limb.material = this._materials.wood;
      limb.parent = root;
      limb.position = new Vector3(cfg.dx, 2.05, cfg.dz);
      limb.rotation.set(cfg.rotX, 0, cfg.rotZ);
    });

    return root;
  }

  _addJuazeiro(parent, name, x, z) {
    const root = this._buildBranchedTrunk(parent, name, x, z);

    const puffs = [
      { pos: [0.0, 2.95, 0.0], d: 3.15, sc: [1.25, 0.54, 1.15], mat: this._materials.canopyDeep },
      { pos: [-1.05, 2.65, 0.35], d: 2.35, sc: [1.15, 0.52, 1.0], mat: this._materials.canopyMid },
      { pos: [1.02, 2.72, -0.25], d: 2.25, sc: [1.1, 0.50, 1.05], mat: this._materials.canopyMid },
      { pos: [0.15, 3.28, 0.4], d: 2.05, sc: [1.2, 0.48, 1.1], mat: this._materials.canopyBright },
      { pos: [-0.25, 3.18, -0.55], d: 1.95, sc: [1.1, 0.48, 1.0], mat: this._materials.canopyBright },
      { pos: [0.65, 3.35, 0.12], d: 1.45, sc: [1.1, 0.44, 1.0], mat: this._materials.canopyBright },
    ];
    puffs.forEach((p, idx) => {
      const c = MeshBuilder.CreateSphere(`${name}_c_${idx}`, { diameter: p.d, segments: 9 }, this.scene);
      c.material = p.mat;
      c.parent = root;
      c.position = new Vector3(...p.pos);
      c.scaling = new Vector3(...p.sc);
    });

    this._addGroundShadow(parent, `${name}_sh`, x, z, 2.75);
  }

  _addFloweringTree(parent, name, x, z, flowerMat) {
    const root = this._buildBranchedTrunk(parent, name, x, z);

    const clusters = [
      { pos: [0.0, 2.95, 0.0], d: 2.75, mat: flowerMat },
      { pos: [-1.0, 2.65, 0.3], d: 2.05, mat: flowerMat },
      { pos: [0.95, 2.75, -0.2], d: 2.05, mat: this._materials.canopyMid },
      { pos: [0.15, 3.32, 0.35], d: 1.85, mat: flowerMat },
      { pos: [-0.35, 3.22, -0.45], d: 1.65, mat: this._materials.canopyBright },
    ];
    clusters.forEach((p, idx) => {
      const c = MeshBuilder.CreateSphere(`${name}_fl_${idx}`, { diameter: p.d, segments: 9 }, this.scene);
      c.material = p.mat;
      c.parent = root;
      c.position = new Vector3(...p.pos);
      c.scaling = new Vector3(1.18, 0.56, 1.12);
    });

    this._addGroundShadow(parent, `${name}_sh`, x, z, 2.55);
  }

  _addDryGrassAndRocks(parent, index, sideSign) {
    const cx = -sideSign * 5.8;
    const cz = 5.2 + (index % 2) * 3.0;
    const mound = MeshBuilder.CreateCapsule(
      `cupim_${index}`,
      { radius: 0.36, height: 0.92, tessellation: 8 },
      this.scene
    );
    mound.material = this._materials.termite;
    mound.parent = parent;
    mound.position = new Vector3(cx, 0.28, cz);

    for (let i = 0; i < 3; i++) {
      const z = 4.2 + i * 7.0;
      const sx = sideSign * (5.6 + (i % 2) * 1.4);

      // Touceira de capim seco com múltiplos talos cruzados
      for (let b = 0; b < 3; b++) {
        const blade = MeshBuilder.CreateCylinder(
          `capim_${index}_${i}_${b}`,
          { diameterTop: 0.04, diameterBottom: 0.14, height: 0.52 + b * 0.06, tessellation: 5 },
          this.scene
        );
        blade.material = this._materials.dryGrass;
        blade.parent = parent;
        const ang = b * 2.1 + i;
        blade.position = new Vector3(sx + Math.cos(ang) * 0.12, 0.18, z + Math.sin(ang) * 0.12);
        blade.rotation.z = Math.cos(ang) * 0.34;
        blade.rotation.x = Math.sin(ang) * 0.34;
      }

      const stoneA = MeshBuilder.CreatePolyhedron(
        `lajedoA_${index}_${i}`,
        { type: 2, size: 0.48, flat: true },
        this.scene
      );
      stoneA.material = this._materials.rockA;
      stoneA.parent = parent;
      stoneA.scaling = new Vector3(1.42, 0.46, 1.15);
      stoneA.rotation.y = (index + i) * 0.9;
      stoneA.position = new Vector3(-sx, 0.12, z + 1.5);

      const stoneB = MeshBuilder.CreatePolyhedron(
        `lajedoB_${index}_${i}`,
        { type: 3, size: 0.30, flat: true },
        this.scene
      );
      stoneB.material = this._materials.rockB;
      stoneB.parent = parent;
      stoneB.scaling = new Vector3(1.18, 0.54, 0.94);
      stoneB.rotation.y = (index + i) * 1.4;
      stoneB.position = new Vector3(-sx + 0.54, 0.14, z + 1.25);
    }
  }

  _addVillageHouse(parent, index, x, z) {
    const houseColor = this._materials.houseColors[index % this._materials.houseColors.length];
    this._addGroundShadow(parent, `houseSh_${index}`, x, z, 3.4);

    const walls = MeshBuilder.CreateBox(
      `houseWalls_${index}`,
      { width: 4.2, height: 2.6, depth: 4.4 },
      this.scene
    );
    walls.material = houseColor;
    walls.parent = parent;
    walls.position = new Vector3(x, 1.24, z);

    // Rodapé de pedra / alicerce na base da casa
    const plinth = MeshBuilder.CreateBox(
      `housePlinth_${index}`,
      { width: 4.34, height: 0.34, depth: 4.54 },
      this.scene
    );
    plinth.material = this._materials.rockA;
    plinth.parent = walls;
    plinth.position = new Vector3(0, -1.16, 0);

    const roof = MeshBuilder.CreateCylinder(
      `houseRoof_${index}`,
      { diameter: 6.1, height: 1.62, tessellation: 4 },
      this.scene
    );
    roof.material = this._materials.roof;
    roof.parent = walls;
    roof.position = new Vector3(0, 2.0, 0);
    roof.rotation.y = Math.PI / 4;

    // Cumeeira no topo do telhado
    const ridge = MeshBuilder.CreateBox(
      `houseRidge_${index}`,
      { width: 0.24, height: 0.16, depth: 0.24 },
      this.scene
    );
    ridge.material = this._materials.clayPot;
    ridge.parent = walls;
    ridge.position = new Vector3(0, 2.82, 0);

    // Chaminé rústica em casas alternadas
    if (index % 2 === 0) {
      const chimney = MeshBuilder.CreateBox(
        `houseChimney_${index}`,
        { width: 0.55, height: 1.15, depth: 0.55 },
        this.scene
      );
      chimney.material = this._materials.clayPot;
      chimney.parent = walls;
      chimney.position = new Vector3(x > 0 ? 0.9 : -0.9, 2.35, 0.85);
    }

    const faceSide = x > 0 ? -2.14 : 2.14;
    const towardRoad = x > 0 ? -1 : 1;

    // Esteios de madeira da varanda frontal
    [-1.6, 1.6].forEach((pz, pi) => {
      const post = MeshBuilder.CreateCylinder(
        `housePorchPost_${index}_${pi}`,
        { diameter: 0.14, height: 2.35, tessellation: 6 },
        this.scene
      );
      post.material = this._materials.wood;
      post.parent = walls;
      post.position = new Vector3(faceSide + towardRoad * 0.42, -0.14, pz);
    });

    const door = MeshBuilder.CreateBox(
      `houseDoor_${index}`,
      { width: 0.9, height: 1.55, depth: 0.12 },
      this.scene
    );
    door.material = this._materials.door;
    door.parent = walls;
    door.position = new Vector3(faceSide, -0.52, -0.55);
    door.rotation.y = Math.PI / 2;

    const winFrame = MeshBuilder.CreateBox(
      `houseWinFrame_${index}`,
      { width: 1.02, height: 1.02, depth: 0.08 },
      this.scene
    );
    winFrame.material = this._materials.woodPale;
    winFrame.parent = walls;
    winFrame.position = new Vector3(faceSide - towardRoad * 0.02, 0.15, 0.95);
    winFrame.rotation.y = Math.PI / 2;

    const win = MeshBuilder.CreateBox(
      `houseWin_${index}`,
      { width: 0.85, height: 0.85, depth: 0.12 },
      this.scene
    );
    win.material = index % 2 === 0 ? this._materials.shutterBlue : this._materials.shutterGreen;
    win.parent = walls;
    win.position = new Vector3(faceSide, 0.15, 0.95);
    win.rotation.y = Math.PI / 2;

    const pot = MeshBuilder.CreateSphere(`housePot_${index}`, { diameter: 0.50, segments: 8 }, this.scene);
    pot.material = this._materials.clayPot;
    pot.parent = walls;
    pot.scaling = new Vector3(1, 1.25, 1);
    pot.position = new Vector3(faceSide + towardRoad * 0.35, -0.95, 0.45);
  }

  _addSerroteHill(parent, index, x, z) {
    const height = 4.8 + (index % 3) * 1.25;
    const hill = MeshBuilder.CreateCylinder(
      `serrote_${index}`,
      { diameterTop: 6.4 + (index % 2) * 1.4, diameterBottom: 14.0 + (index % 3) * 1.6, height, tessellation: 9 },
      this.scene
    );
    hill.material = index % 2 === 0 ? this._materials.hill : this._materials.hillFar;
    hill.parent = parent;
    hill.position = new Vector3(x, height * 0.42, z);
    hill.rotation.y = index * 0.65;
    hill.scaling = new Vector3(1.0, 1.0, 1.45 + (index % 2) * 0.25);

    // Platô rochoso / chapada superior no serrote
    const cap = MeshBuilder.CreateCylinder(
      `serroteCap_${index}`,
      { diameterTop: 4.8, diameterBottom: 6.8, height: 1.35, tessellation: 8 },
      this.scene
    );
    cap.material = this._materials.rockB;
    cap.parent = parent;
    cap.position = new Vector3(x, height * 0.85, z);
    cap.rotation.y = index * 0.65 + 0.3;
    cap.scaling = new Vector3(1.0, 1.0, 1.35);
  }

  _addPerchingBird(parent, name, x, y, z) {
    const root = new TransformNode(`${name}_root`, this.scene);
    root.parent = parent;
    root.position = new Vector3(x, y, z);

    const body = MeshBuilder.CreateCapsule(name, { radius: 0.08, height: 0.24, tessellation: 6 }, this.scene);
    body.material = this._materials.birdBody;
    body.parent = root;
    body.rotation.x = 0.65;

    const head = MeshBuilder.CreateSphere(`${name}_hd`, { diameter: 0.12, segments: 5 }, this.scene);
    head.material = this._materials.birdBody;
    head.parent = root;
    head.position = new Vector3(0, 0.12, -0.08);

    const beak = MeshBuilder.CreateCylinder(`${name}_bk`, { diameterTop: 0.008, diameterBottom: 0.036, height: 0.08, tessellation: 4 }, this.scene);
    beak.material = this._materials.birdBeak;
    beak.parent = head;
    beak.rotation.x = -Math.PI / 2;
    beak.position = new Vector3(0, -0.01, -0.08);

    this._perchingBirds.push({ root, head, phase: (x + z) * 0.7 });
  }

  _addRoadsideBirdFlock(parent, segIdx, x, z, sideSign) {
    const flockRoot = new TransformNode(`flock_${segIdx}`, this.scene);
    flockRoot.parent = parent;
    flockRoot.position = new Vector3(x, 0.08, z);

    const birds = [];
    for (let i = 0; i < 3; i++) {
      const bRoot = new TransformNode(`flockB_${segIdx}_${i}`, this.scene);
      bRoot.parent = flockRoot;
      const bx = (i - 1) * 0.42;
      const bz = ((i % 2) - 0.5) * 0.45;
      bRoot.position = new Vector3(bx, 0, bz);

      const body = MeshBuilder.CreateCapsule(`fbBody_${segIdx}_${i}`, { radius: 0.075, height: 0.24, tessellation: 6 }, this.scene);
      body.material = this._materials.birdBody;
      body.parent = bRoot;
      body.rotation.x = Math.PI / 2;

      const head = MeshBuilder.CreateSphere(`fbHd_${segIdx}_${i}`, { diameter: 0.11, segments: 5 }, this.scene);
      head.material = this._materials.birdBody;
      head.parent = bRoot;
      head.position = new Vector3(0, 0.06, -0.13);

      // Pivôs no ombro para batida natural de asas
      const wingL = new TransformNode(`fbWLPiv_${segIdx}_${i}`, this.scene);
      wingL.parent = bRoot;
      wingL.position = new Vector3(-0.06, 0.02, 0);
      const wingMeshL = MeshBuilder.CreateBox(`fbWL_${segIdx}_${i}`, { width: 0.26, height: 0.022, depth: 0.12 }, this.scene);
      wingMeshL.material = this._materials.birdWing;
      wingMeshL.parent = wingL;
      wingMeshL.position.x = -0.13;

      const wingR = new TransformNode(`fbWRPiv_${segIdx}_${i}`, this.scene);
      wingR.parent = bRoot;
      wingR.position = new Vector3(0.06, 0.02, 0);
      const wingMeshR = MeshBuilder.CreateBox(`fbWR_${segIdx}_${i}`, { width: 0.26, height: 0.022, depth: 0.12 }, this.scene);
      wingMeshR.material = this._materials.birdWing;
      wingMeshR.parent = wingR;
      wingMeshR.position.x = 0.13;

      birds.push({ bRoot, wingL, wingR, baseX: bx, baseZ: bz, offset: i * 0.9 });
    }

    this._roadsideFlocks.push({
      seg: parent,
      flockRoot,
      localZ: z,
      sideSign,
      birds,
      spooked: false,
      flightTime: 0,
    });
  }

  _createAmbientBirds() {
    for (let i = 0; i < 4; i++) {
      const root = new TransformNode(`skyBird_${i}`, this.scene);
      const isHawk = i % 2 === 0;
      const mat = isHawk ? this._materials.birdHawk : this._materials.birdBody;

      const body = MeshBuilder.CreateCapsule(`skyBirdBody_${i}`, { radius: 0.1, height: 0.42, tessellation: 6 }, this.scene);
      body.material = mat;
      body.parent = root;
      body.rotation.x = Math.PI / 2;

      const tail = MeshBuilder.CreateCylinder(`skyBirdTail_${i}`, { diameterTop: 0.06, diameterBottom: 0.24, height: 0.22, tessellation: 5 }, this.scene);
      tail.material = mat;
      tail.parent = root;
      tail.rotation.x = -Math.PI / 2;
      tail.position = new Vector3(0, 0.01, 0.26);

      // Pivôs nos ombros das asas das aves do céu
      const leftWing = new TransformNode(`skyBirdWLPiv_${i}`, this.scene);
      leftWing.parent = root;
      leftWing.position = new Vector3(-0.08, 0.02, 0);
      const lwMesh = MeshBuilder.CreateSphere(`skyBirdWL_${i}`, { diameter: 0.68, segments: 5 }, this.scene);
      lwMesh.material = mat;
      lwMesh.parent = leftWing;
      lwMesh.scaling = new Vector3(1.05, 0.08, 0.34);
      lwMesh.position.x = -0.34;

      const rightWing = new TransformNode(`skyBirdWRPiv_${i}`, this.scene);
      rightWing.parent = root;
      rightWing.position = new Vector3(0.08, 0.02, 0);
      const rwMesh = MeshBuilder.CreateSphere(`skyBirdWR_${i}`, { diameter: 0.68, segments: 5 }, this.scene);
      rwMesh.material = mat;
      rwMesh.parent = rightWing;
      rwMesh.scaling = new Vector3(1.05, 0.08, 0.34);
      rwMesh.position.x = 0.34;

      this._optimizeStaticMeshes(root);

      root.position = new Vector3((i - 1.5) * 4.5, 6.2 + (i % 2) * 1.1, 36 + i * 18);
      this._flyingBirds.push({
        root,
        leftWing,
        rightWing,
        phase: i * 1.7,
        baseX: (i - 1.5) * 4.2,
        baseY: 6.2 + (i % 2) * 1.1,
        speedZ: isHawk ? 5.5 : 8.5,
        glideTimer: 0.8 + i * 0.45,
        isGliding: isHawk,
      });
    }
  }

  _createSkyClouds() {
    for (let i = 0; i < 5; i++) {
      const puffs = [-1.8, 0, 1.9].map((cx, pIdx) => {
        const puff = MeshBuilder.CreateSphere(
          `cloudPuff_${i}_${pIdx}`,
          { diameter: pIdx === 1 ? 4.4 : 3.2, segments: 5 },
          this.scene
        );
        puff.material = this._materials.cloud;
        puff.scaling = new Vector3(1.3, 0.55, 0.9);
        puff.position = new Vector3(cx, pIdx === 1 ? 0.5 : 0, (pIdx - 1) * 0.4);
        puff.computeWorldMatrix(true);
        return puff;
      });
      const cloud = Mesh.MergeMeshes(puffs, true, true, undefined, false, false);
      if (cloud) {
        cloud.name = `sertaoCloud_${i}`;
        cloud.material = this._materials.cloud;
        cloud.isPickable = false;
        cloud.doNotSyncBoundingInfo = true;
        cloud.position = new Vector3((i - 2) * 11, 16.5 + (i % 2) * 2.5, 25 + i * 24);
        this._clouds.push({ root: cloud, speedZ: 1.8 + (i % 3) * 0.6 });
      }
    }
  }

  _createSertaoSun() {
    // Sol/Lua do Sertão no horizonte acompanhando o ciclo de horário
    const sunMat = new StandardMaterial('sertaoSunMat', this.scene);
    sunMat.emissiveColor = new Color3(1.0, 0.94, 0.72);
    sunMat.diffuseColor = Color3.Black();
    sunMat.specularColor = Color3.Black();
    sunMat.disableLighting = true;
    sunMat.fogEnabled = false;

    const sun = MeshBuilder.CreateDisc('sertaoSun', { radius: 4.8, tessellation: 18 }, this.scene);
    sun.material = sunMat;
    sun.position = new Vector3(-22, 27, 118);
    sun.isPickable = false;
    sun.doNotSyncBoundingInfo = true;

    const haloMat = new StandardMaterial('sertaoSunHaloMat', this.scene);
    haloMat.emissiveColor = new Color3(1.0, 0.88, 0.60);
    haloMat.diffuseColor = Color3.Black();
    haloMat.specularColor = Color3.Black();
    haloMat.alpha = 0.24;
    haloMat.disableLighting = true;
    haloMat.fogEnabled = false;

    const halo = MeshBuilder.CreateDisc('sertaoSunHalo', { radius: 8.6, tessellation: 18 }, this.scene);
    halo.material = haloMat;
    halo.position = new Vector3(-22, 27, 119);
    halo.isPickable = false;
    halo.doNotSyncBoundingInfo = true;

    this._sunMesh = sun;
    this._sunHaloMesh = halo;
    this._sunMat = sunMat;
    this._sunHaloMat = haloMat;
  }

  _createNightSky() {
    const starMat = new StandardMaterial('sertaoStarMat', this.scene);
    starMat.emissiveColor = new Color3(0.95, 0.97, 1.0);
    starMat.diffuseColor = Color3.Black();
    starMat.specularColor = Color3.Black();
    starMat.disableLighting = true;
    starMat.fogEnabled = false;
    starMat.alpha = 0;
    this._starMat = starMat;

    for (let i = 0; i < 60; i++) {
      const star = MeshBuilder.CreateDisc(`sertaoStar_${i}`, { radius: 0.14 + (i % 4) * 0.06, tessellation: 6 }, this.scene);
      star.material = starMat;
      const sx = ((i * 37) % 96) - 48;
      const sy = 14 + ((i * 23) % 28);
      const sz = 104 + (i % 12);
      star.position = new Vector3(sx, sy, sz);
      star.isPickable = false;
      star.doNotSyncBoundingInfo = true;
      star.setEnabled(false);
      this._stars.push({ mesh: star, baseScale: 0.7 + (i % 3) * 0.35, phase: i * 1.13 });
    }

    const cometMat = new StandardMaterial('sertaoCometMat', this.scene);
    cometMat.emissiveColor = new Color3(0.86, 0.96, 1.0);
    cometMat.diffuseColor = Color3.Black();
    cometMat.specularColor = Color3.Black();
    cometMat.disableLighting = true;
    cometMat.fogEnabled = false;
    cometMat.alpha = 0.9;
    this._cometMat = cometMat;

    for (let i = 0; i < 2; i++) {
      const root = new TransformNode(`sertaoComet_${i}`, this.scene);
      const head = MeshBuilder.CreateSphere(`cometHead_${i}`, { diameter: 0.45, segments: 6 }, this.scene);
      head.material = cometMat;
      head.parent = root;
      const tail = MeshBuilder.CreateCylinder(`cometTail_${i}`, { diameterTop: 0.02, diameterBottom: 0.28, height: 5.5, tessellation: 6 }, this.scene);
      tail.material = cometMat;
      tail.parent = root;
      tail.rotation.z = Math.PI / 2;
      tail.position.x = -2.75;
      root.rotation.z = -0.35;
      root.setEnabled(false);
      this._comets.push({ root, active: false, timer: 1.5 + i * 3.0, vx: 28, vy: -11 });
    }
  }

  _createRainSystem() {
    const rainRoot = new TransformNode('sertaoRainRoot', this.scene);
    const rainMat = new StandardMaterial('sertaoRainMat', this.scene);
    rainMat.emissiveColor = new Color3(0.74, 0.86, 0.98);
    rainMat.diffuseColor = Color3.Black();
    rainMat.specularColor = Color3.Black();
    rainMat.disableLighting = true;
    rainMat.alpha = 0.45;
    this._rainMat = rainMat;

    for (let i = 0; i < 42; i++) {
      const drop = MeshBuilder.CreateBox(`rainDrop_${i}`, { width: 0.032, height: 1.15, depth: 0.032 }, this.scene);
      drop.material = rainMat;
      drop.parent = rainRoot;
      drop.rotation.z = 0.14;
      drop.isPickable = false;
      drop.doNotSyncBoundingInfo = true;
      drop.position = new Vector3(((i * 19) % 18) - 9, (i % 10) * 1.1 + 1, ((i * 29) % 36) - 4);
      this._rainDrops.push({ mesh: drop, speedY: 22 + (i % 5) * 3 });
    }
    rainRoot.setEnabled(false);
    this._rainRoot = rainRoot;
  }

  _createHomeDiorama() {
    const root = new TransformNode('homeDioramaRoot', this.scene);
    root.setEnabled(false);
    this._homeDiorama = root;
    this._loadHomeGlbAnimals(root);
  }

  async _loadSceneryGlbs() {
    const uniqueFiles = [...new Set(this._scenerySlots.map((s) => s.file))];
    await Promise.all(
      uniqueFiles.map(async (file) => {
        try {
          const container = await LoadAssetContainerAsync(`./models/${file}`, this.scene);
          this._sceneryContainers.set(file, container);
          const matching = this._scenerySlots.filter((s) => s.file === file);
          matching.forEach((slot, idx) => {
            const inst = container.instantiateModelsToScene(
              (name) => `${name}_env_${file}_${idx}`,
              false
            );
            const piv = new TransformNode(`envPiv_${file}_${idx}`, this.scene);
            piv.parent = slot.parent;
            piv.position.set(slot.x, slot.y, slot.z);
            piv.rotation.y = slot.rotY || 0;
            piv.scaling.setAll(slot.scale || 1);

            const gltfRoot = inst.rootNodes[0];
            gltfRoot.parent = piv;
            piv.computeWorldMatrix(true);
            const bounds = gltfRoot.getHierarchyBoundingVectors(true);
            if (Number.isFinite(bounds.min.y)) {
              gltfRoot.position.y -= (bounds.min.y - slot.y) / (slot.scale || 1);
            }
            for (const m of gltfRoot.getChildMeshes(false)) {
              m.isPickable = false;
              m.doNotSyncBoundingInfo = true;
            }
          });
        } catch (err) {
          console.warn(`Falha ao carregar cenário ${file}:`, err);
        }
      })
    );
  }

  async _loadHomeGlbAnimals(root) {
    const specs = [
      { file: 'boca_preta.glb', x: 1.55, z: 1.5, rotY: Math.PI / 2 - 0.55, scale: 1.05 },
      { file: 'tatu.glb', x: -1.65, z: 3.6, rotY: Math.PI - 0.45, scale: 0.92 },
      { file: 'bode.glb', x: -2.75, z: 6.2, rotY: -0.65, scale: 1.45 },
      { file: 'vaca.glb', x: 2.85, z: 12.0, rotY: -2.25, scale: 2.15 },
      { file: 'burro.glb', x: -2.85, z: 18.0, rotY: 0.65, scale: 2.05 },
      { file: 'jumento_branco.glb', x: 2.85, z: 24.0, rotY: -2.35, scale: 1.9 },
    ];
    for (const sp of specs) {
      try {
        const res = await ImportMeshAsync(sp.file, this.scene, { rootUrl: './models/' });
        const piv = new TransformNode(`homeGlb_${sp.file}`, this.scene);
        piv.parent = root;
        piv.position = new Vector3(sp.x, 0, sp.z);
        piv.rotation.y = sp.rotY;

        const orient = new TransformNode(`homeGlbOrient_${sp.file}`, this.scene);
        orient.parent = piv;
        orient.scaling.setAll(sp.scale);
        const gltfRoot = res.meshes[0];
        gltfRoot.parent = orient;

        piv.computeWorldMatrix(true);
        const bounds = gltfRoot.getHierarchyBoundingVectors(true);
        if (Number.isFinite(bounds.min.y)) {
          gltfRoot.position.y -= bounds.min.y / sp.scale;
        }
        for (const m of res.meshes) {
          m.isPickable = false;
        }
        for (const g of res.animationGroups || []) {
          g.stop();
        }
        this._homeAnimals.push({ piv, baseY: 0, baseRotY: sp.rotY, phase: sp.x + sp.z });
      } catch (err) {
        console.warn(`Falha ao carregar ${sp.file} na Home 3D:`, err);
      }
    }
  }

  setHomeMode(enabled) {
    this._homeMode = Boolean(enabled);
    if (this._homeDiorama) {
      this._homeDiorama.setEnabled(this._homeMode);
    }
  }

  setTrackProfile(profile = {}) {
    this._trackProfile = {
      mode: profile.mode || 'alternating',
      startBiome: profile.startBiome || 'classic',
      classicSpanChunks: Math.max(2, Number(profile.classicSpanChunks) || 7),
      sertaoSpanChunks: Math.max(2, Number(profile.sertaoSpanChunks) || 7),
    };
  }

  _pickPoolModule(biome, archetype) {
    if (biome === 'classic') {
      const activeClassic = new Set(this._activeSlots.filter((s) => s.biome === 'classic').map((s) => s.root));
      const free = this.segments.find((seg) => !activeClassic.has(seg));
      return free
        ? { root: free, biome: 'classic', archetype: 'classic', bridgeMeshes: null, hazardRocks: null, bridgeLanes: [0, 1] }
        : { root: this.segments[0], biome: 'classic', archetype: 'classic', bridgeMeshes: null, hazardRocks: null, bridgeLanes: [0, 1] };
    }

    const activeRoots = new Set(this._activeSlots.map((s) => s.root));
    const exactMatch = this._sertaoPool.find((m) => m.archetype === archetype && !activeRoots.has(m.root));
    const fallbackMatch = this._sertaoPool.find((m) => !activeRoots.has(m.root)) || this._sertaoPool[0];
    return exactMatch || fallbackMatch;
  }

  _configureSlotBridge(slot) {
    if (slot.archetype !== 'sertao_rio_pinguela') {
      slot.bridgeLanes = [0, 1, 2];
      return;
    }
    const combos = [
      [0, 1],
      [1, 2],
      [0, 2],
    ];
    const picked = combos[Math.floor(Math.random() * combos.length)];
    slot.bridgeLanes = picked;
    if (Array.isArray(slot.bridgeMeshes)) {
      for (let i = 0; i < slot.bridgeMeshes.length; i++) {
        slot.bridgeMeshes[i]?.setEnabled(picked.includes(i));
      }
    }
    if (Array.isArray(slot.hazardRocks)) {
      for (let i = 0; i < slot.hazardRocks.length; i++) {
        slot.hazardRocks[i]?.setEnabled(!picked.includes(i));
      }
    }
  }

  getActiveBiome() {
    const slot = this.getSegmentInfoAtWorldZ(0);
    return getTrackBiome(slot?.biome || this.biomeDirector.activeBiome);
  }

  getCurrentArchetypeLabel() {
    const slot = this.getSegmentInfoAtWorldZ(0);
    if (!slot || slot.biome === 'classic') return 'Estrada da Vila';
    const labels = {
      sertao_morro: 'Morro / Subida e Descida',
      sertao_rio_pinguela: 'Córrego & Pinguelas',
      sertao_tunel_pedra: 'Túnel Rochoso',
      sertao_desnivel: 'Vale / Desnível',
      sertao_estreito_lama: 'Estreito & Lama',
      sertao_plano_curva: 'Estrada Vermelha',
    };
    return labels[slot.archetype] || 'Sertão Nordestino';
  }

  getSegmentInfoAtWorldZ(zWorld) {
    for (const slot of this._activeSlots) {
      const zLocal = zWorld - slot.z;
      if (zLocal >= -0.05 && zLocal <= this.segmentLength + 0.05) {
        return {
          ...slot,
          zLocal: Math.max(0, Math.min(this.segmentLength, zLocal)),
        };
      }
    }
    return null;
  }

  getGroundHeightAt(zWorld, xWorld = 0) {
    const info = this.getSegmentInfoAtWorldZ(zWorld);
    if (!info || info.biome === 'classic') {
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
        biome: 'classic',
        archetype: 'classic',
      };
    }
    const evaluated = evaluateSegmentTerrain(
      info.archetype,
      info.zLocal,
      xWorld,
      this.segmentLength,
      info.bridgeLanes
    );
    return {
      ...evaluated,
      biome: info.biome,
      archetype: info.archetype,
    };
  }

  jumpToSertaoFeature(archetypeId) {
    // Usado no Modo de Teste para inspecionar imediatamente rios, túneis, morros e estreitos à frente
    this.biomeDirector.configure({
      mode: this._trackProfile.mode === 'classic_only' ? 'sertao_only' : this._trackProfile.mode,
      startBiome: 'sertao_brabo',
      classicSpanChunks: this._trackProfile.classicSpanChunks,
      sertaoSpanChunks: this._trackProfile.sertaoSpanChunks,
    });
    const targetIdx = this._activeSlots.findIndex((s) => s.z >= 14 && s.z <= 42);
    if (targetIdx < 0) return false;
    const oldSlot = this._activeSlots[targetIdx];
    const zKeep = oldSlot.z;
    oldSlot.root.setEnabled(false);

    const mod = this._pickPoolModule('sertao_brabo', archetypeId);
    mod.root.position.z = zKeep;
    mod.root.setEnabled(true);
    const nextSlot = {
      z: zKeep,
      root: mod.root,
      biome: 'sertao_brabo',
      archetype: mod.archetype,
      bridgeMeshes: mod.bridgeMeshes,
      hazardRocks: mod.hazardRocks,
      bridgeLanes: [0, 1],
    };
    this._configureSlotBridge(nextSlot);
    this._activeSlots[targetIdx] = nextSlot;
    return true;
  }

  setWeather({ cloudiness = 0, rain = 0 } = {}) {
    this._cloudiness = Math.max(0, Math.min(1, cloudiness));
    this._rainAmount = Math.max(0, Math.min(1, rain));
    if (this._rainRoot) {
      this._rainRoot.setEnabled(this._rainAmount > 0.05);
    }
    if (this._rainMat) {
      this._rainMat.alpha = 0.22 + this._rainAmount * 0.35;
    }
  }

  setAtmospherePhase(phase = 0) {
    const count = SKY_CELESTIAL_STAGES.length;
    const wrapped = ((phase % count) + count) % count;
    const i0 = Math.floor(wrapped) % count;
    const i1 = (i0 + 1) % count;
    const t = wrapped - Math.floor(wrapped);
    const smooth = t * t * (3 - 2 * t);

    const a = SKY_CELESTIAL_STAGES[i0];
    const b = SKY_CELESTIAL_STAGES[i1];

    // Calcula fator noturno (stage 3 = Luar do Sertão) para estrelas e cometas
    const n0 = i0 === 3 ? 1 : 0;
    const n1 = i1 === 3 ? 1 : 0;
    this._nightFactor = n0 + (n1 - n0) * smooth;
    if (this._starMat) {
      this._starMat.alpha = Math.max(0, (this._nightFactor - 0.35) / 0.65);
    }
    const showStars = this._nightFactor > 0.35;
    for (const s of this._stars) {
      if (s.mesh.isEnabled() !== showStars) {
        s.mesh.setEnabled(showStars);
      }
    }

    if (this._sunMesh && this._sunHaloMesh) {
      Vector3.LerpToRef(a.pos, b.pos, smooth, this._sunMesh.position);
      this._sunHaloMesh.position.set(
        this._sunMesh.position.x,
        this._sunMesh.position.y,
        this._sunMesh.position.z + 1
      );
    }
    if (this._sunMat) {
      Color3.LerpToRef(a.sun, b.sun, smooth, this._sunMat.emissiveColor);
    }
    if (this._sunHaloMat) {
      Color3.LerpToRef(a.halo, b.halo, smooth, this._sunHaloMat.emissiveColor);
      this._sunHaloMat.alpha = a.haloAlpha + (b.haloAlpha - a.haloAlpha) * smooth;
    }
    if (this._materials?.cloud) {
      Color3.LerpToRef(a.cloud, b.cloud, smooth, this._materials.cloud.diffuseColor);
      if (this._cloudiness > 0 || this._rainAmount > 0) {
        const stormTint = new Color3(0.66, 0.71, 0.78);
        const mix = Math.min(0.82, this._cloudiness * 0.45 + this._rainAmount * 0.65);
        Color3.LerpToRef(this._materials.cloud.diffuseColor, stormTint, mix, this._materials.cloud.diffuseColor);
      }
    }
  }

  _updateWeatherAndSkyFX(deltaTime, scrollSpeed = 0) {
    // Cintilação das estrelas e cometas riscando o céu noturno
    if (this._nightFactor > 0.35) {
      for (const s of this._stars) {
        const tw = s.baseScale * (0.72 + Math.sin(this._time * 3.1 + s.phase) * 0.28);
        s.mesh.scaling.setAll(tw);
      }
      for (const c of this._comets) {
        if (!c.active) {
          c.timer -= deltaTime;
          if (c.timer <= 0) {
            c.active = true;
            c.root.setEnabled(true);
            c.root.position.set(-42 + Math.random() * 20, 32 + Math.random() * 10, 108);
          }
        } else {
          c.root.position.x += c.vx * deltaTime;
          c.root.position.y += c.vy * deltaTime;
          if (c.root.position.x > 46 || c.root.position.y < 8) {
            c.active = false;
            c.root.setEnabled(false);
            c.timer = 3.2 + Math.random() * 4.0;
          }
        }
      }
    } else {
      for (const c of this._comets) {
        if (c.active) {
          c.active = false;
          c.root.setEnabled(false);
        }
      }
    }

    // Chuva rara no Sertão
    if (this._rainAmount > 0.05 && this._rainRoot) {
      for (const d of this._rainDrops) {
        d.mesh.position.y -= d.speedY * deltaTime;
        d.mesh.position.x -= 2.4 * deltaTime;
        d.mesh.position.z -= scrollSpeed * 0.35 * deltaTime;
        if (d.mesh.position.y < 0) {
          d.mesh.position.y = 10 + Math.random() * 3;
          d.mesh.position.x = (Math.random() - 0.5) * 18;
          d.mesh.position.z = -2 + Math.random() * 34;
        }
      }
    }
  }

  updateHome(deltaTime) {
    this._time += deltaTime;
    this._updateWeatherAndSkyFX(deltaTime, 1.5);
    for (const a of this._homeAnimals) {
      a.piv.position.y = a.baseY + Math.abs(Math.sin(this._time * 3.0 + a.phase)) * 0.04;
      a.piv.rotation.y = a.baseRotY + Math.sin(this._time * 1.3 + a.phase) * 0.12;
    }
    for (const c of this._clouds) {
      c.root.position.z -= c.speedZ * 0.6 * deltaTime;
      if (c.root.position.z < -15) {
        c.root.position.z = 115 + Math.random() * 20;
      }
    }
    for (const b of this._flyingBirds) {
      b.phase += deltaTime * 7.5;
      const flap = Math.sin(b.phase) * 0.42;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
      b.root.position.x = b.baseX + Math.sin(this._time * 0.6 + b.phase * 0.1) * 4.5;
    }
  }

  reset(profileOverride = null) {
    if (profileOverride) {
      this.setTrackProfile(profileOverride);
    }
    this.biomeDirector.configure(this._trackProfile);

    for (const seg of this.segments) seg.setEnabled(false);
    for (const mod of this._sertaoPool) mod.root.setEnabled(false);
    this._activeSlots = [];

    for (let i = 0; i < this.segmentCount; i++) {
      const zPos = this.startOffsetZ + i * this.segmentLength;
      // No início imediato na Nova Pista (z <= 0), garante solo nivelado sertao_plano_curva sob o Pedrinho
      if (this._trackProfile.mode === 'sertao_only' && i === 0) {
        this.biomeDirector.setForcedArchetype('sertao_plano_curva');
      }
      const spec = this.biomeDirector.nextSegmentSpec();
      const mod = this._pickPoolModule(spec.biome, spec.archetype);
      mod.root.position.z = zPos;
      mod.root.setEnabled(true);
      const slot = {
        z: zPos,
        root: mod.root,
        biome: mod.biome,
        archetype: mod.archetype,
        bridgeMeshes: mod.bridgeMeshes,
        hazardRocks: mod.hazardRocks,
        bridgeLanes: [0, 1],
      };
      this._configureSlotBridge(slot);
      this._activeSlots.push(slot);
    }

    for (const m of this._dustMotes) {
      m.mesh.setEnabled(false);
    }

    for (const fl of this._roadsideFlocks) {
      fl.spooked = false;
      fl.flightTime = 0;
      for (const b of fl.birds) {
        b.bRoot.position.set(b.baseX, 0, b.baseZ);
        b.bRoot.rotation.x = 0;
        b.wingL.rotation.z = 0;
        b.wingR.rotation.z = 0;
      }
    }
    for (let i = 0; i < this._flyingBirds.length; i++) {
      const b = this._flyingBirds[i];
      if (b.root.position.z < 28) {
        b.root.position.z = 42 + i * 18;
      }
    }
  }

  update(deltaTime, sfx = null) {
    this._time += deltaTime;
    this._updateWeatherAndSkyFX(deltaTime, this.speed);
    if (this._sertaoWaterTex) {
      this._sertaoWaterTex.vOffset = (this._sertaoWaterTex.vOffset + deltaTime * 0.45) % 1;
    }

    const moveZ = this.speed * deltaTime;
    let maxZ = -Infinity;

    for (const slot of this._activeSlots) {
      slot.z -= moveZ;
      slot.root.position.z = slot.z;
      if (slot.z > maxZ) {
        maxZ = slot.z;
      }
    }

    for (let i = 0; i < this._activeSlots.length; i++) {
      const slot = this._activeSlots[i];
      if (slot.z < this.startOffsetZ - this.segmentLength) {
        maxZ += this.segmentLength;
        slot.root.setEnabled(false);

        const nextSpec = this.biomeDirector.nextSegmentSpec();
        const mod = this._pickPoolModule(nextSpec.biome, nextSpec.archetype);
        mod.root.position.z = maxZ;
        mod.root.setEnabled(true);

        const nextSlot = {
          z: maxZ,
          root: mod.root,
          biome: mod.biome,
          archetype: mod.archetype,
          bridgeMeshes: mod.bridgeMeshes,
          hazardRocks: mod.hazardRocks,
          bridgeLanes: [0, 1],
        };
        this._configureSlotBridge(nextSlot);
        this._activeSlots[i] = nextSlot;

        for (const fl of this._roadsideFlocks) {
          if (fl.seg === mod.root) {
            fl.spooked = false;
            fl.flightTime = 0;
            for (const b of fl.birds) {
              b.bRoot.position.set(b.baseX, 0, b.baseZ);
              b.wingL.rotation.z = 0;
              b.wingR.rotation.z = 0;
            }
          }
        }
      }
    }

    const showDust = this.getActiveBiome().id === 'sertao_brabo';
    for (const d of this._dustMotes) {
      if (d.mesh.isEnabled() !== showDust) {
        d.mesh.setEnabled(showDust);
      }
      if (showDust) {
        d.phase += deltaTime * 2.4;
        d.mesh.position.z -= moveZ * 0.72;
        d.mesh.position.x += d.speedX * deltaTime;
        if (d.mesh.position.z < -4) {
          d.mesh.position.z = 28 + Math.random() * 14;
          d.mesh.position.x = (Math.random() - 0.5) * 9;
          const gy = this.getGroundHeightAt(d.mesh.position.z, d.mesh.position.x).y;
          d.mesh.position.y = Math.max(0.15, gy + 0.25 + Math.random() * 0.5);
        }
      }
    }

    for (const fl of this._roadsideFlocks) {
      if (!fl.seg.isEnabled()) continue;
      const worldZ = fl.seg.position.z + fl.localZ;
      if (!fl.spooked && worldZ < 17 && worldZ > 2) {
        fl.spooked = true;
        fl.flightTime = 0;
        sfx?.playBirdFlush();
      }
      if (fl.spooked) {
        fl.flightTime += deltaTime;
        const t = fl.flightTime;
        for (const b of fl.birds) {
          const flap = Math.sin(t * 24 + b.offset) * 0.65;
          b.wingL.rotation.z = flap;
          b.wingR.rotation.z = -flap;
          b.bRoot.position.x = b.baseX + fl.sideSign * t * 4.8;
          b.bRoot.position.y = t * 3.4 + b.offset * 0.3;
          b.bRoot.position.z = b.baseZ + t * 2.4;
        }
      } else {
        for (const b of fl.birds) {
          b.bRoot.rotation.x = Math.max(0, Math.sin(this._time * 5 + b.offset)) * 0.45;
        }
      }
    }

    for (const pb of this._perchingBirds) {
      pb.head.rotation.y = Math.sin(this._time * 1.6 + pb.phase) * 0.38;
    }

    for (const b of this._flyingBirds) {
      b.glideTimer -= deltaTime;
      if (b.glideTimer <= 0) {
        b.isGliding = !b.isGliding;
        b.glideTimer = b.isGliding ? 1.1 + Math.random() * 1.4 : 0.7 + Math.random() * 0.9;
      }

      const wLerp = 1 - Math.exp(-deltaTime * 10);
      if (b.isGliding) {
        const glideTilt = 0.08 + Math.sin(this._time * 1.5 + b.phase) * 0.05;
        b.leftWing.rotation.z += (glideTilt - b.leftWing.rotation.z) * wLerp;
        b.rightWing.rotation.z += (-glideTilt - b.rightWing.rotation.z) * wLerp;
      } else {
        b.phase += deltaTime * 8.5;
        const flap = Math.sin(b.phase) * 0.45;
        b.leftWing.rotation.z += (flap - b.leftWing.rotation.z) * wLerp;
        b.rightWing.rotation.z += (-flap - b.rightWing.rotation.z) * wLerp;
      }

      b.root.position.z -= (this.speed * 0.32 + b.speedZ) * deltaTime;
      const z = b.root.position.z;
      // Ao se aproximar, o pássaro ganha altitude e abre para as laterais evitando passar sobre a interface (HUD)
      const approachFactor = z < 38 ? Math.max(0, (38 - z) / 22) : 0;
      const lateralSign = b.baseX >= 0 ? 1 : -1;
      const wavePhase = this._time * 0.9 + b.phase * 0.1;
      b.root.position.x = b.baseX + Math.sin(wavePhase) * 3.2 + lateralSign * approachFactor * 6.5;
      b.root.position.y = b.baseY + Math.cos(this._time * 1.2 + b.phase * 0.15) * 0.35 + approachFactor * 5.2;
      b.root.rotation.z = -Math.cos(wavePhase) * 0.18;

      if (z < 12) {
        b.root.position.z = 98 + Math.random() * 24;
        b.baseX = (Math.random() - 0.5) * 14;
      }
    }

    for (const c of this._clouds) {
      c.root.position.z -= (this.speed * 0.08 + c.speedZ) * deltaTime;
      if (c.root.position.z < -15) {
        c.root.position.z = 115 + Math.random() * 20;
      }
    }
  }
}
