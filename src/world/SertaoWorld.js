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
import { FresnelParameters } from '@babylonjs/core/Materials/fresnelParameters.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.pure.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.pure.js';
import {
  BiomeDirector,
  SERTAO_DEFAULT_SPAN_CHUNKS,
  SERTAO_REGIONS,
  SERTAO_TOTAL_TARGET_METERS,
  evaluateSegmentTerrain,
  getSertaoRegionByMeters,
  getTrackBiome,
} from './TrackBiomes.js';
import {
  fbm3,
  createDetailedRoadTextures,
  createDetailedGroundTextures,
  createDetailedRockTextures,
  createDetailedWoodTextures,
  createDetailedWaterTextures,
  createOrganicRockMesh,
  createTunnelVaultSectionMesh,
  createStratifiedSerroteMesh,
  buildNaturalCrookedTree,
} from './SertaoVisualBuilders.js';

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
    this._motes = [];
    this._moteMat = null;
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
    this._sertaoWaterBump = null;
    this._time = 0;
    this._segInfoScratch = {};
    this._groundScratch = {};

    this.biomeDirector = new BiomeDirector();
    this._trackProfile = {
      mode: 'alternating',
      startBiome: 'classic',
      classicSpanChunks: 7,
      sertaoSpanChunks: SERTAO_DEFAULT_SPAN_CHUNKS,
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
    this._createAmbientMotes();
    this._createHomeDiorama();
    this.reset();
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

    const classicRoadPair = createDetailedRoadTextures(this.scene, 'classic');
    const roadMat = new StandardMaterial('sertaoDirtRoadMat', this.scene);
    roadMat.diffuseTexture = classicRoadPair.diffuseTex;
    roadMat.bumpTexture = classicRoadPair.bumpTex;
    roadMat.bumpTexture.level = 0.55;
    roadMat.specularColor = new Color3(0.06, 0.04, 0.02);
    roadMat.specularPower = 38;

    const classicGroundPair = createDetailedGroundTextures(this.scene, 'classic');
    const groundMat = new StandardMaterial('sertaoCaatingaMat', this.scene);
    groundMat.diffuseTexture = classicGroundPair.diffuseTex;
    groundMat.bumpTexture = classicGroundPair.bumpTex;
    groundMat.bumpTexture.level = 0.45;
    groundMat.specularColor = new Color3(0.04, 0.03, 0.02);
    groundMat.specularPower = 40;

    const sertaoRoadPair = createDetailedRoadTextures(this.scene, 'sertao');
    const redRoadMat = new StandardMaterial('sertaoRedRoadMat', this.scene);
    redRoadMat.diffuseTexture = sertaoRoadPair.diffuseTex;
    redRoadMat.bumpTexture = sertaoRoadPair.bumpTex;
    redRoadMat.bumpTexture.level = 0.65;
    redRoadMat.specularColor = new Color3(0.07, 0.04, 0.02);
    redRoadMat.specularPower = 36;

    const sertaoGroundPair = createDetailedGroundTextures(this.scene, 'sertao');
    const redGroundMat = new StandardMaterial('sertaoRedCaatingaMat', this.scene);
    redGroundMat.diffuseTexture = sertaoGroundPair.diffuseTex;
    redGroundMat.bumpTexture = sertaoGroundPair.bumpTex;
    redGroundMat.bumpTexture.level = 0.55;
    redGroundMat.specularColor = new Color3(0.04, 0.03, 0.02);
    redGroundMat.specularPower = 40;

    const waterPair = createDetailedWaterTextures(this.scene);
    this._sertaoWaterTex = waterPair.diffuseTex;
    this._sertaoWaterBump = waterPair.bumpTex;
    const waterMat = new StandardMaterial('sertaoCreekWaterPbr', this.scene);
    waterMat.diffuseColor = new Color3(0.10, 0.46, 0.62);
    waterMat.diffuseTexture = waterPair.diffuseTex;
    waterMat.bumpTexture = waterPair.bumpTex;
    waterMat.bumpTexture.level = 0.26;
    waterMat.specularColor = new Color3(0.42, 0.60, 0.68);
    waterMat.specularPower = 84;
    waterMat.emissiveColor = new Color3(0.02, 0.14, 0.22);
    waterMat.alpha = 0.76;
    if (this.scene.environmentTexture) {
      waterMat.reflectionTexture = this.scene.environmentTexture;
      waterMat.reflectionFresnelParameters = new FresnelParameters();
      waterMat.reflectionFresnelParameters.bias = 0.04;
      waterMat.reflectionFresnelParameters.power = 3.4;
      waterMat.reflectionFresnelParameters.leftColor = new Color3(0.48, 0.76, 0.88);
      waterMat.reflectionFresnelParameters.rightColor = new Color3(0.05, 0.22, 0.32);
    }

    const mudMat = new StandardMaterial('sertaoMudStd', this.scene);
    mudMat.diffuseColor = new Color3(0.22, 0.10, 0.05);
    mudMat.diffuseTexture = sertaoRoadPair.diffuseTex;
    mudMat.bumpTexture = sertaoRoadPair.bumpTex;
    mudMat.bumpTexture.level = 0.36;
    mudMat.specularColor = new Color3(0.32, 0.22, 0.14);
    mudMat.specularPower = 54;
    mudMat.emissiveColor = new Color3(0.02, 0.01, 0.0);

    const rockPair = createDetailedRockTextures(this.scene);
    const makeRockMat = (name, r, g, b, bumpLevel = 0.75) => {
      const mat = new StandardMaterial(name, this.scene);
      mat.diffuseColor = new Color3(r, g, b);
      mat.diffuseTexture = rockPair.diffuseTex;
      mat.bumpTexture = rockPair.bumpTex;
      mat.bumpTexture.level = bumpLevel;
      mat.specularColor = new Color3(0.08, 0.06, 0.04);
      mat.specularPower = 28;
      return mat;
    };

    const woodPair = createDetailedWoodTextures(this.scene);
    const makeWoodMat = (name, r, g, b) => {
      const mat = new StandardMaterial(name, this.scene);
      mat.diffuseColor = new Color3(r, g, b);
      mat.diffuseTexture = woodPair.diffuseTex;
      mat.bumpTexture = woodPair.bumpTex;
      mat.bumpTexture.level = 0.58;
      mat.specularColor = new Color3(0.05, 0.04, 0.02);
      mat.specularPower = 32;
      return mat;
    };

    const sandstoneMat = makeRockMat('sertaoSandstone', 0.96, 0.84, 0.76, 0.85);
    const sandstoneDarkMat = makeRockMat('sertaoSandstoneDark', 0.78, 0.66, 0.58, 0.90);
    const plankMat = makeWoodMat('sertaoBridgePlank', 0.96, 0.86, 0.74);
    const bridgeRailMat = makeWoodMat('sertaoBridgeRail', 0.76, 0.66, 0.56);

    const mats = {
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
      shoulder: makeRockMat('sertaoShoulder', 0.92, 0.78, 0.62, 0.45),
      wood: makeWoodMat('sertaoWood', 0.82, 0.72, 0.60),
      woodPale: makeWoodMat('sertaoWoodPale', 1.0, 0.92, 0.82),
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
      rockA: makeRockMat('sertaoLajedoA', 0.88, 0.82, 0.76, 0.70),
      rockB: makeRockMat('sertaoLajedoB', 0.94, 0.84, 0.74, 0.70),
      termite: makeMat('sertaoCupim', 0.62, 0.34, 0.19),
      hill: makeRockMat('sertaoSerrote', 0.96, 0.80, 0.68, 0.55),
      hillFar: makeRockMat('sertaoSerroteFar', 0.88, 0.76, 0.68, 0.45),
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

    for (const [k, m] of Object.entries(mats)) {
      if (k === 'creekWater' || k === 'cloud') continue;
      if (Array.isArray(m)) {
        for (const sub of m) sub.freeze?.();
      } else {
        m.freeze?.();
      }
    }
    return mats;
  }

  _optimizeStaticMeshes(root) {
    for (const mesh of root.getChildMeshes()) {
      mesh.isPickable = false;
      mesh.doNotSyncBoundingInfo = true;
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
      const key = `${mesh.material.uniqueId}_${mesh.isVerticesDataPresent('color') ? 'vc' : 'nc'}`;
      let entry = byMaterial.get(key);
      if (!entry) {
        entry = { mat: mesh.material, group: [] };
        byMaterial.set(key, entry);
      }
      entry.group.push(mesh);
    }

    let groupIdx = 0;
    for (const { mat, group } of byMaterial.values()) {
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

  _buildRibbonSurface(name, xStops, zSteps, widthFn, yFn, uScale, vScale, mat, parent, colorFn = null) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const colors = colorFn ? [] : null;
    const indices = [];
    const cols = xStops.length;

    for (let zi = 0; zi <= zSteps; zi++) {
      const z = (zi / zSteps) * this.segmentLength;
      const v = (zi / zSteps) * vScale;
      for (let xi = 0; xi < cols; xi++) {
        const baseX = xStops[xi];
        const x = widthFn(baseX, z);
        const y = yFn(z, x, baseX);
        positions.push(x, y, z);
        normals.push(0, 1, 0);
        uvs.push((xi / (cols - 1)) * uScale, v);
        if (colors) {
          const c = colorFn(z, x, y, baseX);
          colors.push(c[0], c[1], c[2], 1);
        }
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
    // Garante continuidade C1 das normais nas bordas z=0 e z=segmentLength entre módulos
    for (let xi = 0; xi < cols; xi++) {
      const i0 = xi * 3;
      const i1 = ((cols) + xi) * 3;
      const in0 = (zSteps * cols + xi) * 3;
      const in1 = ((zSteps - 1) * cols + xi) * 3;
      normals[i0] = normals[i1] * 0.4;
      normals[i0 + 1] = Math.max(0.95, normals[i0 + 1]);
      normals[i0 + 2] = 0;
      normals[in0] = normals[in1] * 0.4;
      normals[in0 + 1] = Math.max(0.95, normals[in0 + 1]);
      normals[in0 + 2] = 0;
    }
    const mesh = new Mesh(name, this.scene);
    const vd = new VertexData();
    vd.positions = positions;
    vd.normals = normals;
    vd.uvs = uvs;
    if (colors) vd.colors = colors;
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
      'sertao_lajedo',
      'sertao_fazenda_roca',
      'sertao_mata_fechada',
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
    const zSteps = 20;
    const isNarrow = archetype === 'sertao_estreito_lama';
    const isRiver = archetype === 'sertao_rio_pinguela';
    const isTunnel = archetype === 'sertao_tunel_pedra';
    const isLajedo = archetype === 'sertao_lajedo';
    const isFazenda = archetype === 'sertao_fazenda_roca';
    const isMata = archetype === 'sertao_mata_fechada';

    const terrainY = (z, x = 0) => {
      const info = evaluateSegmentTerrain(archetype, z, x, this.segmentLength, [], lanes);
      const edgeBlend = Math.min(1, z / 3.5, (this.segmentLength - z) / 3.5);
      if (isRiver) {
        // Borda irregular orgânica da margem onde a água encontra o terreno seco
        const shoreRipple = Math.abs(x) > 4.2 || z < 6.4 || z > 17.6
          ? fbm3(x * 0.28, 0, z * 0.24, idx + 41) * 0.16 * edgeBlend
          : 0;
        const sideLift = Math.max(0, Math.abs(x) - 6.0) * 0.035 * edgeBlend;
        return info.y + shoreRipple + sideLift;
      }
      const distSide = Math.max(0, Math.abs(x) - 5.45);
      const organicSlope = distSide > 0.30 ? fbm3(x * 0.22, 0, z * 0.22, idx + 3) * 0.22 : 0;
      const bankRise = distSide > 0.25
        ? (Math.min(1.85, distSide * (isNarrow ? 0.13 : 0.06)) + organicSlope) * edgeBlend
        : 0;
      return info.y + bankRise;
    };

    const roadXFn = (baseX, z) => {
      const info = evaluateSegmentTerrain(archetype, z, baseX, this.segmentLength, [], lanes);
      const boundaryPin = Math.min(1, z / 2.2, (this.segmentLength - z) / 2.2);
      // Borda externa da estrada oscila organicamente apenas para fora, mantendo largura confortável nas 3 trilhas
      const edgeJaggy = Math.abs(baseX) >= 4.7
        ? Math.sign(baseX) * (0.04 + Math.abs(fbm3(baseX * 0.5, 0, z * 0.35, idx + 9)) * 0.28) * boundaryPin
        : 0;
      return baseX + info.bendX * 0.18 + edgeJaggy;
    };

    const terrainColorAO = (z, x, y, baseX) => {
      let lum = 1.0;
      if (isTunnel && z >= 2.5 && z <= 21.5) {
        const insideT = Math.sin(((z - 2.5) / 19.0) * Math.PI);
        lum *= 1.0 - insideT * 0.34;
      }
      if (isRiver && z >= 4.2 && z <= 19.8) {
        const bankWet = Math.sin(((z - 4.2) / 15.6) * Math.PI);
        const deepDark = y < -0.32 ? 0.42 : 0.24;
        lum *= 1.0 - bankWet * deepDark;
      }
      if (isMata && z >= 2.0 && z <= 22.0) {
        const shade = Math.sin(((z - 2.0) / 20.0) * Math.PI);
        lum *= 1.0 - shade * 0.14; // Sombra fresca das copas na Caatinga densa
      }
      if (isLajedo && y > 0.45 && Math.abs(baseX) < 4.5) {
        lum = Math.min(1.09, lum + 0.05);
      }
      if (Math.abs(baseX) >= 5.0 && Math.abs(baseX) <= 6.2) {
        lum *= 0.90; // Sombra sutil no encontro estrada <-> barranco externo
      }
      if (y > 1.1) {
        lum = Math.min(1.08, lum + 0.06); // Destaque solar no topo de morros
      }
      // Mistura suave nas bordas de entrada/saída (z < 3m e z > 21m) para suavizar a emenda entre pistas
      const seamBlend = z < 3.0 ? 1 - z / 3.0 : z > 21.0 ? (z - 21.0) / 3.0 : 0;
      const r = lum * (1 + seamBlend * 0.06);
      const g = lum * (0.99 - seamBlend * 0.03);
      const b = lum * (0.97 - seamBlend * 0.09);
      return [r, g, b];
    };

    // Malha principal da estrada vermelha larga com relevo orgânico + AO nos vértices e emenda perfeitamente contínua
    this._buildRibbonSurface(
      `redRoadMesh_${idx}`,
      [-5.15, -3.45, -1.75, 0, 1.75, 3.45, 5.15],
      zSteps,
      roadXFn,
      (z, x, baseX) => {
        const boundaryPin = Math.min(1, z / 2.2, (this.segmentLength - z) / 2.2);
        const micro = Math.abs(baseX) < 4.5 ? fbm3(x * 0.4, 0, z * 0.45, idx + 5) * 0.025 * boundaryPin : 0;
        return terrainY(z, x) + 0.018 + micro;
      },
      1.0,
      2.0,
      this._materials.redRoad,
      root,
      terrainColorAO
    );

    // Solo externo da Caatinga avermelhada encaixado nas bordas irregulares da estrada alargada
    [-1, 1].forEach((sideSign, sIdx) => {
      const outerXStops = sideSign < 0
        ? [-34, -18, -10.5, -7.0, -5.05]
        : [5.05, 7.0, 10.5, 18, 34];
      this._buildRibbonSurface(
        `redGroundMesh_${idx}_${sIdx}`,
        outerXStops,
        zSteps,
        (baseX, z) => {
          if (Math.abs(baseX) <= 5.2) return roadXFn(sideSign * 5.05, z);
          return baseX;
        },
        (z, x) => terrainY(z, x) - 0.008,
        1.0,
        1.0,
        this._materials.redGround,
        root,
        terrainColorAO
      );
    });

    // Cercas rústicas de madeira largas (alinhadas às bordas externas) interrompendo em rios e túneis
    [-5.45, 5.45].forEach((baseFenceX, fSide) => {
      for (let z = 1.5; z < this.segmentLength; z += 4.5) {
        if (isRiver && z >= 4.2 && z <= 19.8) continue;
        if (isTunnel && z >= 2.5 && z <= 21.5) continue;
        const xOff = baseFenceX;
        const tInfo = evaluateSegmentTerrain(archetype, z, xOff, this.segmentLength, [], lanes);
        const jitterX = Math.sin(z * 1.7 + idx) * 0.06;
        const fx = xOff + tInfo.bendX * 0.18 + jitterX;
        const fy = terrainY(z, fx);
        const post = MeshBuilder.CreateCylinder(
          `sPost_${idx}_${fSide}_${z}`,
          { diameterTop: 0.13, diameterBottom: 0.19, height: 1.18, tessellation: 6 },
          this.scene
        );
        post.material = this._materials.wood;
        post.parent = root;
        post.position = new Vector3(fx, fy + 0.50, z);
        post.rotation.z = (fSide === 0 ? 1 : -1) * (0.04 + Math.sin(z + idx) * 0.03);

        const zNext = z + 4.5;
        const blockedRiver = isRiver && zNext >= 4.2 && z <= 19.8;
        const blockedTunnel = isTunnel && zNext >= 2.5 && z <= 21.5;
        if (zNext < this.segmentLength && !blockedRiver && !blockedTunnel) {
          const fxNext = xOff + evaluateSegmentTerrain(archetype, zNext, xOff, this.segmentLength, [], lanes).bendX * 0.18 + Math.sin(zNext * 1.7 + idx) * 0.06;
          const fyNext = terrainY(zNext, fxNext);
          const midY = (fy + fyNext) * 0.5;
          const railPitch = -Math.atan2(fyNext - fy, 4.5);
          [0.42, 0.82].forEach((ry, rIdx) => {
            const rail = MeshBuilder.CreateBox(
              `sRail_${idx}_${fSide}_${z}_${rIdx}`,
              { width: 0.065, height: 0.08, depth: 4.62 },
              this.scene
            );
            rail.material = this._materials.woodPale;
            rail.parent = root;
            rail.position = new Vector3((fx + fxNext) * 0.5, midY + ry, z + 2.25);
            rail.rotation.x = railPitch;
          });
        }
      }
    });

    // Vegetação da Caatinga distribuída organicamente bem fora do leito do rio e da pista alargada
    const sideMain = idx % 2 === 0 ? -1 : 1;
    const plants = [
      { file: 'env_mandacaru.glb', x: sideMain * (7.2 + (idx % 3) * 0.45), z: isRiver ? 2.6 : 4.3 + (idx % 2) * 0.9, scale: 1.02 + (idx % 3) * 0.08 },
      { file: 'env_xiquexique.glb', x: -sideMain * (6.7 + (idx % 2) * 0.55), z: isRiver ? 21.4 : 9.8 + (idx % 3) * 0.6, scale: 0.96 + (idx % 2) * 0.12 },
      { file: 'env_coroa.glb', x: sideMain * (6.6 + (idx % 3) * 0.35), z: 14.5 + (idx % 2) * 0.8, scale: 1.0 },
      { file: 'env_mandacaru.glb', x: -sideMain * (7.7 + (idx % 2) * 0.6), z: 19.8, scale: 0.94 },
      { file: 'env_palma.glb', x: sideMain * 7.1, z: 21.2, scale: 1.05 },
    ];
    for (const plant of plants) {
      if (isRiver && plant.z >= 4.8 && plant.z <= 19.2) continue;
      const py = terrainY(plant.z, plant.x);
      this._scenerySlots.push({
        file: plant.file,
        parent: root,
        x: plant.x,
        y: py - 0.08,
        z: plant.z,
        rotY: ((idx * 1.3 + plant.z * 0.7) % (Math.PI * 2)),
        scale: plant.scale,
      });
      this._addGroundShadow(root, `sPlantSh_${idx}_${plant.z}`, plant.x, plant.z, 1.15);
    }

    if ((idx % 2 === 0 || isFazenda) && !isRiver && !isLajedo) {
      const houseSide = isFazenda ? -1 : 1;
      const hx = houseSide * 12.6;
      const hy = terrainY(12.2, hx);
      this._scenerySlots.push({
        file: 'env_house.glb',
        parent: root,
        x: hx,
        y: hy - 0.08,
        z: 12.2,
        rotY: houseSide > 0 ? -0.22 : Math.PI + 0.22,
        scale: 0.98,
      });
      this._addGroundShadow(root, `sHouseSh_${idx}`, hx, 12.2, 3.3);
      if (isFazenda) {
        const h2y = terrainY(15.6, 13.4);
        this._scenerySlots.push({
          file: 'env_house.glb',
          parent: root,
          x: 13.4,
          y: h2y - 0.08,
          z: 15.6,
          rotY: -0.35,
          scale: 0.92,
        });
        this._addGroundShadow(root, `sHouseSh2_${idx}`, 13.4, 15.6, 3.1);
      }
      this._addSerroteHill(root, 100 + idx, -houseSide * 21.0, 13.5);
    } else if (!isRiver) {
      const ty = terrainY(15.2, -9.4);
      this._scenerySlots.push({
        file: 'env_juazeiro.glb',
        parent: root,
        x: -9.4,
        y: ty - 0.08,
        z: 15.2,
        rotY: idx * 0.85,
        scale: isMata ? 1.24 : 1.10,
      });
      this._addGroundShadow(root, `sTreeSh_${idx}`, -9.4, 15.2, 2.7);
      this._addSerroteHill(root, 100 + idx, 21.5, 12.5);
    }

    if (isMata) {
      const my2 = terrainY(8.4, 9.2);
      this._scenerySlots.push(
        { file: 'env_juazeiro.glb', parent: root, x: 9.2, y: my2 - 0.08, z: 8.4, rotY: idx + 1.2, scale: 1.20 },
        { file: 'env_palma.glb', parent: root, x: -7.6, y: terrainY(18.6, -7.6) - 0.08, z: 18.6, rotY: 0.6, scale: 1.14 },
        { file: 'env_mandacaru.glb', parent: root, x: 7.4, y: terrainY(17.2, 7.4) - 0.08, z: 17.2, rotY: 1.7, scale: 1.15 }
      );
      this._addGroundShadow(root, `sMataSh_${idx}`, 9.2, 8.4, 2.8);
    }

    // Árvores retorcidas com raízes no chão + pedras estratificadas parciais nas margens externas + capim seco orgânico
    const treeZList = isMata ? [2.8, 7.4, 12.2, 16.8, 21.4] : [3.6, 10.6, 17.4, 21.6];
    treeZList.forEach((rz, ri) => {
      if (isRiver && rz >= 4.8 && rz <= 19.2) return;
      const rx = (ri % 2 === 0 ? 1 : -1) * (6.85 + ((ri + idx) % 3) * 0.85);
      const ry = terrainY(rz, rx);
      buildNaturalCrookedTree(
        root,
        `sCrookTree_${idx}_${ri}`,
        this.scene,
        this._materials.wood,
        this._materials.canopyDeep,
        rx,
        ry - 0.04,
        rz,
        idx * 7 + ri,
        isMata ? false : ri % 2 === 0
      );
      this._addGroundShadow(root, `sCrkSh_${idx}_${ri}`, rx, rz, 1.45);
    });

    for (let si = 0; si < 7; si++) {
      const sz = 2.4 + si * 3.1 + Math.sin(si * 2.1 + idx) * 0.65;
      if (isRiver && sz >= 5.2 && sz <= 18.8) continue;
      if (isTunnel && sz >= 2.8 && sz <= 21.2) continue;
      const side = (si + idx) % 2 === 0 ? -1 : 1;
      const sx = side * (5.25 + (si % 2) * 0.36);
      const sy = terrainY(sz, sx);
      const stone = createOrganicRockMesh(`sEdgeRock_${idx}_${si}`, this.scene, {
        rx: 0.34 + (si % 3) * 0.14,
        ry: 0.18 + (si % 2) * 0.10,
        rz: 0.38 + (si % 3) * 0.12,
        seed: idx * 17 + si,
        latSteps: 4,
        lonSteps: 7,
      });
      stone.material = this._materials.sandstone;
      stone.parent = root;
      stone.position = new Vector3(sx, sy - 0.09, sz);
      stone.rotation.y = si * 1.1;

      const tuft = MeshBuilder.CreateSphere(`sGrassTuft_${idx}_${si}`, { diameter: 0.44 + (si % 2) * 0.16, segments: 5 }, this.scene);
      tuft.material = this._materials.dryGrass;
      tuft.parent = root;
      tuft.scaling = new Vector3(1.15, 0.38, 0.95);
      tuft.position = new Vector3(sx + side * 0.52, sy + 0.03, sz + 0.62);
    }

    // Elementos específicos de cada módulo natural do Sertão
    const bridgeMeshes = [];
    const hazardRocks = [];

    if (isRiver) {
      // Lâmina d'água PBR semitransparente revelando o leito submerso com seixos e pedras
      const water = MeshBuilder.CreateBox(
        `creekWater_${idx}`,
        { width: 58, height: 0.05, depth: 12.6 },
        this.scene
      );
      water.material = this._materials.creekWater;
      water.parent = root;
      water.position = new Vector3(0, -0.34, 12.0);
      water.isPickable = false;

      // Pedras de leito submersas e marginais ao longo do córrego
      for (let rx = -15; rx <= 15; rx += 2.8) {
        [6.1, 10.2, 13.8, 17.9].forEach((rz, bi) => {
          if (Math.abs(rx) < 4.2 && (bi === 1 || bi === 2)) return;
          const subRock = createOrganicRockMesh(`creekBedRock_${idx}_${rx}_${bi}`, this.scene, {
            rx: 0.45 + ((Math.abs(rx) + bi) % 3) * 0.16,
            ry: 0.24 + (bi % 2) * 0.10,
            rz: 0.42 + (bi % 3) * 0.14,
            seed: Math.round(Math.abs(rx) * 5 + bi * 11),
            latSteps: 4,
            lonSteps: 6,
            baseColor: [0.38, 0.34, 0.32],
            topColor: [0.88, 0.80, 0.72],
            strataColor: [0.64, 0.58, 0.52],
          });
          subRock.material = this._materials.sandstoneDark;
          subRock.parent = root;
          subRock.position = new Vector3(rx + Math.sin(rz) * 0.4, bi === 0 || bi === 3 ? -0.28 : -0.68, rz);
        });
      }

      // 3 pinguelas artesanais com tábuas variadas, pilares fincados no rio e cordas tensionadas
      for (let laneIdx = 0; laneIdx < 3; laneIdx++) {
        const lx = lanes[laneIdx];
        const bGroup = new TransformNode(`pinguela_${idx}_${laneIdx}`, this.scene);
        bGroup.parent = root;

        let plankCount = 0;
        for (let z = 4.5; z <= 19.5; z += 0.78) {
          const bY = evaluateSegmentTerrain(archetype, z, lx, this.segmentLength, [0, 1, 2], lanes).y;
          const tiltZ = Math.sin(plankCount * 1.9 + laneIdx) * 0.018;
          const rotY = Math.cos(plankCount * 2.3 + idx) * 0.024;
          const plank = MeshBuilder.CreateBox(
            `plank_${idx}_${laneIdx}_${plankCount}`,
            {
              width: 1.44 + (plankCount % 3) * 0.07,
              height: 0.11,
              depth: 0.56 + (plankCount % 2) * 0.06,
            },
            this.scene
          );
          plank.material = plankCount % 2 === 0 ? this._materials.bridgePlank : this._materials.woodPale;
          plank.parent = bGroup;
          plank.position = new Vector3(lx, bY - 0.04, z);
          plank.rotation.set(0, rotY, tiltZ);
          plank.isPickable = false;
          plankCount++;
        }

        // Longarinas e pilares descendo até o fundo do leito (-0.95m) + cabos laterais de corda
        [-0.60, 0.60].forEach((sx, sIdx) => {
          const stringer = MeshBuilder.CreateCylinder(
            `bStringer_${idx}_${laneIdx}_${sIdx}`,
            { diameter: 0.16, height: 15.8, tessellation: 7 },
            this.scene
          );
          stringer.material = this._materials.bridgeRail;
          stringer.parent = bGroup;
          stringer.rotation.x = Math.PI / 2;
          stringer.position = new Vector3(lx + sx, 0.04, 12.0);
          stringer.isPickable = false;

          const stanchionZs = [5.0, 9.6, 14.4, 19.0];
          stanchionZs.forEach((pz, pIdx) => {
            const pSt = MeshBuilder.CreateCylinder(
              `bStanchion_${idx}_${laneIdx}_${sIdx}_${pIdx}`,
              { diameterTop: 0.12, diameterBottom: 0.16, height: 1.65, tessellation: 6 },
              this.scene
            );
            pSt.material = this._materials.wood;
            pSt.parent = bGroup;
            pSt.position = new Vector3(lx + sx * 1.15, -0.14, pz);
            pSt.isPickable = false;

            if (pIdx < stanchionZs.length - 1) {
              const zN = stanchionZs[pIdx + 1];
              const rope = MeshBuilder.CreateCylinder(
                `bRope_${idx}_${laneIdx}_${sIdx}_${pIdx}`,
                { diameter: 0.045, height: zN - pz + 0.1, tessellation: 5 },
                this.scene
              );
              rope.material = this._materials.woodPale;
              rope.parent = bGroup;
              rope.rotation.x = Math.PI / 2;
              rope.position = new Vector3(lx + sx * 1.15, 0.56, (pz + zN) * 0.5);
              rope.isPickable = false;
            }
          });
        });

        // Pedras de encosto integrando entrada e saída da pinguela às margens de terra
        [4.1, 19.9].forEach((az, ai) => {
          const anchor = createOrganicRockMesh(`bAnchor_${idx}_${laneIdx}_${ai}`, this.scene, {
            rx: 0.85,
            ry: 0.22,
            rz: 0.45,
            seed: laneIdx * 13 + ai,
            latSteps: 4,
            lonSteps: 6,
          });
          anchor.material = this._materials.sandstoneDark;
          anchor.parent = bGroup;
          anchor.position = new Vector3(lx, -0.02, az);
        });

        this._mergeStaticMeshesByMaterial(bGroup, 300 + idx * 3 + laneIdx);
        bridgeMeshes.push(bGroup);

        // Rochas orgânicas semi-submersas no vão sem ponte (substituem os triângulos)
        const hGroup = new TransformNode(`creekHazard_${idx}_${laneIdx}`, this.scene);
        hGroup.parent = root;
        for (let hi = 0; hi < 4; hi++) {
          const hRock = createOrganicRockMesh(`creekHazRock_${idx}_${laneIdx}_${hi}`, this.scene, {
            rx: 0.48 + (hi % 2) * 0.16,
            ry: 0.36 + (hi % 3) * 0.08,
            rz: 0.52,
            seed: idx * 31 + laneIdx * 7 + hi,
            latSteps: 5,
            lonSteps: 8,
            baseColor: [0.42, 0.36, 0.34],
            topColor: [0.98, 0.90, 0.82],
            strataColor: [0.76, 0.66, 0.58],
          });
          hRock.material = this._materials.sandstoneDark;
          hRock.parent = hGroup;
          hRock.position = new Vector3(lx + (hi % 2 === 0 ? -0.26 : 0.26), -0.34, 8.6 + hi * 2.3);
          hRock.rotation.y = hi * 1.3;
        }
        this._mergeStaticMeshesByMaterial(hGroup, 400 + idx * 3 + laneIdx);
        hGroup.setEnabled(false);
        hazardRocks.push(hGroup);
      }
    } else if (isTunnel) {
      // Túnel natural amplo escavado no arenito mantendo folga larga nas 3 trilhas (-2.2, 0, +2.2)
      const vault = createTunnelVaultSectionMesh(`tunnelVault_${idx}`, this.scene, {
        zCenter: 12.0,
        depth: 18.8,
        halfSpan: 5.85,
        archHeight: 7.15,
        seed: 5 + idx,
      });
      vault.material = this._materials.sandstone;
      vault.parent = root;

      // Maciços laterais largos recuados para fora da pista (x=±7.85 => face interna em ±4.4m, livre das trilhas)
      [4.2, 11.8, 19.6].forEach((mz, mi) => {
        const fy = terrainY(mz, 0);
        [-7.85, 7.85].forEach((mx, mSide) => {
          const cliffMass = createOrganicRockMesh(`tunCliff_${idx}_${mi}_${mSide}`, this.scene, {
            rx: 2.75,
            ry: 4.35 + (mi % 2) * 0.40,
            rz: 3.85,
            seed: idx * 19 + mi * 5 + mSide,
            latSteps: 6,
            lonSteps: 9,
          });
          cliffMass.material = mSide === 0 ? this._materials.sandstone : this._materials.sandstoneDark;
          cliffMass.parent = root;
          cliffMass.position = new Vector3(mx, fy + 1.05, mz);
        });
      });

      // Cornija rochosa espessa e ombreiras altas fechando o portal sem apertar as laterais
      [3.4, 20.6].forEach((pz, pi) => {
        const fy = terrainY(pz, 0);
        const brow = createOrganicRockMesh(`tunBrow_${idx}_${pi}`, this.scene, {
          rx: 7.9,
          ry: 1.45,
          rz: 2.45,
          seed: idx * 23 + pi * 9,
          latSteps: 5,
          lonSteps: 10,
          flattenBottom: false,
        });
        brow.material = this._materials.sandstone;
        brow.parent = root;
        brow.position = new Vector3(0, fy + 7.25, pz);

        [-5.85, 5.85].forEach((hx, hi) => {
          const haunch = createOrganicRockMesh(`tunHaunch_${idx}_${pi}_${hi}`, this.scene, {
            rx: 2.25,
            ry: 1.85,
            rz: 2.15,
            seed: idx * 29 + pi * 7 + hi,
            latSteps: 5,
            lonSteps: 8,
            flattenBottom: false,
          });
          haunch.material = hi === 0 ? this._materials.sandstone : this._materials.sandstoneDark;
          haunch.parent = root;
          haunch.position = new Vector3(hx, fy + 5.85, pz);
        });
      });

      // Vigas rústicas de escora altas dentro da passagem rochosa larga
      [6.8, 17.2].forEach((tz, ti) => {
        const fy = terrainY(tz, 0);
        const crossBeam = MeshBuilder.CreateCylinder(
          `tunWoodCross_${idx}_${ti}`,
          { diameter: 0.24, height: 11.4, tessellation: 7 },
          this.scene
        );
        crossBeam.material = this._materials.wood;
        crossBeam.parent = root;
        crossBeam.rotation.z = Math.PI / 2;
        crossBeam.position = new Vector3(0, fy + 6.10, tz);
      });
    } else if (isNarrow) {
      // Paredões orgânicos estratificados na margem externa sem encostar nas trilhas (-2.2 / +2.2) + poças de lama
      for (let nz = 3.2; nz < 21.2; nz += 3.6) {
        const ny = terrainY(nz, 0);
        [-5.75, 5.75].forEach((nx, nSide) => {
          const gorgeRock = createOrganicRockMesh(`gorgeWall_${idx}_${nz}_${nSide}`, this.scene, {
            rx: 1.15,
            ry: 1.65 + (Math.round(nz) % 2) * 0.35,
            rz: 2.15,
            seed: Math.round(nz * 7 + nSide * 13 + idx),
            latSteps: 5,
            lonSteps: 8,
          });
          gorgeRock.material = nSide === 0 ? this._materials.sandstone : this._materials.sandstoneDark;
          gorgeRock.parent = root;
          gorgeRock.position = new Vector3(nx, ny + 0.85, nz);
        });
      }
      [-2.1, 0.15, 2.05].forEach((mx, mi) => {
        const mz = 7.2 + mi * 4.5;
        const my = terrainY(mz, mx);
        const mudDisc = MeshBuilder.CreateDisc(
          `mudSlick_${idx}_${mi}`,
          { radius: 1.04, tessellation: 16 },
          this.scene
        );
        mudDisc.material = this._materials.mudPatch;
        mudDisc.parent = root;
        mudDisc.rotation.x = Math.PI / 2;
        mudDisc.scaling = new Vector3(1.12, 1.50, 1);
        mudDisc.position = new Vector3(mx, my + 0.025, mz);
      });
    } else if (isLajedo) {
      // Região de lajedos: grandes formações e lajes estratificadas de arenito nos dois lados da pista
      for (let lz = 3.2; lz < 21.6; lz += 3.8) {
        [-7.25, 7.25].forEach((lx, li) => {
          const ly = terrainY(lz, lx);
          const slab = createOrganicRockMesh(`lajedoSlab_${idx}_${lz}_${li}`, this.scene, {
            rx: 1.65 + (li % 2) * 0.45,
            ry: 1.05 + (Math.round(lz) % 3) * 0.35,
            rz: 2.15,
            seed: Math.round(lz * 9 + li * 13 + idx),
            latSteps: 5,
            lonSteps: 8,
          });
          slab.material = li % 2 === 0 ? this._materials.sandstone : this._materials.sandstoneDark;
          slab.parent = root;
          slab.position = new Vector3(lx, ly + 0.42, lz);
        });
      }
      // Monólitos maiores no fundo compondo paisagem pedregosa
      [-10.8, 11.2].forEach((mx, mi) => {
        const monolith = createOrganicRockMesh(`lajedoMono_${idx}_${mi}`, this.scene, {
          rx: 2.4,
          ry: 2.8,
          rz: 2.8,
          seed: idx * 29 + mi * 7,
          latSteps: 5,
          lonSteps: 8,
        });
        monolith.material = this._materials.sandstoneDark;
        monolith.parent = root;
        monolith.position = new Vector3(mx, 0.9, 9.5 + mi * 4.5);
      });
    } else if (isFazenda) {
      // Pequenas propriedades rurais: currais laterais em madeira, fardos e potes de barro rurais
      [-8.4, 8.4].forEach((cx, ci) => {
        const cz = ci === 0 ? 7.6 : 15.6;
        const cy = terrainY(cz, cx);
        for (let pi = 0; pi < 3; pi++) {
          const pz = cz - 2.2 + pi * 2.2;
          const post = MeshBuilder.CreateCylinder(
            `curralPost_${idx}_${ci}_${pi}`,
            { diameterTop: 0.14, diameterBottom: 0.19, height: 1.25, tessellation: 6 },
            this.scene
          );
          post.material = this._materials.wood;
          post.parent = root;
          post.position = new Vector3(cx, cy + 0.54, pz);
        }
        const rail = MeshBuilder.CreateBox(
          `curralRail_${idx}_${ci}`,
          { width: 0.08, height: 0.10, depth: 4.5 },
          this.scene
        );
        rail.material = this._materials.woodPale;
        rail.parent = root;
        rail.position = new Vector3(cx, cy + 0.78, cz);
      });
      const potY = terrainY(9.2, -6.4);
      const jug = MeshBuilder.CreateSphere(`ruralJug_${idx}`, { diameter: 0.72, segments: 6 }, this.scene);
      jug.material = this._materials.clayPot;
      jug.parent = root;
      jug.scaling = new Vector3(1, 1.25, 1);
      jug.position = new Vector3(-6.4, potY + 0.30, 9.2);
    } else if (isMata) {
      // Caatinga fechada: afloramentos discretos e galhos/raízes saindo dos barrancos externos
      for (let mz = 4.2; mz < 20.5; mz += 4.2) {
        [-5.85, 5.85].forEach((mx, mi) => {
          const my = terrainY(mz, mx);
          const rootLog = MeshBuilder.CreateCylinder(
            `mataRoot_${idx}_${mz}_${mi}`,
            { diameterTop: 0.14, diameterBottom: 0.24, height: 1.85, tessellation: 6 },
            this.scene
          );
          rootLog.material = this._materials.wood;
          rootLog.parent = root;
          rootLog.position = new Vector3(mx, my + 0.12, mz);
          rootLog.rotation.z = (mi === 0 ? -1 : 1) * 1.18;
          rootLog.rotation.y = (mi === 0 ? 0.3 : -0.3);
        });
      }
    } else if (archetype === 'sertao_morro' || archetype === 'sertao_desnivel') {
      // Afloramentos rochosos estratificados encaixados nos barrancos externos sem cobrir as cercas
      for (let bz = 3.8; bz < 20.5; bz += 4.6) {
        [-7.15, 7.15].forEach((bx, bi) => {
          const by = terrainY(bz, bx);
          const stone = createOrganicRockMesh(`reliefBoulder_${idx}_${bz}_${bi}`, this.scene, {
            rx: 1.15,
            ry: 0.72 + (bi % 2) * 0.25,
            rz: 1.45,
            seed: Math.round(bz * 5 + bi * 11 + idx),
            latSteps: 5,
            lonSteps: 8,
          });
          stone.material = bi % 2 === 0 ? this._materials.sandstoneDark : this._materials.sandstone;
          stone.parent = root;
          stone.position = new Vector3(bx, by + 0.28, bz);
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
    const height = 5.4 + (index % 3) * 1.45;
    const hill = createStratifiedSerroteMesh(`serrote_${index}`, this.scene, {
      radiusX: 7.4 + (index % 2) * 1.3,
      radiusZ: 11.4 + (index % 3) * 1.5,
      height,
      seed: index * 11 + (x > 0 ? 3 : 7),
    });
    hill.material = index % 2 === 0 ? this._materials.hill : this._materials.hillFar;
    hill.parent = parent;
    hill.position = new Vector3(x, -0.05, z);
    hill.rotation.y = (index * 0.55) % (Math.PI * 2);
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

    const starBase = MeshBuilder.CreateDisc('sertaoStarBase', { radius: 0.18, tessellation: 6 }, this.scene);
    starBase.material = starMat;
    starBase.isPickable = false;
    starBase.doNotSyncBoundingInfo = true;
    starBase.isVisible = false;

    for (let i = 0; i < 60; i++) {
      const star = starBase.createInstance(`sertaoStar_${i}`);
      const sx = ((i * 37) % 96) - 48;
      const sy = 14 + ((i * 23) % 28);
      const sz = 104 + (i % 12);
      star.position.set(sx, sy, sz);
      star.isPickable = false;
      star.doNotSyncBoundingInfo = true;
      star.setEnabled(false);
      this._stars.push({ mesh: star, baseScale: (0.7 + (i % 3) * 0.35) * (0.78 + (i % 4) * 0.33), phase: i * 1.13 });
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

    const dropBase = MeshBuilder.CreateBox('rainDropBase', { width: 0.032, height: 1.15, depth: 0.032 }, this.scene);
    dropBase.material = rainMat;
    dropBase.isPickable = false;
    dropBase.doNotSyncBoundingInfo = true;
    dropBase.isVisible = false;

    for (let i = 0; i < 42; i++) {
      const drop = dropBase.createInstance(`rainDrop_${i}`);
      drop.parent = rainRoot;
      drop.rotation.z = 0.14;
      drop.isPickable = false;
      drop.doNotSyncBoundingInfo = true;
      drop.position.set(((i * 19) % 18) - 9, (i % 10) * 1.1 + 1, ((i * 29) % 36) - 4);
      this._rainDrops.push({ mesh: drop, speedY: 22 + (i % 5) * 3 });
    }
    rainRoot.setEnabled(false);
    this._rainRoot = rainRoot;
  }

  _createAmbientMotes() {
    // 14 partículas instanciadas leves (1 único draw call) flutuando alto nas laterais (brilho solar de dia / vaga-lumes à noite)
    const moteMat = new StandardMaterial('sertaoAmbientMoteMat', this.scene);
    moteMat.emissiveColor = new Color3(1.0, 0.88, 0.56);
    moteMat.diffuseColor = Color3.Black();
    moteMat.specularColor = Color3.Black();
    moteMat.disableLighting = true;
    moteMat.alpha = 0.36;
    this._moteMat = moteMat;

    const base = MeshBuilder.CreateSphere('sertaoMoteBase', { diameter: 0.065, segments: 4 }, this.scene);
    base.material = moteMat;
    base.isPickable = false;
    base.doNotSyncBoundingInfo = true;
    base.isVisible = false;

    for (let i = 0; i < 14; i++) {
      const inst = base.createInstance(`sertaoMote_${i}`);
      inst.isPickable = false;
      inst.doNotSyncBoundingInfo = true;
      const sideX = (i % 2 === 0 ? 1 : -1) * (3.6 + (i % 4) * 1.1);
      const baseY = 1.6 + (i % 5) * 0.45;
      inst.position.set(sideX, baseY, 3 + ((i * 17) % 28));
      this._motes.push({
        mesh: inst,
        phase: i * 0.9,
        baseX: sideX,
        baseY,
      });
    }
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
              if (typeof m.addLODLevel === 'function' && file !== 'env_house.glb' && file !== 'env_juazeiro.glb') {
                m.addLODLevel(84, null);
              }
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
      { file: 'boca_preta.glb', x: 1.08, z: 2.2, rotY: Math.PI / 2 - 0.55, scale: 1.05 },
      { file: 'tatu.glb', x: -1.15, z: 3.4, rotY: Math.PI - 0.45, scale: 0.92 },
      { file: 'bode.glb', x: -1.85, z: 7.2, rotY: -0.65, scale: 1.45 },
      { file: 'vaca.glb', x: 1.95, z: 11.5, rotY: -2.25, scale: 2.15 },
      { file: 'burro.glb', x: -2.05, z: 17.5, rotY: 0.65, scale: 2.05 },
      { file: 'jumento_branco.glb', x: 2.05, z: 23.0, rotY: -2.35, scale: 1.9 },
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
    const slot = this.getSegmentInfoAtWorldZ(0, this._segInfoScratch);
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
      sertao_lajedo: 'Lajedo & Pedras',
      sertao_fazenda_roca: 'Propriedades Rurais',
      sertao_mata_fechada: 'Caatinga Densa',
      sertao_plano_curva: 'Caatinga Aberta',
    };
    return labels[slot.archetype] || 'Sertão Nordestino';
  }

  getCurrentRegionInfo() {
    const slot = this.getSegmentInfoAtWorldZ(0);
    if (!slot || slot.biome === 'classic') {
      return {
        regionId: 'classic',
        regionName: 'Estrada da Vila',
        regionBadge: 'Estrada da Vila',
        sertaoMeters: 0,
        sertaoSpanMeters: SERTAO_TOTAL_TARGET_METERS,
        sertaoProgress: 0,
        difficulty: 0.2,
      };
    }
    return {
      regionId: slot.regionId || SERTAO_REGIONS[0].id,
      regionName: slot.regionName || SERTAO_REGIONS[0].name,
      regionBadge: slot.regionBadge || SERTAO_REGIONS[0].badge,
      sertaoMeters: Number(slot.sertaoMeters) || 0,
      sertaoSpanMeters: SERTAO_TOTAL_TARGET_METERS,
      sertaoProgress: Number(slot.sertaoProgress) || 0,
      difficulty: Number(slot.difficulty) || 0.25,
    };
  }

  getSegmentInfoAtWorldZ(zWorld, out = null) {
    for (let i = 0; i < this._activeSlots.length; i++) {
      const slot = this._activeSlots[i];
      const zLocal = zWorld - slot.z;
      if (zLocal >= -0.05 && zLocal <= this.segmentLength + 0.05) {
        const clampedZ = Math.max(0, Math.min(this.segmentLength, zLocal));
        if (out) {
          out.z = slot.z;
          out.root = slot.root;
          out.biome = slot.biome;
          out.archetype = slot.archetype;
          out.regionId = slot.regionId;
          out.regionName = slot.regionName;
          out.regionBadge = slot.regionBadge;
          out.sertaoMeters = slot.sertaoMeters;
          out.sertaoProgress = slot.sertaoProgress;
          out.difficulty = slot.difficulty;
          out.bridgeMeshes = slot.bridgeMeshes;
          out.hazardRocks = slot.hazardRocks;
          out.bridgeLanes = slot.bridgeLanes;
          out.zLocal = clampedZ;
          return out;
        }
        return {
          ...slot,
          zLocal: clampedZ,
        };
      }
    }
    return null;
  }

  getGroundHeightAt(zWorld, xWorld = 0, out = null) {
    const res = out || {};
    const info = this.getSegmentInfoAtWorldZ(zWorld, this._segInfoScratch);
    if (!info || info.biome === 'classic') {
      res.y = 0;
      res.slope = 0;
      res.bendX = 0;
      res.inTunnel = false;
      res.onBridge = false;
      res.inWaterHazard = false;
      res.inShallowWater = false;
      res.narrowFactor = 0;
      res.muddy = false;
      res.biome = 'classic';
      res.archetype = 'classic';
      return res;
    }
    evaluateSegmentTerrain(
      info.archetype,
      info.zLocal,
      xWorld,
      this.segmentLength,
      info.bridgeLanes,
      undefined,
      res
    );
    res.biome = info.biome;
    res.archetype = info.archetype;
    return res;
  }

  jumpToSertaoRegionMeters(targetMeters = 0) {
    this.biomeDirector.configure({
      mode: this._trackProfile.mode === 'classic_only' ? 'sertao_only' : this._trackProfile.mode,
      startBiome: 'sertao_brabo',
      classicSpanChunks: this._trackProfile.classicSpanChunks,
      sertaoSpanChunks: Math.max(45, this._trackProfile.sertaoSpanChunks || 45),
    });
    const region = this.biomeDirector.jumpToSertaoMeters(targetMeters);
    // Atualiza metadados da região sob o jogador mantendo a malha plana e preenche todos os próximos na nova região
    for (let i = 0; i < this._activeSlots.length; i++) {
      const slot = this._activeSlots[i];
      if (slot.z < 14) {
        slot.regionId = region.id;
        slot.regionName = region.name;
        slot.regionBadge = region.badge;
        slot.sertaoMeters = targetMeters;
        slot.sertaoProgress = Math.min(1, targetMeters / SERTAO_TOTAL_TARGET_METERS);
        slot.difficulty = region.difficulty;
        continue;
      }
      const spec = this.biomeDirector.nextSegmentSpec();
      slot.root.setEnabled(false);
      const zKeep = slot.z;
      const activeUsed = new Set(
        this._activeSlots.filter((_, idx) => idx !== i).map((s) => s.root)
      );
      const exact = this._sertaoPool.find((m) => m.archetype === spec.archetype && !activeUsed.has(m.root));
      const fallback = this._sertaoPool.find((m) => !activeUsed.has(m.root)) || this._sertaoPool[0];
      const mod = exact || fallback;
      mod.root.position.z = zKeep;
      mod.root.setEnabled(true);
      const nextSlot = {
        z: zKeep,
        root: mod.root,
        biome: 'sertao_brabo',
        archetype: mod.archetype,
        regionId: spec.regionId,
        regionName: spec.regionName,
        regionBadge: spec.regionBadge,
        sertaoMeters: spec.sertaoMeters,
        sertaoProgress: spec.sertaoProgress,
        difficulty: spec.difficulty,
        bridgeMeshes: mod.bridgeMeshes,
        hazardRocks: mod.hazardRocks,
        bridgeLanes: [0, 1],
      };
      this._configureSlotBridge(nextSlot);
      this._activeSlots[i] = nextSlot;
    }
    return region;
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

    // Se o arquétipo já está alocado em um slot distante ativo, troca as posições no pool sem duplicar malhas
    const existingIdx = this._activeSlots.findIndex(
      (s, idx) => idx !== targetIdx && s.archetype === archetypeId
    );
    if (existingIdx >= 0) {
      const farSlot = this._activeSlots[existingIdx];
      const zFar = farSlot.z;
      farSlot.z = zKeep;
      farSlot.root.position.z = zKeep;
      oldSlot.z = zFar;
      oldSlot.root.position.z = zFar;
      this._configureSlotBridge(farSlot);
      this._activeSlots[targetIdx] = farSlot;
      this._activeSlots[existingIdx] = oldSlot;
      return true;
    }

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

    // Brilhos solares sutis (dia) / vaga-lumes suaves (noite) nas margens da estrada
    if (this._motes.length > 0 && this._moteMat) {
      const nightMix = Math.max(0, Math.min(1, (this._atmoPhase - 2.3) * 1.4));
      this._moteMat.emissiveColor.set(
        1.0 - nightMix * 0.22,
        0.88 + nightMix * 0.10,
        0.56 - nightMix * 0.12
      );
      this._moteMat.alpha = (this._rainAmount > 0.2 ? 0.12 : 0.34) + nightMix * 0.28;
      for (const m of this._motes) {
        m.phase += deltaTime * (1.2 + nightMix * 0.8);
        m.mesh.position.z -= scrollSpeed * 0.55 * deltaTime;
        m.mesh.position.x = m.baseX + Math.sin(m.phase) * 0.35;
        m.mesh.position.y = m.baseY + Math.cos(m.phase * 1.3) * 0.18;
        if (m.mesh.position.z < -2) {
          m.mesh.position.z = 26 + Math.random() * 10;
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
      // No início imediato na Nova Pista (z = -24..+24m), garante estrada nivelada segura sob e logo à frente do Pedrinho
      if (this._trackProfile.mode === 'sertao_only' && i <= 1) {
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
        regionId: spec.regionId,
        regionName: spec.regionName,
        regionBadge: spec.regionBadge,
        sertaoMeters: spec.sertaoMeters,
        sertaoProgress: spec.sertaoProgress,
        difficulty: spec.difficulty,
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
    if (this._sertaoWaterBump) {
      this._sertaoWaterBump.vOffset = (this._sertaoWaterBump.vOffset + deltaTime * 0.38) % 1;
      this._sertaoWaterBump.uOffset = (this._sertaoWaterBump.uOffset + deltaTime * 0.08) % 1;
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
          regionId: nextSpec.regionId,
          regionName: nextSpec.regionName,
          regionBadge: nextSpec.regionBadge,
          sertaoMeters: nextSpec.sertaoMeters,
          sertaoProgress: nextSpec.sertaoProgress,
          difficulty: nextSpec.difficulty,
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
