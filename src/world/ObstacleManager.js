import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import '@babylonjs/loaders/glTF/2.0/glTFLoader.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.pure.js';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder.pure.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.pure.js';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder.pure.js';
import { CreatePolyhedron } from '@babylonjs/core/Meshes/Builders/polyhedronBuilder.pure.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.pure.js';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.pure.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.pure.js';
import { Vector3, Quaternion, Matrix } from '@babylonjs/core/Maths/math.vector.pure.js';
import { SERTAO_FRUITS, pickRandomSertaoFruit } from './SertaoFruits.js';
import {
  createOrganicRockMesh,
  createDetailedRockTextures,
  createDetailedWoodTextures,
} from './SertaoVisualBuilders.js';

export { SERTAO_FRUITS };

const MeshBuilder = {
  CreateBox,
  CreateCapsule,
  CreateCylinder,
  CreateDisc,
  CreatePolyhedron,
  CreateSphere,
  CreateTorus,
};

const OBS_TYPES = [
  'rock',
  'hole',
  'cactus_low',
  'mandacaru',
  'cow',
  'donkey',
  'goat',
  'porteira',
  'branch',
  'carcara_swoop',
  'jararaca',
  'escorpiao',
  'cascavel',
  'jumento_branco',
  'raiz_retorcida',
  'lama_atolada',
  'passagem_rochosa',
  'rocha_sertao',
  'tronco_caido',
  'erosao_buraco',
  'carroca_velha',
];

const POWERUP_POOL_SPEC = [
  { type: 'shield', copies: 1 },
  { type: 'magnet', copies: 1 },
  { type: 'turbo', copies: 1 },
  { type: 'milk', copies: 1 },
  { type: 'mount', copies: 1 },
  { type: 'cart', copies: 1 },
  { type: 'dende', copies: 1 },
  { type: 'doubleJump', copies: 1 },
  { type: 'dog', copies: 1 },
  { type: 'water', copies: 1 },
  { type: 'acaraje', copies: 2 },
  { type: 'fruit', copies: 2 },
];

const COIN_TIERS = {
  gold: {
    key: 'gold',
    value: 1,
    xp: 2,
    scale: 0.84,
    shape: 'star',
    gemColors: ['#fff67a', '#ffd524', '#d98f08', '#a15b00'],
    spark: [1.0, 0.88, 0.28],
    glow: [0.36, 0.24, 0.03],
  },
  blue: {
    key: 'blue',
    value: 3,
    xp: 4,
    scale: 0.86,
    shape: 'spade',
    gemColors: ['#5ce1ff', '#1685ff', '#0038b8', '#001d75'],
    spark: [0.22, 0.68, 1.0],
    glow: [0.06, 0.22, 0.42],
  },
  green: {
    key: 'green',
    value: 5,
    xp: 6,
    scale: 0.88,
    shape: 'diamond',
    gemColors: ['#7dff7e', '#1ed435', '#099020', '#035714'],
    spark: [0.25, 0.94, 0.40],
    glow: [0.06, 0.34, 0.12],
  },
  purple: {
    key: 'purple',
    value: 8,
    xp: 9,
    scale: 0.90,
    shape: 'club',
    gemColors: ['#f27dff', '#aa2df0', '#6d0fb8', '#3c046e'],
    spark: [0.80, 0.35, 1.0],
    glow: [0.28, 0.08, 0.40],
  },
  red: {
    key: 'red',
    value: 10,
    xp: 12,
    scale: 0.92,
    shape: 'heart',
    gemColors: ['#ff6e6e', '#e81628', '#a60516', '#69000b'],
    spark: [1.0, 0.28, 0.32],
    glow: [0.40, 0.07, 0.10],
  },
};

const GLB_ANIMAL_SPECS = {
  cow: {
    fileName: 'vaca.glb',
    scale: 1.92,
    rotY: -Math.PI / 2,
    walkSpeedBase: 1.55,
    idleAnimSpeed: 0.42,
    baseY: 0,
  },
  donkey: {
    fileName: 'burro.glb',
    scale: 2.15,
    rotY: -Math.PI / 2,
    walkSpeedBase: 2.15,
    idleAnimSpeed: 0.48,
    baseY: 0,
    usePresetAnim: false,
    // O auto-rig do Tripo rotulou a coluna curta do burro como 0_Left_Limb_0/1;
    // dirigimos diretamente os 4 ossos reais das patas + cabeça + cauda mantendo a coluna ereta em Y = 0!
    boneRig: {
      fl: 'bone_23',
      fr: 'bone_26',
      bl: 'tripo::1_Left_Limb_0',
      br: 'tripo::0_Right_Limb_0',
      head: 'tripo::Head_0',
      tail: 'tripo::Tail_0',
    },
  },
  goat: {
    fileName: 'bode.glb',
    scale: 1.45,
    rotY: -Math.PI / 2,
    walkSpeedBase: 2.1,
    idleAnimSpeed: 0.55,
    baseY: 0,
  },
  carcara_swoop: {
    fileName: 'carcara.glb',
    scale: 2.35,
    rotY: -Math.PI / 2,
    rotX: -0.42,
    baseY: 2.36,
    centerVertical: true,
    usePresetAnim: false,
    boneRig: {
      wingLIn: 'bone_5',
      wingLOut: 'bone_7',
      wingRIn: 'bone_15',
      wingROut: 'bone_17',
      tail: 'tripo::0_Left_Limb_1',
    },
  },
  jararaca: {
    fileName: 'jararaca.glb',
    coiledFileName: 'jararaca_enrolada.glb',
    coiledScale: 1.12,
    coiledRotY: -Math.PI / 2,
    scale: 1.65,
    rotY: -Math.PI / 2,
    baseY: 0,
    usePresetAnim: false,
    // Alto contraste verde-oliva/amarelo destacando a jararaca da terra vermelha
    tint: [0.64, 0.98, 0.40],
    emissive: [0.06, 0.14, 0.02],
    boneRig: {
      seg0: 'tripo::Head_0',
      seg1: 'tripo::Tail_0',
      seg2: 'tripo::Tail_1',
      seg3: 'tripo::Tail_2',
      seg4: 'tripo::Tail_3',
      seg5: 'tripo::Tail_4',
      seg6: 'tripo::Tail_5',
      seg7: 'tripo::Tail_6',
    },
  },
  escorpiao: {
    fileName: 'escorpiao.glb',
    scale: 1.55,
    rotY: -Math.PI / 2,
    baseY: 0,
    usePresetAnim: false,
    boneRig: {
      body: 'Body',
      tailBase: 'TailBase',
      tailMid: 'TailMid',
      tailStinger: 'TailStinger',
      clawL: 'ClawL',
      clawR: 'ClawR',
      legsL: 'LegsL',
      legsR: 'LegsR',
    },
  },
  cascavel: {
    fileName: 'cascavel.glb',
    scale: 1.16,
    rotY: -0.58,
    baseY: 0,
    usePresetAnim: false,
    boneRig: {
      head: 'HeadNeck',
      tail: 'TailBase',
      rattle: 'RattleTip',
    },
  },
  jumento_branco: {
    fileName: 'jumento_branco.glb',
    scale: 1.95,
    rotY: -Math.PI / 2,
    baseY: 0,
    usePresetAnim: false,
  },
};

const GLB_STATIC_OBSTACLE_SPECS = {
  rock: { fileName: 'obs_rock.glb', scale: 1.0, baseY: 0 },
  hole: { fileName: 'obs_hole.glb', scale: 1.0, baseY: 0.01 },
  cactus_low: { fileName: 'obs_cactus_low.glb', scale: 1.0, baseY: 0 },
  mandacaru: { fileName: 'obs_mandacaru.glb', scale: 1.0, baseY: 0 },
  porteira: { fileName: 'obs_porteira.glb', scale: 1.0, baseY: 0 },
  branch: { fileName: 'obs_branch.glb', scale: 1.0, baseY: 0 },
};

const GLB_POWERUP_SPECS = {
  shield: { fileName: 'pu_shield.glb', scale: 0.88 },
  magnet: { fileName: 'pu_magnet.glb', scale: 0.88 },
  milk: { fileName: 'pu_milk.glb', scale: 0.90 },
  mount: { fileName: 'pu_mount.glb', scale: 0.90 },
  cart: { fileName: 'carroca_lendaria.glb', scale: 0.38 },
  dende: { fileName: 'pu_dende.glb', scale: 0.92 },
  turbo: { fileName: 'pu_turbo.glb', scale: 0.88 },
  fruit: { fileName: 'pu_fruit.glb', scale: 0.98 },
  doubleJump: { fileName: 'pu_doubleJump.glb', scale: 0.96 },
  dog: { fileName: 'pu_dog.glb', scale: 0.88 },
  acaraje: { fileName: 'pu_acaraje.glb', scale: 0.92 },
  water: { fileName: 'pu_water.glb', scale: 0.96 },
};

/**
 * Gerencia obstáculos típicos do Sertão nordestino, animais articulados com reações de cada espécie,
 * trilhas de moedas douradas, alimentos/power-ups temáticos (leite, montaria, frutas, água, dendê raro)
 * e partículas pooled (faíscas + poeira).
 */
export class ObstacleManager {
  constructor(scene) {
    this.scene = scene;
    this.lanes = [-2.2, 0, 2.2];
    this.obstacles = [];
    this.coins = [];
    this.powerups = [];
    this.coinSparks = [];
    this.dustPuffs = [];

    this._distSinceLastWave = 0;
    this._sertaoRecentQueue = [];
    this._nextWaveGap = 16;
    this._distSincePowerup = 0;
    this._nextPowerupGap = 195;
    this._distSinceFruit = 0;
    this._nextFruitGap = 220;
    this._dendeSpawnedInRun = false;
    this._cartSpawnedInRun = false;
    this._waterSpawnedInRun = false;
    this._allowWaterInRun = Math.random() < 0.58;
    this._lastFruitId = null;
    this._autoRocketTimer = 0;
    this._lastPowerupType = '';
    this._lastWaveSig = '';
    this._sertaoRecentQueue = [];
    this._tutorialIndex = 0;
    this._time = 0;
    this._cascadeSeq = 0;
    this._isPaused = false;
    this._glbContainers = new Map();
    this._tmpBoneQuat = Quaternion.Identity();
    this._sparkCursor = 0;
    this._dustCursor = 0;

    this._materials = this._createMaterials();
    this._createCoinMaterials();
    this._createPools();
    this.animalModelsReady = this._loadGlbAnimalTemplates();
  }

  _refreshMeshBounds(mesh, pad = 0) {
    mesh.computeWorldMatrix(true);
    mesh.refreshBoundingInfo?.(false, true);
    if (pad > 0 && !mesh.isAnInstance) {
      const bi = mesh.getBoundingInfo?.();
      if (bi?.boundingBox && typeof bi.reConstruct === 'function') {
        const { minimum, maximum } = bi.boundingBox;
        bi.reConstruct(
          new Vector3(minimum.x - pad, minimum.y - pad * 0.4, minimum.z - pad),
          new Vector3(maximum.x + pad, maximum.y + pad * 0.4, maximum.z + pad)
        );
      }
    }
  }

  _disposeChildMeshes(node) {
    if (!node) return;
    if (typeof node.getChildMeshes === 'function') {
      for (const m of [...node.getChildMeshes(false)]) {
        m.dispose(false, false);
      }
    } else if (typeof node.dispose === 'function') {
      node.dispose(false, false);
    }
  }

  async _loadGlbAnimalTemplates() {
    const entries = Object.entries(GLB_ANIMAL_SPECS);
    const staticEntries = Object.entries(GLB_STATIC_OBSTACLE_SPECS);
    const powerupEntries = Object.entries(GLB_POWERUP_SPECS);
    await Promise.all([
      ...entries.map(([type, spec]) => this._attachGlbAnimalTemplate(type, spec)),
      ...staticEntries.map(([type, spec]) => this._attachGlbStaticObstacleTemplate(type, spec)),
      ...powerupEntries.map(([type, spec]) => this._attachGlbPowerupTemplate(type, spec)),
      this._attachTatuToHoles(),
      this._attachAsaBrancaToOverheadObstacles(),
    ]);
  }

  async _attachAsaBrancaToOverheadObstacles() {
    try {
      const container = await LoadAssetContainerAsync('./models/asa_branca.glb', this.scene);
      this._glbContainers.set('asa_branca', container);
      const targets = this.obstacles.filter((o) => o.type === 'porteira' || o.type === 'branch');
      const supportsFloatTex = Boolean(this.scene.getEngine()?.getCaps?.().textureFloat);

      targets.forEach((obs, idx) => {
        const inst = container.instantiateModelsToScene(
          (name) => `${name}_asaBranca_${idx}`,
          false
        );
        const root = new TransformNode(`asaBrancaRoot_${idx}`, this.scene);
        root.parent = obs.node;

        const motionPivot = new TransformNode(`asaBrancaMotion_${idx}`, this.scene);
        motionPivot.parent = root;

        const orient = new TransformNode(`asaBrancaOrient_${idx}`, this.scene);
        orient.parent = motionPivot;
        orient.scaling.setAll(0.76);

        const gltfRoot = inst.rootNodes[0];
        gltfRoot.parent = orient;

        obs.node.computeWorldMatrix(true);
        root.computeWorldMatrix(true);
        motionPivot.computeWorldMatrix(true);
        orient.computeWorldMatrix(true);
        const bounds = gltfRoot.getHierarchyBoundingVectors(true);
        if (Number.isFinite(bounds.min.y)) {
          gltfRoot.position.y -= bounds.min.y / 0.76;
        }
        for (const m of gltfRoot.getChildMeshes(false)) {
          m.isPickable = false;
          this._refreshMeshBounds(m, 0.35);
          if (m.material?.getActiveTextures) {
            for (const tex of m.material.getActiveTextures()) {
              if (tex && typeof tex.anisotropicFilteringLevel === 'number') {
                tex.anisotropicFilteringLevel = 8;
              }
            }
          }
        }
        if (supportsFloatTex) {
          for (const skel of inst.skeletons || []) {
            skel.useTextureToStoreBoneMatrices = true;
          }
        }

        let perchAnim = null;
        let flyAnim = null;
        for (const group of inst.animationGroups || []) {
          group.stop();
          const gName = (group.name || '').toLowerCase();
          if (gName.includes('perch')) perchAnim = group;
          else if (gName.includes('fly')) flyAnim = group;
        }

        root.setEnabled(false);
        obs.asaBranca = {
          root,
          motionPivot,
          orient,
          perchAnim,
          flyAnim,
          enabled: false,
          state: 'perched',
          t: 0,
          startX: 0,
          startY: 2.09,
          startRotY: -Math.PI / 2,
          flySide: idx % 2 === 0 ? 1 : -1,
          calledPerched: false,
        };
      });
    } catch (err) {
      console.warn('Falha ao carregar asa_branca.glb nas porteiras/travessas:', err);
    }
  }

  async _attachTatuToHoles() {
    try {
      const container = await LoadAssetContainerAsync('./models/tatu.glb', this.scene);
      this._glbContainers.set('tatu', container);
      const holes = this.obstacles.filter((o) => o.type === 'hole');

      holes.forEach((obs, idx) => {
        const inst = container.instantiateModelsToScene((name) => `${name}_tatu_${idx}`, false);
        const root = new TransformNode(`tatuHoleRoot_${idx}`, this.scene);
        root.parent = obs.node;

        const orient = new TransformNode(`tatuHoleOrient_${idx}`, this.scene);
        orient.parent = root;
        orient.scaling.setAll(0.95);

        const gltfRoot = inst.rootNodes[0];
        gltfRoot.parent = orient;
        obs.node.computeWorldMatrix(true);
        root.computeWorldMatrix(true);
        orient.computeWorldMatrix(true);
        const bounds = gltfRoot.getHierarchyBoundingVectors(true);
        if (Number.isFinite(bounds.min.y)) {
          gltfRoot.position.y -= bounds.min.y / 0.95;
        }
        for (const m of gltfRoot.getChildMeshes(false)) {
          m.isPickable = false;
          this._refreshMeshBounds(m, 0.25);
        }
        root.setEnabled(false);
        obs.tatu = {
          root,
          orient,
          enabled: false,
          state: 'idle',
          t: 0,
          side: idx % 2 === 0 ? -1 : 1,
          startX: (idx % 2 === 0 ? -1 : 1) * 1.15,
          startZ: 0.48,
        };
      });
    } catch (err) {
      console.warn('Falha ao carregar tatu.glb nos buracos:', err);
    }
  }

  async _attachGlbPowerupTemplate(type, spec) {
    try {
      const container = await LoadAssetContainerAsync(`./models/${spec.fileName}`, this.scene);
      this._glbContainers.set(`pu_${type}`, container);
      const targets = this.powerups.filter((p) => p.type === type);

      targets.forEach((pu, copyIdx) => {
        if (!pu.spinRoot) return;
        for (const child of [...pu.spinRoot.getChildren()]) {
          this._disposeChildMeshes(child);
          child.dispose?.(false, false);
        }
        const inst = container.instantiateModelsToScene(
          (name) => `${name}_pu_${type}_${copyIdx}`,
          false
        );
        const piv = new TransformNode(`puGlb_${type}_${copyIdx}`, this.scene);
        piv.parent = pu.spinRoot;
        piv.scaling.setAll(spec.scale || 1);

        const gltfRoot = inst.rootNodes[0];
        gltfRoot.parent = piv;
        for (const mesh of gltfRoot.getChildMeshes(false)) {
          mesh.isPickable = false;
          this._refreshMeshBounds(mesh);
        }

        // Normaliza proporção real dos GLBs de power-ups (evita Acarajé/itens gigantes na pista)
        if (type !== 'cart') {
          if (type === 'fruit') {
            const candidates = [
              ...gltfRoot.getChildTransformNodes(false),
              ...gltfRoot.getChildMeshes(false),
            ];
            let sumMaxDim = 0;
            let countDim = 0;
            for (const fruitDef of SERTAO_FRUITS) {
              const exactSuffix = `${fruitDef.nodeName}_pu_${type}_${copyIdx}`;
              const vNode = candidates.find(
                (n) => n.name === exactSuffix || n.name === fruitDef.nodeName
              );
              if (vNode) {
                vNode.setEnabled(true);
                vNode.computeWorldMatrix(true);
                const vb = vNode.getHierarchyBoundingVectors?.(true);
                if (vb && Number.isFinite(vb.max.x) && Number.isFinite(vb.min.x)) {
                  const vd = Math.max(0.05, vb.max.x - vb.min.x, vb.max.y - vb.min.y, vb.max.z - vb.min.z);
                  sumMaxDim += vd;
                  countDim += 1;
                }
              }
            }
            if (countDim > 0) {
              const avgDim = sumMaxDim / countDim;
              const normScale = (0.88 * (spec.scale || 1)) / avgDim;
              gltfRoot.scaling.scaleInPlace(normScale);
            }
          } else {
            piv.computeWorldMatrix(true);
            const bounds = gltfRoot.getHierarchyBoundingVectors(true);
            if (Number.isFinite(bounds.max.x) && Number.isFinite(bounds.min.x)) {
              const maxDim = Math.max(
                0.05,
                bounds.max.x - bounds.min.x,
                bounds.max.y - bounds.min.y,
                bounds.max.z - bounds.min.z
              );
              const targetSize = 0.88 * (spec.scale || 1);
              const normScale = targetSize / maxDim;
              const cx = (bounds.min.x + bounds.max.x) * 0.5;
              const cy = (bounds.min.y + bounds.max.y) * 0.5;
              const cz = (bounds.min.z + bounds.max.z) * 0.5;
              gltfRoot.scaling.scaleInPlace(normScale);
              gltfRoot.position.x -= cx * normScale;
              gltfRoot.position.y -= cy * normScale;
              gltfRoot.position.z -= cz * normScale;
              piv.scaling.setAll(1);
            }
          }
        }
        pu.glbModel = piv;

        if (type === 'cart') {
          const haloA = MeshBuilder.CreateTorus(`puCartGlbHaloA_${copyIdx}`, { diameter: 1.56, thickness: 0.065, tessellation: 20 }, this.scene);
          haloA.material = this._materials.puDendeFlame;
          haloA.parent = pu.spinRoot;
          haloA.rotation.x = Math.PI / 2;

          const haloB = MeshBuilder.CreateTorus(`puCartGlbHaloB_${copyIdx}`, { diameter: 1.42, thickness: 0.045, tessellation: 18 }, this.scene);
          haloB.material = this._materials.coin;
          haloB.parent = pu.spinRoot;
          haloB.rotation.z = Math.PI / 3.2;
        }

        if (type === 'fruit') {
          const variants = new Map();
          const candidates = [
            ...gltfRoot.getChildTransformNodes(false),
            ...gltfRoot.getChildMeshes(false),
          ];
          for (const fruitDef of SERTAO_FRUITS) {
            const exactSuffix = `${fruitDef.nodeName}_pu_${type}_${copyIdx}`;
            const node = candidates.find(
              (n) => n.name === exactSuffix || n.name === fruitDef.nodeName
            );
            if (node) {
              variants.set(fruitDef.id, node);
            }
          }
          pu.fruitVariantNodes = variants;
          this._setFruitVariant(pu, this._pickNextFruit());
        }
      });
    } catch (err) {
      console.warn(`Falha ao carregar ${spec.fileName} (${type}), mantendo malha procedural:`, err);
    }
  }

  _pickNextFruit() {
    const f = pickRandomSertaoFruit(this._lastFruitId);
    this._lastFruitId = f.id;
    return f;
  }

  _setFruitVariant(pu, fruitDef) {
    if (!pu) return;
    const chosen = fruitDef || this._pickNextFruit();
    pu.fruitInfo = chosen;
    if (pu.fruitVariantNodes && pu.fruitVariantNodes.size > 0) {
      for (const [id, vNode] of pu.fruitVariantNodes.entries()) {
        const enabled = id === chosen.id;
        vNode.setEnabled(enabled);
        if (typeof vNode.getChildMeshes === 'function') {
          for (const childMesh of vNode.getChildMeshes(false)) {
            childMesh.setEnabled(enabled);
          }
        }
      }
    }
  }

  async _attachGlbStaticObstacleTemplate(type, spec) {
    try {
      const container = await LoadAssetContainerAsync(`./models/${spec.fileName}`, this.scene);
      this._glbContainers.set(type, container);
      const targets = this.obstacles.filter((o) => o.type === type);

      targets.forEach((obs, copyIdx) => {
        for (const child of [...obs.node.getChildren()]) {
          if (/Sh_/i.test(child.name || '')) continue;
          this._disposeChildMeshes(child);
          if (child === obs.foliagePivot) obs.foliagePivot = null;
          child.dispose?.(false, false);
        }

        const inst = container.instantiateModelsToScene(
          (name) => `${name}_${type}_${copyIdx}`,
          false
        );
        const piv = new TransformNode(`${type}GlbStatic_${copyIdx}`, this.scene);
        piv.parent = obs.node;
        piv.position.set(0, spec.baseY || 0, 0);
        piv.scaling.setAll(spec.scale || 1);

        const gltfRoot = inst.rootNodes[0];
        gltfRoot.parent = piv;

        obs.node.computeWorldMatrix(true);
        piv.computeWorldMatrix(true);
        const bounds = gltfRoot.getHierarchyBoundingVectors(true);
        if (Number.isFinite(bounds.min.y)) {
          gltfRoot.position.y -= (bounds.min.y - (spec.baseY || 0)) / (spec.scale || 1);
        }

        for (const mesh of gltfRoot.getChildMeshes(false)) {
          mesh.isPickable = false;
          this._refreshMeshBounds(mesh);
        }
        obs.glbStatic = piv;
      });
    } catch (err) {
      console.warn(`Falha ao carregar ${spec.fileName} (${type}), mantendo malha procedural:`, err);
    }
  }

  async _attachGlbAnimalTemplate(type, spec) {
    try {
      const container = await LoadAssetContainerAsync(`./models/${spec.fileName}`, this.scene);
      this._glbContainers.set(type, container);
      const targets = this.obstacles.filter((o) => o.type === type);
      const supportsFloatTex = Boolean(this.scene.getEngine()?.getCaps?.().textureFloat);

      targets.forEach((obs, copyIdx) => {
        const inst = container.instantiateModelsToScene(
          (name) => `${name}_${type}_${copyIdx}`,
          false
        );
        const motionPivot = new TransformNode(`${type}GlbMotion_${copyIdx}`, this.scene);
        motionPivot.parent = obs.node;
        motionPivot.position.set(0, spec.baseY || 0, 0);

        const tiltPivot = new TransformNode(`${type}GlbTilt_${copyIdx}`, this.scene);
        tiltPivot.parent = motionPivot;
        tiltPivot.rotation.x = spec.rotX || 0;

        const orientPivot = new TransformNode(`${type}GlbOrient_${copyIdx}`, this.scene);
        orientPivot.parent = tiltPivot;
        orientPivot.rotation.y = spec.rotY || 0;
        orientPivot.scaling.setAll(spec.scale || 1);

        const gltfRoot = inst.rootNodes[0];
        gltfRoot.parent = orientPivot;

        // Alinha patas em Y = 0 (quadrúpedes) ou centraliza o tronco no pivô de voo (aves)
        obs.node.computeWorldMatrix(true);
        motionPivot.computeWorldMatrix(true);
        tiltPivot.computeWorldMatrix(true);
        orientPivot.computeWorldMatrix(true);
        const bounds = gltfRoot.getHierarchyBoundingVectors(true);
        if (spec.centerVertical && Number.isFinite(bounds.min.y) && Number.isFinite(bounds.max.y)) {
          const midY = (bounds.min.y + bounds.max.y) * 0.5;
          gltfRoot.position.y -= (midY - (spec.baseY || 0)) / (spec.scale || 1);
        } else if (Number.isFinite(bounds.min.y)) {
          gltfRoot.position.y -= (bounds.min.y - (spec.baseY || 0)) / (spec.scale || 1);
        }

        const meshes = gltfRoot.getChildMeshes(false);
        const boundPad = spec.centerVertical ? 0.48 : 0.28;
        for (const mesh of meshes) {
          mesh.isPickable = false;
          this._refreshMeshBounds(mesh, boundPad);
          if (mesh.material?.getActiveTextures) {
            for (const tex of mesh.material.getActiveTextures()) {
              if (tex && typeof tex.anisotropicFilteringLevel === 'number') {
                tex.anisotropicFilteringLevel = 8;
              }
            }
          }
          if (spec.tint && mesh.material) {
            const mat = mesh.material;
            if (mat.albedoColor) mat.albedoColor = new Color3(spec.tint[0], spec.tint[1], spec.tint[2]);
            if (mat.emissiveColor && spec.emissive) {
              mat.emissiveColor = new Color3(spec.emissive[0], spec.emissive[1], spec.emissive[2]);
            }
          }
        }

        if (supportsFloatTex) {
          for (const skel of inst.skeletons || []) {
            skel.useTextureToStoreBoneMatrices = true;
          }
        }

        let walkAnim = null;
        const anims = {};
        for (const group of inst.animationGroups || []) {
          group.stop();
          const gKey = (group.name || '').trim().toLowerCase();
          if (gKey) {
            anims[gKey] = group;
          }
          if (spec.usePresetAnim !== false && (!walkAnim || /walk|run|fly|flap/i.test(group.name || ''))) {
            walkAnim = group;
          }
        }

        let bones = null;
        if (spec.boneRig) {
          const allTNs = gltfRoot.getChildTransformNodes(false);
          const suffix = `_${type}_${copyIdx}`;
          bones = {};
          for (const [slot, targetName] of Object.entries(spec.boneRig)) {
            const node = allTNs.find((t) => t.name === `${targetName}${suffix}` || t.name === targetName);
            if (node && node.rotationQuaternion) {
              bones[slot] = { node, restQuat: node.rotationQuaternion.clone() };
            }
          }
        }

        // Libera as malhas procedurais antigas mantendo pivôs de cinemática e sombra de contato no chão
        if (obs.bodyPivot) {
          this._disposeChildMeshes(obs.bodyPivot);
          obs.bodyPivot.setEnabled(false);
        }
        if (obs.birdPivot) {
          this._disposeChildMeshes(obs.birdPivot);
          obs.birdPivot.setEnabled(false);
        }

        obs.glb = {
          root: motionPivot,
          motionPivot,
          orientPivot,
          gltfRoot,
          walkAnim,
          anims,
          bones,
          spec,
        };
      });

      if (spec.coiledFileName) {
        try {
          const coiledContainer = await LoadAssetContainerAsync(`./models/${spec.coiledFileName}`, this.scene);
          this._glbContainers.set(`${type}_coiled`, coiledContainer);
          targets.forEach((obs, copyIdx) => {
            const cInst = coiledContainer.instantiateModelsToScene(
              (name) => `${name}_${type}_coiled_${copyIdx}`,
              false
            );
            const coiledPivot = new TransformNode(`${type}CoiledMotion_${copyIdx}`, this.scene);
            coiledPivot.parent = obs.node;

            const coiledOrient = new TransformNode(`${type}CoiledOrient_${copyIdx}`, this.scene);
            coiledOrient.parent = coiledPivot;
            coiledOrient.rotation.y = spec.coiledRotY ?? -Math.PI / 2;
            coiledOrient.scaling.setAll(spec.coiledScale ?? 1.15);

            const coiledRoot = cInst.rootNodes[0];
            coiledRoot.parent = coiledOrient;

            obs.node.computeWorldMatrix(true);
            coiledPivot.computeWorldMatrix(true);
            coiledOrient.computeWorldMatrix(true);
            const cb = coiledRoot.getHierarchyBoundingVectors(true);
            if (Number.isFinite(cb.min.y)) {
              coiledRoot.position.y -= cb.min.y / (spec.coiledScale ?? 1.15);
            }

            for (const m of coiledRoot.getChildMeshes(false)) {
              m.isPickable = false;
              this._refreshMeshBounds(m, 0.15);
              if (m.material?.emissiveColor) {
                m.material.emissiveColor = new Color3(0.06, 0.11, 0.02);
              }
              if (m.material?.getActiveTextures) {
                for (const tex of m.material.getActiveTextures()) {
                  if (tex && typeof tex.anisotropicFilteringLevel === 'number') {
                    tex.anisotropicFilteringLevel = 8;
                  }
                }
              }
            }

            obs.coiledGlb = { root: coiledPivot, motionPivot: coiledPivot, orientPivot: coiledOrient, gltfRoot: coiledRoot };
            // Por padrão a jararaca começa parada e enrolada (esconde a versão esticada até entrar em perseguição)
            obs.glb?.root?.setEnabled(false);
          });
        } catch (coiledErr) {
          console.warn(`Falha ao carregar ${spec.coiledFileName}, usando versão alongada:`, coiledErr);
        }
      }
    } catch (err) {
      console.warn(`Falha ao carregar ${spec.fileName} (${type}), mantendo animal procedural:`, err);
    }
  }

  setPaused(paused) {
    const nextPaused = Boolean(paused);
    if (this._isPaused === nextPaused) return;
    this._isPaused = nextPaused;
    for (const obs of this.obstacles) {
      const anim = obs.glb?.walkAnim;
      if (nextPaused) {
        if (anim?.isPlaying) anim.pause();
        if (obs.asaBranca?.perchAnim?.isPlaying) obs.asaBranca.perchAnim.pause();
        if (obs.asaBranca?.flyAnim?.isPlaying) obs.asaBranca.flyAnim.pause();
      } else if (obs.active && !obs.smashed) {
        if (anim?.isPaused) anim.restart();
        if (obs.asaBranca?.perchAnim?.isPaused) obs.asaBranca.perchAnim.restart();
        if (obs.asaBranca?.flyAnim?.isPaused) obs.asaBranca.flyAnim.restart();
      }
    }
  }

  _stopGlbAnim(obs) {
    const anim = obs?.glb?.walkAnim;
    if (anim && anim.isPlaying) {
      anim.stop();
    }
    if (obs?.glb?.anims) {
      for (const g of Object.values(obs.glb.anims)) {
        if (g?.isPlaying) g.stop();
      }
      obs.activeAnimKey = null;
    }
    if (obs?.asaBranca) {
      const ab = obs.asaBranca;
      if (ab.perchAnim?.isPlaying) ab.perchAnim.stop();
      if (ab.flyAnim?.isPlaying) ab.flyAnim.stop();
      ab.root.setEnabled(false);
    }
  }

  _playGlbAnimClip(obs, key, loop = true, speedRatio = 1.0) {
    const anims = obs?.glb?.anims;
    if (!anims) return false;
    const target = anims[key];
    if (!target) return false;
    if (obs.activeAnimKey === key && target.isPlaying) {
      target.speedRatio = speedRatio;
      return true;
    }
    for (const [k, g] of Object.entries(anims)) {
      if (k !== key && g?.isPlaying) g.stop();
    }
    obs.activeAnimKey = key;
    if (!this._isPaused) {
      target.start(loop, speedRatio);
    }
    return true;
  }

  _syncGlbAnimalMotion(obs, { yaw = 0, pitch = 0, roll = 0, bobY = 0, animSpeed = 1.2, playAnim = true }) {
    if (!obs.glb) return;
    const { motionPivot, walkAnim, spec } = obs.glb;
    motionPivot.rotation.set(pitch, yaw, roll);
    motionPivot.position.y = (spec.baseY || 0) + bobY;

    if (!walkAnim) return;
    if (this._isPaused || !playAnim || obs.smashed) {
      if (walkAnim.isPlaying) walkAnim.stop();
      return;
    }
    if (!walkAnim.isPlaying) {
      walkAnim.start(true, animSpeed, walkAnim.from, walkAnim.to, false);
    } else {
      walkAnim.speedRatio = animSpeed;
    }
  }

  _applyGlbBoneOffset(entry, rx, ry, rz) {
    if (!entry) return;
    Quaternion.FromEulerAnglesToRef(rx, ry, rz, this._tmpBoneQuat);
    entry.restQuat.multiplyToRef(this._tmpBoneQuat, entry.node.rotationQuaternion);
  }

  _resetGlbBones(obs) {
    const bones = obs?.glb?.bones;
    if (!bones) return;
    for (const entry of Object.values(bones)) {
      entry.node.rotationQuaternion.copyFrom(entry.restQuat);
    }
  }

  _animateGlbQuadrupedBones(obs, { walkPhase = 0, walkAmp = 0.42, kick = 0, headPitch = 0, headYaw = 0, tailWag = 0 }) {
    const bones = obs?.glb?.bones;
    if (!bones) return;
    const sA = Math.sin(walkPhase) * walkAmp;
    const sB = Math.sin(walkPhase + Math.PI) * walkAmp;
    // Em burro.glb: +Z gira patas dianteiras p/ trás e traseiras p/ frente
    this._applyGlbBoneOffset(bones.fl, 0, 0, sA);
    this._applyGlbBoneOffset(bones.fr, 0, 0, sB);
    this._applyGlbBoneOffset(bones.bl, 0, 0, kick > 0.05 ? -kick * 0.72 : -sB);
    this._applyGlbBoneOffset(bones.br, 0, 0, kick > 0.05 ? -kick * 0.64 : -sA);
    this._applyGlbBoneOffset(bones.head, headYaw, 0, headPitch);
    this._applyGlbBoneOffset(bones.tail, tailWag, 0, Math.abs(tailWag) * 0.35);
  }

  _buildAnimalShadowMat() {
    const tex = new DynamicTexture('obsShadowTex', { width: 64, height: 64 }, this.scene, true);
    const ctx = tex.getContext();
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(32, 16, 6, 0.50)');
    grad.addColorStop(0.65, 'rgba(32, 16, 6, 0.18)');
    grad.addColorStop(1, 'rgba(32, 16, 6, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    tex.hasAlpha = true;
    tex.update();

    const mat = new StandardMaterial('obsShadowMat', this.scene);
    mat.diffuseTexture = tex;
    mat.opacityTexture = tex;
    mat.specularColor = Color3.Black();
    mat.emissiveColor = Color3.Black();
    mat.disableLighting = true;
    mat.useAlphaFromDiffuseTexture = true;
    return mat;
  }

  _addFurStrokes(ctx, size, seedInit, count, lightRgba, darkRgba) {
    let seed = seedInit;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const len = 4 + rand() * 10;
      ctx.fillStyle = rand() > 0.48 ? lightRgba : darkRgba;
      ctx.fillRect(x, y, len, 1.3);
    }
  }

  _buildCowHideTexture() {
    const tex = new DynamicTexture('cowHideTex', { width: 512, height: 512 }, this.scene, true);
    const ctx = tex.getContext();
    ctx.scale(2, 2);
    ctx.fillStyle = '#efe5d2';
    ctx.fillRect(0, 0, 256, 256);

    // Manchas bovinas orgânicas (múltiplos lóbulos sobrepostos em vez de elipses geométricas)
    ctx.fillStyle = '#6c3419';
    const blobs = [
      [42, 65, 42, 30, 0.3], [68, 78, 28, 22, -0.2], [28, 86, 24, 18, 0.5],
      [155, 48, 46, 28, -0.4], [182, 64, 30, 22, 0.25], [134, 62, 22, 18, -0.1],
      [212, 155, 40, 34, 0.2], [192, 174, 28, 22, -0.35],
      [96, 178, 48, 32, -0.25], [124, 192, 32, 22, 0.3], [74, 194, 24, 18, -0.4],
      [20, 208, 32, 24, 0.45], [164, 118, 22, 18, 0.15],
    ];
    for (const [x, y, rx, ry, rot] of blobs) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    this._addFurStrokes(ctx, 256, 2113, 3600, 'rgba(255, 248, 232, 0.13)', 'rgba(52, 24, 10, 0.14)');

    // Sombra suave ventral e brilho dorsal
    const vGrad = ctx.createLinearGradient(0, 0, 0, 256);
    vGrad.addColorStop(0, 'rgba(255, 250, 240, 0.14)');
    vGrad.addColorStop(0.68, 'rgba(0, 0, 0, 0)');
    vGrad.addColorStop(1, 'rgba(65, 38, 18, 0.28)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 256, 256);
    tex.anisotropicFilteringLevel = 4;
    tex.update();
    return tex;
  }

  _buildDonkeyHideTexture() {
    const tex = new DynamicTexture('donkeyHideTex', { width: 512, height: 512 }, this.scene, true);
    const ctx = tex.getContext();
    ctx.scale(2, 2);
    const baseGrad = ctx.createLinearGradient(0, 0, 0, 256);
    baseGrad.addColorStop(0, '#726960');
    baseGrad.addColorStop(0.55, '#8c8278');
    baseGrad.addColorStop(1, '#cfc5b4');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, 256, 256);

    // Faixa dorsal e cruzeta nos ombros típica do burro nordestino
    ctx.fillStyle = 'rgba(38, 32, 28, 0.78)';
    ctx.fillRect(0, 14, 256, 15);
    ctx.fillRect(108, 0, 16, 138);

    this._addFurStrokes(ctx, 256, 4871, 3800, 'rgba(232, 224, 212, 0.14)', 'rgba(38, 32, 28, 0.15)');

    tex.anisotropicFilteringLevel = 4;
    tex.update();
    return tex;
  }

  _buildGoatHideTexture() {
    const tex = new DynamicTexture('goatHideTex', { width: 512, height: 512 }, this.scene, true);
    const ctx = tex.getContext();
    ctx.scale(2, 2);
    // Base creme clara da cabra nordestina
    ctx.fillStyle = '#f2eadc';
    ctx.fillRect(0, 0, 256, 256);

    // Manchas caramelo orgânicas compostas
    ctx.fillStyle = '#8f4d24';
    const patches = [
      [58, 72, 62, 46, -0.25], [86, 84, 34, 26, 0.2],
      [44, 184, 56, 42, 0.35], [70, 198, 28, 22, -0.2],
      [112, 134, 40, 30, 0.15], [182, 108, 44, 32, 0.32], [206, 124, 26, 20, -0.25],
      [212, 206, 34, 24, -0.4],
    ];
    for (const [x, y, rx, ry, rot] of patches) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    this._addFurStrokes(ctx, 256, 6199, 3400, 'rgba(255, 250, 240, 0.15)', 'rgba(72, 36, 14, 0.14)');

    const vGrad = ctx.createLinearGradient(0, 0, 0, 256);
    vGrad.addColorStop(0, 'rgba(255, 250, 240, 0.12)');
    vGrad.addColorStop(0.72, 'rgba(0, 0, 0, 0)');
    vGrad.addColorStop(1, 'rgba(72, 40, 18, 0.26)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 256, 256);
    tex.anisotropicFilteringLevel = 4;
    tex.update();
    return tex;
  }

  _buildCarcaraChestTexture() {
    // Peito creme com finas barras horizontais marrons (plumagem autêntica do Carcará real!)
    const tex = new DynamicTexture('carcaraChestTex', { width: 256, height: 256 }, this.scene, true);
    const ctx = tex.getContext();
    ctx.fillStyle = '#f2ead8';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(54, 36, 24, 0.62)';
    for (let y = 14; y < 256; y += 16) {
      ctx.fillRect(0, y, 256, 4.5);
    }
    this._addFurStrokes(ctx, 256, 9011, 1400, 'rgba(255, 252, 244, 0.18)', 'rgba(42, 28, 18, 0.16)');
    tex.update();
    return tex;
  }

  _buildCarcaraWingTexture() {
    // Textura de penas sobrepostas marrom-chocolate com bordas sutis mais claras
    const tex = new DynamicTexture('carcaraWingTex', { width: 256, height: 256 }, this.scene, true);
    const ctx = tex.getContext();
    ctx.fillStyle = '#3c2a20';
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 10; row++) {
      const y = row * 26;
      ctx.fillStyle = row % 2 === 0 ? '#2f2018' : '#4a3426';
      for (let col = 0; col < 8; col++) {
        const x = col * 34 + (row % 2) * 16;
        ctx.beginPath();
        ctx.ellipse(x, y + 12, 18, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(210, 186, 152, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    tex.update();
    return tex;
  }

  _createMaterials() {
    const makeMat = (name, r, g, b, emissive = 0, spec = 0) => {
      const mat = new StandardMaterial(name, this.scene);
      mat.diffuseColor = new Color3(r, g, b);
      mat.specularColor = spec > 0 ? new Color3(spec, spec, spec) : Color3.Black();
      if (emissive > 0) {
        mat.emissiveColor = new Color3(r * emissive, g * emissive, b * emissive);
      }
      return mat;
    };

    const cowMat = new StandardMaterial('obsCowHideMat', this.scene);
    cowMat.diffuseTexture = this._buildCowHideTexture();
    cowMat.specularColor = new Color3(0.10, 0.08, 0.06);
    cowMat.specularPower = 24;

    const donkeyMat = new StandardMaterial('obsDonkeyHideMat', this.scene);
    donkeyMat.diffuseTexture = this._buildDonkeyHideTexture();
    donkeyMat.specularColor = new Color3(0.07, 0.07, 0.06);
    donkeyMat.specularPower = 18;

    const goatMat = new StandardMaterial('obsGoatHideMat', this.scene);
    goatMat.diffuseTexture = this._buildGoatHideTexture();
    goatMat.specularColor = new Color3(0.08, 0.07, 0.06);
    goatMat.specularPower = 20;

    const carcaraChestMat = new StandardMaterial('obsCarcaraChestMat', this.scene);
    carcaraChestMat.diffuseTexture = this._buildCarcaraChestTexture();
    carcaraChestMat.specularColor = new Color3(0.06, 0.06, 0.05);

    const carcaraWingMat = new StandardMaterial('obsCarcaraWingMat', this.scene);
    carcaraWingMat.diffuseTexture = this._buildCarcaraWingTexture();
    carcaraWingMat.specularColor = new Color3(0.10, 0.08, 0.06);
    carcaraWingMat.specularPower = 22;

    const coinMat = new StandardMaterial('collectCoinMat', this.scene);
    coinMat.diffuseColor = new Color3(1.0, 0.82, 0.14);
    coinMat.specularColor = new Color3(1.0, 0.96, 0.65);
    coinMat.emissiveColor = new Color3(0.32, 0.22, 0.02);

    const sparkMat = new StandardMaterial('coinSparkMat', this.scene);
    sparkMat.diffuseColor = new Color3(1.0, 0.92, 0.35);
    sparkMat.emissiveColor = new Color3(0.95, 0.72, 0.12);
    sparkMat.specularColor = Color3.Black();

    const dustMat = new StandardMaterial('dirtDustMat', this.scene);
    dustMat.diffuseColor = new Color3(0.86, 0.70, 0.50);
    dustMat.specularColor = Color3.Black();

    return {
      shadow: this._buildAnimalShadowMat(),
      rockA: makeMat('obsRockA', 0.50, 0.43, 0.36),
      rockB: makeMat('obsRockB', 0.62, 0.50, 0.38),
      holeDark: (() => {
        const tex = new DynamicTexture('obsHoleDarkTex', { width: 128, height: 128 }, this.scene, true);
        const ctx = tex.getContext();
        const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
        grad.addColorStop(0.0, 'rgba(45, 22, 11, 0.96)');
        grad.addColorStop(0.58, 'rgba(89, 45, 23, 0.84)');
        grad.addColorStop(1.0, 'rgba(110, 56, 28, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 128);
        tex.hasAlpha = true;
        tex.update();
        const m = new StandardMaterial('obsHoleDark', this.scene);
        m.diffuseTexture = tex;
        m.opacityTexture = tex;
        m.useAlphaFromDiffuseTexture = true;
        m.emissiveColor = new Color3(0.04, 0.02, 0.01);
        m.specularColor = Color3.Black();
        return m;
      })(),
      holeRim: makeMat('obsHoleRim', 0.58, 0.36, 0.20),
      cactus: makeMat('obsCactusGreen', 0.23, 0.52, 0.21),
      flower: makeMat('obsCactusFlower', 0.98, 0.85, 0.75, 0.1),
      wood: makeMat('obsWood', 0.44, 0.28, 0.15),
      woodDark: makeMat('obsWoodDark', 0.30, 0.18, 0.10),
      leaf: makeMat('obsLeaf', 0.29, 0.50, 0.18),
      leafLight: makeMat('obsLeafLight', 0.38, 0.58, 0.22),
      dirtBase: makeMat('obsDirtBase', 0.60, 0.37, 0.20),
      cowHide: cowMat,
      cowPatch: makeMat('obsCowPatch', 0.44, 0.21, 0.10, 0, 0.08),
      cowCream: makeMat('obsCowCream', 0.92, 0.86, 0.76, 0, 0.06),
      cowMuzzle: makeMat('obsCowMuzzle', 0.80, 0.54, 0.48, 0, 0.28),
      earInner: makeMat('obsEarInner', 0.78, 0.54, 0.48, 0, 0.04),
      horn: makeMat('obsHorn', 0.84, 0.76, 0.60, 0, 0.22),
      hoofDark: makeMat('obsHoofDark', 0.14, 0.12, 0.10, 0, 0.24),
      eyeDark: makeMat('obsEyeDark', 0.06, 0.05, 0.04, 0, 0.65),
      eyeWhite: makeMat('obsEyeWhite', 0.98, 0.98, 0.97, 0.04, 0.18),
      bellGold: makeMat('obsBellGold', 0.92, 0.74, 0.16, 0.12, 0.35),
      strapRed: makeMat('obsStrapRed', 0.78, 0.16, 0.12, 0, 0.10),
      donkeyHide: donkeyMat,
      donkeyPale: makeMat('obsDonkeyPale', 0.86, 0.81, 0.74, 0, 0.06),
      donkeyDark: makeMat('obsDonkeyDark', 0.22, 0.18, 0.16, 0, 0.08),
      donkeyBlanket: makeMat('obsDonkeyBlanket', 0.72, 0.22, 0.16, 0, 0.05),
      donkeySaddle: makeMat('obsDonkeySaddle', 0.56, 0.36, 0.17, 0, 0.14),
      goatHide: goatMat,
      goatCaramel: makeMat('obsGoatCaramel', 0.56, 0.30, 0.14, 0, 0.08),
      goatMuzzle: makeMat('obsGoatMuzzle', 0.88, 0.80, 0.70, 0, 0.12),
      carcaraBrown: carcaraWingMat,
      carcaraCap: makeMat('obsCarcaraCap', 0.11, 0.09, 0.08, 0, 0.14),
      carcaraFace: makeMat('obsCarcaraFace', 0.92, 0.30, 0.12, 0.08, 0.18),
      carcaraWhite: carcaraChestMat,
      carcaraBeak: makeMat('obsCarcaraBeak', 0.84, 0.82, 0.68, 0, 0.28),
      coin: coinMat,
      coinRim: makeMat('collectCoinRim', 0.82, 0.56, 0.06, 0.15),
      puHatStraw: makeMat('puHatStraw', 0.96, 0.89, 0.68, 0.22),
      puHatBand: makeMat('puHatBand', 0.90, 0.12, 0.16, 0.35),
      puMagnetRed: makeMat('puMagnetRed', 0.92, 0.14, 0.18, 0.30, 0.25),
      puMagnetMetal: makeMat('puMagnetMetal', 0.86, 0.92, 0.98, 0.28, 0.4),
      puMagnetHalo: makeMat('puMagnetHalo', 0.22, 0.72, 1.0, 0.45),
      puCajuFruit: makeMat('puCajuFruit', 1.0, 0.56, 0.12, 0.35, 0.2),
      puCajuNut: makeMat('puCajuNut', 0.46, 0.34, 0.22, 0.12),
      puMilkWhite: makeMat('puMilkWhite', 0.98, 0.98, 0.95, 0.35, 0.25),
      puMilkLabel: makeMat('puMilkLabel', 0.22, 0.62, 0.95, 0.25),
      puMountGreen: makeMat('puMountGreen', 0.20, 0.84, 0.42, 0.40),
      puFruitUmbu: makeMat('puFruitUmbu', 0.62, 0.86, 0.18, 0.28, 0.25),
      puDendeBottle: makeMat('puDendeBottle', 0.96, 0.32, 0.04, 0.52, 0.45),
      puDendeFlame: makeMat('puDendeFlame', 1.0, 0.72, 0.08, 0.65),
      puDendeCork: makeMat('puDendeCork', 0.62, 0.42, 0.22, 0.12),
      puDoubleJumpCore: makeMat('puDoubleJumpCore', 0.13, 0.83, 0.93, 0.45, 0.3),
      puDoubleJumpWing: makeMat('puDoubleJumpWing', 0.96, 0.98, 1.0, 0.35),
      puAcarajeCrust: makeMat('puAcarajeCrust', 0.78, 0.42, 0.10, 0.18, 0.15),
      puAcarajeVatapa: makeMat('puAcarajeVatapa', 0.96, 0.66, 0.12, 0.28),
      puAcarajeCaruru: makeMat('puAcarajeCaruru', 0.28, 0.52, 0.12, 0.15),
      puAcarajePepper: makeMat('puAcarajePepper', 0.92, 0.18, 0.10, 0.35),
      sertaoMud: (() => {
        const tex = new DynamicTexture('obsSertaoMudTex', { width: 128, height: 128 }, this.scene, true);
        const ctx = tex.getContext();
        const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 62);
        grad.addColorStop(0.0, 'rgba(56, 26, 13, 0.95)');
        grad.addColorStop(0.68, 'rgba(82, 40, 20, 0.78)');
        grad.addColorStop(1.0, 'rgba(110, 56, 28, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 128);
        tex.hasAlpha = true;
        tex.update();
        const m = new StandardMaterial('obsSertaoMudStd', this.scene);
        m.diffuseTexture = tex;
        m.opacityTexture = tex;
        m.useAlphaFromDiffuseTexture = true;
        m.emissiveColor = new Color3(0.04, 0.02, 0.01);
        m.specularColor = new Color3(0.32, 0.22, 0.14);
        m.specularPower = 54;
        return m;
      })(),
      sertaoRoot: makeMat('obsSertaoRoot', 0.38, 0.22, 0.11, 0, 0.14),
      sertaoWood: (() => {
        const texPair = createDetailedWoodTextures(this.scene);
        const m = new StandardMaterial('obsSertaoWoodMat', this.scene);
        m.diffuseColor = new Color3(0.86, 0.76, 0.62);
        m.diffuseTexture = texPair.diffuseTex;
        m.bumpTexture = texPair.bumpTex;
        m.bumpTexture.level = 0.62;
        m.specularColor = new Color3(0.06, 0.04, 0.02);
        return m;
      })(),
      sertaoWoodPale: makeMat('obsSertaoWoodPale', 0.78, 0.64, 0.44, 0, 0.06),
      sertaoErosionPit: (() => {
        const tex = new DynamicTexture('obsSertaoErosionTex', { width: 128, height: 128 }, this.scene, true);
        const ctx = tex.getContext();
        const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
        grad.addColorStop(0.0, 'rgba(45, 22, 11, 0.96)');
        grad.addColorStop(0.55, 'rgba(89, 45, 23, 0.85)');
        grad.addColorStop(1.0, 'rgba(110, 56, 28, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 128);
        tex.hasAlpha = true;
        tex.update();
        const m = new StandardMaterial('obsSertaoErosionPit', this.scene);
        m.diffuseTexture = tex;
        m.opacityTexture = tex;
        m.useAlphaFromDiffuseTexture = true;
        m.emissiveColor = new Color3(0.04, 0.02, 0.01);
        m.specularColor = Color3.Black();
        return m;
      })(),
      sertaoStraw: makeMat('obsSertaoStraw', 0.84, 0.68, 0.26, 0, 0.05),
      sertaoSandstone: (() => {
        const texPair = createDetailedRockTextures(this.scene);
        const m = new StandardMaterial('obsSertaoSandstoneMat', this.scene);
        m.diffuseTexture = texPair.diffuseTex;
        m.bumpTexture = texPair.bumpTex;
        m.bumpTexture.level = 0.75;
        m.specularColor = new Color3(0.08, 0.06, 0.04);
        m.specularPower = 28;
        return m;
      })(),
      spark: sparkMat,
      dust: dustMat,
    };
  }

  _addShadow(parent, name, radiusX, radiusZ, y = 0.016) {
    const disc = MeshBuilder.CreateDisc(name, { radius: 1, tessellation: 14 }, this.scene);
    disc.material = this._materials.shadow;
    disc.parent = parent;
    disc.rotation.x = Math.PI / 2;
    disc.position = new Vector3(0, y, 0);
    disc.scaling = new Vector3(radiusX, radiusZ, 1);
    return disc;
  }

  _createPools() {
    let idCounter = 0;
    for (const type of OBS_TYPES) {
      for (let copy = 0; copy < 4; copy++) {
        const built = this._buildObstacleByType(type, idCounter++);
        built.node.setEnabled(false);
        this.obstacles.push({
          ...built,
          type,
          active: false,
          smashed: false,
          smashLife: 0,
          smashVel: new Vector3(),
          smashSpin: new Vector3(),
          nearMissed: false,
          animalReactedNear: false,
          soundPlayed: false,
          tailWhipSounded: false,
          reacted: false,
          kickTimer: 0,
          pawTimer: 0,
          hopPhase: 0,
          hopSpeed: 1.85,
          moveSpeed: 0,
          lateralTargetX: 0,
          lateralSpeed: 0,
          animPhase: Math.random() * Math.PI * 2,
          breathPhase: Math.random() * Math.PI * 2,
          breathRate: 2.5,
          headPhase: Math.random() * Math.PI * 2,
          headRate: 1.0,
          tailPhase: Math.random() * Math.PI * 2,
          tailBurstTimer: 1.2,
          tailBurstDur: 0,
          earPhaseL: Math.random() * Math.PI * 2,
          earPhaseR: Math.random() * Math.PI * 2,
          earTwitchTimerL: 1.0,
          earTwitchDurL: 0,
          earTwitchAmpL: 0.22,
          earTwitchTimerR: 1.5,
          earTwitchDurR: 0,
          earTwitchAmpR: 0.22,
          blinkCooldown: 1.8,
          blinkProgress: 0,
          blinkSpeed: 6.8,
          isBlinking: false,
          doubleBlinkQueued: false,
          idleStepTimer: 1.6,
          idleStepDur: 0,
          idleStepLeg: 0,
          startleTimer: 0,
          startleDir: 1,
          landBounceTimer: 0,
          chewPhase: Math.random() * Math.PI * 2,
          chewBurstTimer: 0.6,
          chewBurstDur: 1.4,
          brayTimer: 0,
          glideTimer: 0.9,
          isGliding: false,
          cruiseY: 2.45,
          bankSign: 1,
          pawDustDone: false,
          snakeState: 'repouso',
          snakeStateTimer: 0,
          snakeAttackCooldown: 0,
          snakeWanderPhase: Math.random() * Math.PI * 2,
          activeAnimKey: null,
        });
      }
    }

    for (let i = 0; i < 48; i++) {
      const root = new TransformNode(`coinRoot_${i}`, this.scene);
      const body = MeshBuilder.CreateCylinder(
        `coinBody_${i}`,
        { diameter: 0.64, height: 0.11, tessellation: 20 },
        this.scene
      );
      body.material = this._coinEdgeMat;
      body.parent = root;
      body.rotation.x = Math.PI / 2;

      const rim = MeshBuilder.CreateTorus(
        `coinRim_${i}`,
        { diameter: 0.62, thickness: 0.070, tessellation: 20 },
        this.scene
      );
      rim.material = this._coinEdgeMat;
      rim.parent = root;
      rim.rotation.x = Math.PI / 2;

      const faceFront = MeshBuilder.CreateDisc(
        `coinFaceFront_${i}`,
        { radius: 0.295, tessellation: 20 },
        this.scene
      );
      faceFront.material = this._coinFaceMats.gold;
      faceFront.parent = root;
      faceFront.position.z = -0.058;

      const faceBack = MeshBuilder.CreateDisc(
        `coinFaceBack_${i}`,
        { radius: 0.295, tessellation: 20 },
        this.scene
      );
      faceBack.material = this._coinFaceMats.gold;
      faceBack.parent = root;
      faceBack.position.z = 0.058;
      faceBack.rotation.y = Math.PI;

      body.isPickable = false;
      rim.isPickable = false;
      faceFront.isPickable = false;
      faceBack.isPickable = false;
      root.setEnabled(false);
      this.coins.push({
        node: root,
        faceFront,
        faceBack,
        tier: 'gold',
        value: 1,
        baseScale: 1.0,
        active: false,
        baseY: 0.85,
        phase: i * 0.45,
        flyingToBag: false,
        bagFlightT: 0,
        bagStartPos: new Vector3(),
        bagSideOffset: 0,
        bagPeakH: 1.55,
        bagTrailTimer: 0,
      });
    }

    for (let i = 0; i < 64; i++) {
      const spark = MeshBuilder.CreatePolyhedron(
        `coinSpark_${i}`,
        { type: 1, size: 0.11 },
        this.scene
      );
      spark.material = this._materials.spark;
      spark.isPickable = false;
      spark.doNotSyncBoundingInfo = true;
      spark.setEnabled(false);
      this.coinSparks.push({
        mesh: spark,
        active: false,
        life: 0,
        maxLife: 0.36,
        vel: new Vector3(),
      });
    }

    for (let i = 0; i < 18; i++) {
      const dust = MeshBuilder.CreateSphere(
        `dustPuff_${i}`,
        { diameter: 0.34, segments: 5 },
        this.scene
      );
      dust.material = this._materials.dust;
      dust.isPickable = false;
      dust.doNotSyncBoundingInfo = true;
      dust.setEnabled(false);
      this.dustPuffs.push({
        mesh: dust,
        active: false,
        life: 0,
        maxLife: 0.42,
        vel: new Vector3(),
      });
    }

    for (const spec of POWERUP_POOL_SPEC) {
      for (let copy = 0; copy < spec.copies; copy++) {
        const built = this._buildPowerup(spec.type, copy);
        built.node.setEnabled(false);
        this.powerups.push({
          ...built,
          type: spec.type,
          active: false,
          baseY: 1.02,
          phase: Math.random() * Math.PI * 2,
          flyingToBag: false,
          bagFlightT: 0,
          bagStartPos: new Vector3(),
        });
      }
    }
  }

  _buildPowerup(type, copy = 0) {
    const suffix = `${type}_${copy}`;
    const root = new TransformNode(`powerup_${suffix}`, this.scene);
    this._addShadow(root, `puSh_${suffix}`, 0.58, 0.58, -0.98);

    const spinRoot = new TransformNode(`puSpin_${suffix}`, this.scene);
    spinRoot.parent = root;

    if (type === 'shield') {
      // Chapéu Protetor: chapéu de palha estilizado + anel dourado de escudo
      const brim = MeshBuilder.CreateCylinder(`puHatBrim_${copy}`, { diameter: 0.96, height: 0.06, tessellation: 14 }, this.scene);
      brim.material = this._materials.puHatStraw;
      brim.parent = spinRoot;
      brim.rotation.x = -0.18;

      const crown = MeshBuilder.CreateCylinder(`puHatCrown_${copy}`, { diameterTop: 0.42, diameterBottom: 0.54, height: 0.28, tessellation: 14 }, this.scene);
      crown.material = this._materials.puHatStraw;
      crown.parent = brim;
      crown.position = new Vector3(0, 0.15, 0);

      const band = MeshBuilder.CreateCylinder(`puHatBandM_${copy}`, { diameter: 0.55, height: 0.07, tessellation: 14 }, this.scene);
      band.material = this._materials.puHatBand;
      band.parent = brim;
      band.position = new Vector3(0, 0.055, 0);

      const halo = MeshBuilder.CreateTorus(`puShieldHalo_${copy}`, { diameter: 1.18, thickness: 0.055, tessellation: 16 }, this.scene);
      halo.material = this._materials.coin;
      halo.parent = spinRoot;
      halo.rotation.x = Math.PI / 2;
    } else if (type === 'magnet') {
      // Ímã Sertanejo em U vermelho com pontas metálicas + anel azul
      const arch = MeshBuilder.CreateTorus(`puMagArch_${copy}`, { diameter: 0.58, thickness: 0.16, tessellation: 14 }, this.scene);
      arch.material = this._materials.puMagnetRed;
      arch.parent = spinRoot;
      arch.scaling = new Vector3(1, 0.65, 1);
      arch.position = new Vector3(0, -0.12, 0);

      [-0.28, 0.28].forEach((mx, i) => {
        const arm = MeshBuilder.CreateBox(`puMagArm_${copy}_${i}`, { width: 0.16, height: 0.34, depth: 0.16 }, this.scene);
        arm.material = this._materials.puMagnetRed;
        arm.parent = spinRoot;
        arm.position = new Vector3(mx, 0.08, 0);

        const tip = MeshBuilder.CreateBox(`puMagTip_${copy}_${i}`, { width: 0.17, height: 0.14, depth: 0.17 }, this.scene);
        tip.material = this._materials.puMagnetMetal;
        tip.parent = spinRoot;
        tip.position = new Vector3(mx, 0.28, 0);
      });

      const halo = MeshBuilder.CreateTorus(`puMagHalo_${copy}`, { diameter: 1.12, thickness: 0.05, tessellation: 16 }, this.scene);
      halo.material = this._materials.puMagnetHalo;
      halo.parent = spinRoot;
      halo.rotation.x = Math.PI / 2;
    } else if (type === 'milk') {
      // Garrafa de Leite de Cabra/Vaca fresco do Sertão (dá força para romper barreiras no peito!)
      const body = MeshBuilder.CreateCylinder(`puMilkBody_${copy}`, { diameterTop: 0.44, diameterBottom: 0.50, height: 0.64, tessellation: 12 }, this.scene);
      body.material = this._materials.puMilkWhite;
      body.parent = spinRoot;
      body.position = new Vector3(0, -0.06, 0);

      const neck = MeshBuilder.CreateCylinder(`puMilkNeck_${copy}`, { diameterTop: 0.22, diameterBottom: 0.40, height: 0.26, tessellation: 10 }, this.scene);
      neck.material = this._materials.puMilkWhite;
      neck.parent = spinRoot;
      neck.position = new Vector3(0, 0.36, 0);

      const cap = MeshBuilder.CreateCylinder(`puMilkCap_${copy}`, { diameter: 0.25, height: 0.10, tessellation: 10 }, this.scene);
      cap.material = this._materials.puMilkLabel;
      cap.parent = spinRoot;
      cap.position = new Vector3(0, 0.52, 0);

      const stripe = MeshBuilder.CreateCylinder(`puMilkLabelM_${copy}`, { diameter: 0.51, height: 0.20, tessellation: 12 }, this.scene);
      stripe.material = this._materials.puMilkLabel;
      stripe.parent = spinRoot;
      stripe.position = new Vector3(0, -0.04, 0);

      const halo = MeshBuilder.CreateTorus(`puMilkHalo_${copy}`, { diameter: 1.18, thickness: 0.055, tessellation: 16 }, this.scene);
      halo.material = this._materials.puMilkWhite;
      halo.parent = spinRoot;
      halo.rotation.x = Math.PI / 2;
    } else if (type === 'mount') {
      // Mini Cavalinho/Jumentinho amigo com sela vermelha e anel verde-ouro
      const body = MeshBuilder.CreateCapsule(`puMntBody_${copy}`, { radius: 0.18, height: 0.72, tessellation: 8 }, this.scene);
      body.material = this._materials.goatCaramel;
      body.parent = spinRoot;
      body.rotation.z = Math.PI / 2;

      const saddle = MeshBuilder.CreateCylinder(`puMntSaddle_${copy}`, { diameter: 0.38, height: 0.24, tessellation: 8 }, this.scene);
      saddle.material = this._materials.puHatBand;
      saddle.parent = spinRoot;
      saddle.rotation.z = Math.PI / 2;
      saddle.position = new Vector3(0, 0.05, 0);

      const head = MeshBuilder.CreateSphere(`puMntHead_${copy}`, { diameter: 0.28, segments: 7 }, this.scene);
      head.material = this._materials.goatCaramel;
      head.parent = spinRoot;
      head.scaling = new Vector3(1.25, 0.85, 0.82);
      head.position = new Vector3(0.36, 0.26, 0);

      [-0.08, 0.08].forEach((ez, i) => {
        const ear = MeshBuilder.CreateCapsule(`puMntEar_${copy}_${i}`, { radius: 0.032, height: 0.18, tessellation: 5 }, this.scene);
        ear.material = this._materials.goatCaramel;
        ear.parent = spinRoot;
        ear.position = new Vector3(0.28, 0.44, ez);
      });

      const halo = MeshBuilder.CreateTorus(`puMntHalo_${copy}`, { diameter: 1.24, thickness: 0.06, tessellation: 16 }, this.scene);
      halo.material = this._materials.puMountGreen;
      halo.parent = spinRoot;
      halo.rotation.x = Math.PI / 2;
    } else if (type === 'fruit') {
      // Fruta do Sertão (Umbu/Manga verde-dourada fresca) — ajuda a subir de nível e acumular escudo
      const body = MeshBuilder.CreateSphere(`puFruitBody_${copy}`, { diameter: 0.62, segments: 9 }, this.scene);
      body.material = this._materials.puFruitUmbu;
      body.parent = spinRoot;
      body.scaling = new Vector3(0.95, 1.08, 0.95);

      const stem = MeshBuilder.CreateCylinder(`puFruitStem_${copy}`, { diameter: 0.05, height: 0.20, tessellation: 6 }, this.scene);
      stem.material = this._materials.wood;
      stem.parent = spinRoot;
      stem.position = new Vector3(0, 0.36, 0);

      const leaf = MeshBuilder.CreateSphere(`puFruitLeaf_${copy}`, { diameter: 0.28, segments: 6 }, this.scene);
      leaf.material = this._materials.leafLight;
      leaf.parent = spinRoot;
      leaf.scaling = new Vector3(1.3, 0.3, 0.65);
      leaf.position = new Vector3(0.16, 0.34, 0);
      leaf.rotation.z = -0.45;

      const halo = MeshBuilder.CreateTorus(`puFruitHalo_${copy}`, { diameter: 0.98, thickness: 0.045, tessellation: 14 }, this.scene);
      halo.material = this._materials.puMountGreen;
      halo.parent = spinRoot;
      halo.rotation.x = Math.PI / 2;
    } else if (type === 'cart') {
      const box = MeshBuilder.CreateBox(`puCartFallback_${copy}`, { width: 0.65, height: 0.35, depth: 0.72 }, this.scene);
      box.material = this._materials.wood;
      box.parent = spinRoot;
      const halo = MeshBuilder.CreateTorus(`puCartHalo_${copy}`, { diameter: 1.45, thickness: 0.065, tessellation: 18 }, this.scene);
      halo.material = this._materials.puDendeFlame;
      halo.parent = spinRoot;
      halo.rotation.x = Math.PI / 2;
    } else if (type === 'dende') {
      // ITEM RARO: Garrafa de Azeite de Dendê luminosa com duplo anel flamejante!
      const flask = MeshBuilder.CreateSphere(`puDendeBulb_${copy}`, { diameter: 0.64, segments: 10 }, this.scene);
      flask.material = this._materials.puDendeBottle;
      flask.parent = spinRoot;
      flask.scaling = new Vector3(1.0, 1.15, 0.95);
      flask.position = new Vector3(0, -0.10, 0);

      const neck = MeshBuilder.CreateCylinder(`puDendeNeck_${copy}`, { diameterTop: 0.18, diameterBottom: 0.28, height: 0.34, tessellation: 10 }, this.scene);
      neck.material = this._materials.puDendeBottle;
      neck.parent = spinRoot;
      neck.position = new Vector3(0, 0.34, 0);

      const cork = MeshBuilder.CreateCylinder(`puDendeCork_${copy}`, { diameterTop: 0.22, diameterBottom: 0.17, height: 0.14, tessellation: 8 }, this.scene);
      cork.material = this._materials.puDendeCork;
      cork.parent = spinRoot;
      cork.position = new Vector3(0, 0.56, 0);

      const haloA = MeshBuilder.CreateTorus(`puDendeHaloA_${copy}`, { diameter: 1.32, thickness: 0.065, tessellation: 18 }, this.scene);
      haloA.material = this._materials.puDendeFlame;
      haloA.parent = spinRoot;
      haloA.rotation.x = Math.PI / 2;

      const haloB = MeshBuilder.CreateTorus(`puDendeHaloB_${copy}`, { diameter: 1.24, thickness: 0.05, tessellation: 18 }, this.scene);
      haloB.material = this._materials.puDendeBottle;
      haloB.parent = spinRoot;
      haloB.rotation.z = Math.PI / 3;
    } else if (type === 'turbo') {
      // Caju Turbo 2x: fruta laranja-ouro luminosa + castanha no topo + folha + anel dourado
      const fruit = MeshBuilder.CreateCapsule(`puCajuBody_${copy}`, { radius: 0.26, height: 0.72, tessellation: 10 }, this.scene);
      fruit.material = this._materials.puCajuFruit;
      fruit.parent = spinRoot;
      fruit.scaling = new Vector3(1.0, 1.05, 0.92);
      fruit.position = new Vector3(0, -0.05, 0);

      const nut = MeshBuilder.CreateSphere(`puCajuNutM_${copy}`, { diameter: 0.28, segments: 8 }, this.scene);
      nut.material = this._materials.puCajuNut;
      nut.parent = spinRoot;
      nut.scaling = new Vector3(0.85, 1.15, 0.8);
      nut.position = new Vector3(0.06, 0.36, 0);
      nut.rotation.z = -0.35;

      const leaf = MeshBuilder.CreateSphere(`puCajuLeaf_${copy}`, { diameter: 0.26, segments: 6 }, this.scene);
      leaf.material = this._materials.leafLight;
      leaf.parent = spinRoot;
      leaf.scaling = new Vector3(1.3, 0.35, 0.65);
      leaf.position = new Vector3(-0.18, 0.26, 0);
      leaf.rotation.z = 0.45;

      const halo = MeshBuilder.CreateTorus(`puCajuHalo_${copy}`, { diameter: 1.14, thickness: 0.055, tessellation: 16 }, this.scene);
      halo.material = this._materials.coin;
      halo.parent = spinRoot;
      halo.rotation.x = Math.PI / 2;
    } else if (type === 'doubleJump') {
      // Pulo Duplo: emblema ciano luminoso com duas setas/asas para cima + aro duplo
      const core = MeshBuilder.CreateSphere(`puDJCore_${copy}`, { diameter: 0.44, segments: 10 }, this.scene);
      core.material = this._materials.puDoubleJumpCore;
      core.parent = spinRoot;

      const arrowTop = MeshBuilder.CreateCylinder(`puDJTop_${copy}`, { diameterTop: 0.02, diameterBottom: 0.44, height: 0.32, tessellation: 8 }, this.scene);
      arrowTop.material = this._materials.puDoubleJumpWing;
      arrowTop.parent = spinRoot;
      arrowTop.position.y = 0.28;

      const arrowBot = MeshBuilder.CreateCylinder(`puDJBot_${copy}`, { diameterTop: 0.02, diameterBottom: 0.38, height: 0.28, tessellation: 8 }, this.scene);
      arrowBot.material = this._materials.puDoubleJumpWing;
      arrowBot.parent = spinRoot;
      arrowBot.position.y = 0.05;

      const wingL = MeshBuilder.CreateBox(`puDJWingL_${copy}`, { width: 0.34, height: 0.10, depth: 0.08 }, this.scene);
      wingL.material = this._materials.puDoubleJumpWing;
      wingL.parent = spinRoot;
      wingL.position = new Vector3(-0.34, 0.06, 0);
      wingL.rotation.z = 0.38;

      const wingR = MeshBuilder.CreateBox(`puDJWingR_${copy}`, { width: 0.34, height: 0.10, depth: 0.08 }, this.scene);
      wingR.material = this._materials.puDoubleJumpWing;
      wingR.parent = spinRoot;
      wingR.position = new Vector3(0.34, 0.06, 0);
      wingR.rotation.z = -0.38;

      const halo = MeshBuilder.CreateTorus(`puDJHalo_${copy}`, { diameter: 1.18, thickness: 0.055, tessellation: 16 }, this.scene);
      halo.material = this._materials.puDoubleJumpCore;
      halo.parent = spinRoot;
      halo.rotation.x = Math.PI / 2;
    } else if (type === 'acaraje') {
      // Acarajé: bolinho dourado-crocante de feijão-fradinho aberto com vatapá, caruru e pimenta + aro energético
      const crust = MeshBuilder.CreateSphere(`puAcarajeCrust_${copy}`, { diameter: 0.62, segments: 12 }, this.scene);
      crust.material = this._materials.puAcarajeCrust;
      crust.parent = spinRoot;
      crust.scaling = new Vector3(1.16, 0.78, 0.92);

      const vatapa = MeshBuilder.CreateSphere(`puAcarajeVatapa_${copy}`, { diameter: 0.42, segments: 10 }, this.scene);
      vatapa.material = this._materials.puAcarajeVatapa;
      vatapa.parent = spinRoot;
      vatapa.scaling = new Vector3(1.08, 0.52, 0.84);
      vatapa.position = new Vector3(0, 0.12, 0.10);

      const caruru = MeshBuilder.CreateSphere(`puAcarajeCaruru_${copy}`, { diameter: 0.28, segments: 8 }, this.scene);
      caruru.material = this._materials.puAcarajeCaruru;
      caruru.parent = spinRoot;
      caruru.scaling = new Vector3(1.0, 0.55, 0.8);
      caruru.position = new Vector3(-0.08, 0.20, 0.12);

      const pepper = MeshBuilder.CreateSphere(`puAcarajePepper_${copy}`, { diameter: 0.18, segments: 8 }, this.scene);
      pepper.material = this._materials.puAcarajePepper;
      pepper.parent = spinRoot;
      pepper.position = new Vector3(0.11, 0.22, 0.14);

      const halo = MeshBuilder.CreateTorus(`puAcarajeHalo_${copy}`, { diameter: 1.16, thickness: 0.055, tessellation: 16 }, this.scene);
      halo.material = this._materials.puDendeFlame;
      halo.parent = spinRoot;
      halo.rotation.x = Math.PI / 2;
    } else if (type === 'dog') {
      // Boca-preta-sertanejo: emblema âmbar com osso branco para chamar o cão amigo na estrada
      const badge = MeshBuilder.CreateSphere(`puDogBadge_${copy}`, { diameter: 0.56, segments: 10 }, this.scene);
      badge.material = this._materials.puAcarajeVatapa;
      badge.parent = spinRoot;

      const boneBar = MeshBuilder.CreateCylinder(`puDogBoneBar_${copy}`, { diameter: 0.14, height: 0.54, tessellation: 8 }, this.scene);
      boneBar.material = this._materials.puMilkWhite;
      boneBar.parent = spinRoot;
      boneBar.rotation.z = Math.PI / 2;

      [-0.25, 0.25].forEach((bx, bi) => {
        [-0.07, 0.07].forEach((by, bj) => {
          const knob = MeshBuilder.CreateSphere(`puDogBoneKnob_${copy}_${bi}_${bj}`, { diameter: 0.16, segments: 6 }, this.scene);
          knob.material = this._materials.puMilkWhite;
          knob.parent = spinRoot;
          knob.position = new Vector3(bx, by, 0);
        });
      });

      const halo = MeshBuilder.CreateTorus(`puDogHalo_${copy}`, { diameter: 1.20, thickness: 0.055, tessellation: 16 }, this.scene);
      halo.material = this._materials.puDendeFlame;
      halo.parent = spinRoot;
      halo.rotation.x = Math.PI / 2;
    } else if (type === 'water') {
      // Água Pura (ITEM ULTRA RARO): garrafa translúcida azul celeste com anel duplo refrescante
      const body = MeshBuilder.CreateCylinder(`puWaterBody_${copy}`, { diameterTop: 0.42, diameterBottom: 0.46, height: 0.62, tessellation: 12 }, this.scene);
      body.material = this._materials.puMagnetHalo;
      body.parent = spinRoot;
      body.position = new Vector3(0, -0.04, 0);

      const neck = MeshBuilder.CreateCylinder(`puWaterNeck_${copy}`, { diameterTop: 0.20, diameterBottom: 0.36, height: 0.22, tessellation: 10 }, this.scene);
      neck.material = this._materials.puMagnetHalo;
      neck.parent = spinRoot;
      neck.position = new Vector3(0, 0.34, 0);

      const cap = MeshBuilder.CreateCylinder(`puWaterCap_${copy}`, { diameter: 0.24, height: 0.12, tessellation: 10 }, this.scene);
      cap.material = this._materials.puMilkLabel;
      cap.parent = spinRoot;
      cap.position = new Vector3(0, 0.48, 0);

      const halo = MeshBuilder.CreateTorus(`puWaterHalo_${copy}`, { diameter: 1.22, thickness: 0.055, tessellation: 16 }, this.scene);
      halo.material = this._materials.puMagnetHalo;
      halo.parent = spinRoot;
      halo.rotation.x = Math.PI / 2;
    }

    this._optimizeAnimalMeshes(root);
    return { node: root, spinRoot };
  }

  _buildObstacleByType(type, idx) {
    switch (type) {
      case 'rock':
        return this._buildRock(idx);
      case 'hole':
        return this._buildHole(idx);
      case 'cactus_low':
        return this._buildCactusLow(idx);
      case 'mandacaru':
        return this._buildMandacaru(idx);
      case 'cow':
        return this._buildCow(idx);
      case 'donkey':
        return this._buildDonkey(idx);
      case 'goat':
        return this._buildGoat(idx);
      case 'porteira':
        return this._buildPorteira(idx);
      case 'branch':
        return this._buildBranch(idx);
      case 'carcara_swoop':
        return this._buildCarcaraSwoop(idx);
      case 'jararaca':
        return this._buildJararaca(idx);
      case 'escorpiao':
        return this._buildScorpion(idx);
      case 'cascavel':
        return this._buildCascavel(idx);
      case 'jumento_branco':
        return this._buildDonkey(idx);
      case 'raiz_retorcida':
        return this._buildRaizRetorcida(idx);
      case 'lama_atolada':
        return this._buildLamaAtolada(idx);
      case 'passagem_rochosa':
        return this._buildPassagemRochosa(idx);
      case 'rocha_sertao':
        return this._buildRochaSertao(idx);
      case 'tronco_caido':
        return this._buildTroncoCaido(idx);
      case 'erosao_buraco':
        return this._buildErosaoBuraco(idx);
      case 'carroca_velha':
        return this._buildCarrocaVelha(idx);
      default:
        return this._buildRock(idx);
    }
  }

  _buildRaizRetorcida(idx) {
    const root = new TransformNode(`raizObs_${idx}`, this.scene);
    this._addShadow(root, `rzSh_${idx}`, 0.95, 0.42);

    // Raízes retorcidas segmentadas entrando no solo com nós e lascas de casca
    [-0.42, 0, 0.42].forEach((rx, si) => {
      const seg = MeshBuilder.CreateCylinder(
        `raizSeg_${idx}_${si}`,
        { diameterTop: 0.22, diameterBottom: 0.34, height: 0.64, tessellation: 7 },
        this.scene
      );
      seg.material = this._materials.sertaoRoot;
      seg.parent = root;
      seg.rotation.z = Math.PI / 2 + (si === 0 ? -0.26 : si === 2 ? 0.26 : 0);
      seg.rotation.y = (si - 1) * 0.22;
      seg.position = new Vector3(rx, si === 1 ? 0.24 : 0.14, (si === 1 ? -0.06 : 0.06));
    });

    [-0.58, 0.56].forEach((kx, ki) => {
      const knot = createOrganicRockMesh(`raizClod_${idx}_${ki}`, this.scene, {
        rx: 0.22,
        ry: 0.14,
        rz: 0.22,
        seed: 20 + idx + ki,
        latSteps: 4,
        lonSteps: 6,
      });
      knot.material = this._materials.sertaoSandstone;
      knot.parent = root;
      knot.position = new Vector3(kx, 0.06, 0.05);
    });

    this._optimizeAnimalMeshes(root);
    return { node: root };
  }

  _buildLamaAtolada(idx) {
    const root = new TransformNode(`lamaObs_${idx}`, this.scene);

    // Borda de barro revolvido orgânica + poça úmida brilhante + seixos e galho atolado
    const puddle = MeshBuilder.CreateDisc(
      `lamaDisc_${idx}`,
      { radius: 0.88, tessellation: 16 },
      this.scene
    );
    puddle.material = this._materials.sertaoMud;
    puddle.parent = root;
    puddle.rotation.x = Math.PI / 2;
    puddle.scaling = new Vector3(1.06, 1.38, 1);
    puddle.position = new Vector3(0, 0.032, 0);

    for (let bi = 0; bi < 4; bi++) {
      const ang = (bi / 4) * Math.PI * 2 + 0.4;
      const clod = createOrganicRockMesh(`lamaClod_${idx}_${bi}`, this.scene, {
        rx: 0.24,
        ry: 0.12,
        rz: 0.28,
        seed: 40 + idx + bi,
        latSteps: 4,
        lonSteps: 6,
      });
      clod.material = this._materials.sertaoSandstone;
      clod.parent = root;
      clod.position = new Vector3(Math.cos(ang) * 0.72, 0.04, Math.sin(ang) * 0.92);
    }

    const stuckBranch = MeshBuilder.CreateCylinder(
      `lamaBranch_${idx}`,
      { diameterTop: 0.08, diameterBottom: 0.14, height: 1.05, tessellation: 6 },
      this.scene
    );
    stuckBranch.material = this._materials.sertaoRoot;
    stuckBranch.parent = root;
    stuckBranch.position = new Vector3(0.18, 0.12, 0.08);
    stuckBranch.rotation.z = 0.88;
    stuckBranch.rotation.y = 0.42;

    this._optimizeAnimalMeshes(root);
    return { node: root };
  }

  _buildPassagemRochosa(idx) {
    const root = new TransformNode(`rockArchObs_${idx}`, this.scene);
    this._addShadow(root, `raSh_${idx}`, 1.15, 0.48);

    // Arco rochoso esculpido com blocos orgânicos estratificados + tora escorando (pilares enterrados no relevo)
    [-0.96, 0.96].forEach((px, pi) => {
      const col = createOrganicRockMesh(`raCol_${idx}_${pi}`, this.scene, {
        rx: 0.36,
        ry: 1.48,
        rz: 0.44,
        seed: 60 + idx * 3 + pi,
        latSteps: 5,
        lonSteps: 8,
      });
      col.material = this._materials.sertaoSandstone;
      col.parent = root;
      col.position = new Vector3(px, 0.68, 0);
    });

    const lintel = createOrganicRockMesh(`raLintel_${idx}`, this.scene, {
      rx: 1.32,
      ry: 0.42,
      rz: 0.56,
      seed: 80 + idx,
      latSteps: 5,
      lonSteps: 9,
      flattenBottom: false,
    });
    lintel.material = this._materials.sertaoSandstone;
    lintel.parent = root;
    lintel.position = new Vector3(0, 1.88, 0);

    const timber = MeshBuilder.CreateCylinder(
      `raTimber_${idx}`,
      { diameter: 0.16, height: 2.04, tessellation: 7 },
      this.scene
    );
    timber.material = this._materials.sertaoRoot;
    timber.parent = root;
    timber.rotation.z = Math.PI / 2;
    timber.position = new Vector3(0, 1.48, 0);

    this._optimizeAnimalMeshes(root);
    return { node: root };
  }

  _buildRochaSertao(idx) {
    const root = new TransformNode(`tallRockObs_${idx}`, this.scene);
    this._addShadow(root, `trSh_${idx}`, 0.98, 0.78);

    // Formação rochosa alta e irregular em camadas (não parece pirâmide geométrica)
    const base = createOrganicRockMesh(`trBase_${idx}`, this.scene, {
      rx: 0.86,
      ry: 0.96,
      rz: 0.82,
      seed: 100 + idx,
      latSteps: 6,
      lonSteps: 9,
    });
    base.material = this._materials.sertaoSandstone;
    base.parent = root;
    base.position = new Vector3(0, 0.76, 0);

    const crown = createOrganicRockMesh(`trTop_${idx}`, this.scene, {
      rx: 0.56,
      ry: 0.58,
      rz: 0.54,
      seed: 130 + idx,
      latSteps: 5,
      lonSteps: 8,
    });
    crown.material = this._materials.sertaoSandstone;
    crown.parent = root;
    crown.position = new Vector3(0.08, 1.42, -0.05);

    this._optimizeAnimalMeshes(root);
    return { node: root };
  }

  _buildTroncoCaido(idx) {
    const root = new TransformNode(`troncoObs_${idx}`, this.scene);
    this._addShadow(root, `trcSh_${idx}`, 1.02, 0.44);

    // Tronco grosso caído atravessado na faixa + galho quebrado e lascas nas pontas
    const log = MeshBuilder.CreateCylinder(
      `trcLog_${idx}`,
      { diameterTop: 0.44, diameterBottom: 0.50, height: 1.82, tessellation: 9 },
      this.scene
    );
    log.material = this._materials.sertaoWood;
    log.parent = root;
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (idx % 2 === 0 ? 1 : -1) * 0.08;
    log.position = new Vector3(0, 0.24, 0);

    const stub = MeshBuilder.CreateCylinder(
      `trcStub_${idx}`,
      { diameterTop: 0.14, diameterBottom: 0.24, height: 0.62, tessellation: 7 },
      this.scene
    );
    stub.material = this._materials.sertaoRoot;
    stub.parent = root;
    stub.position = new Vector3(-0.42, 0.46, 0.08);
    stub.rotation.z = 0.72;
    stub.rotation.x = 0.22;

    const clod = createOrganicRockMesh(`trcBark_${idx}`, this.scene, {
      rx: 0.30,
      ry: 0.18,
      rz: 0.28,
      seed: 150 + idx,
      latSteps: 4,
      lonSteps: 6,
    });
    clod.material = this._materials.sertaoSandstone;
    clod.parent = root;
    clod.position = new Vector3(0.55, 0.06, -0.14);

    this._optimizeAnimalMeshes(root);
    return { node: root };
  }

  _buildErosaoBuraco(idx) {
    const root = new TransformNode(`erosaoObs_${idx}`, this.scene);

    // Cratera funda de enxurrada + bordas de cascalho desmoronado
    const pit = MeshBuilder.CreateDisc(
      `erPit_${idx}`,
      { radius: 0.86, tessellation: 18 },
      this.scene
    );
    pit.material = this._materials.sertaoErosionPit;
    pit.parent = root;
    pit.rotation.x = Math.PI / 2;
    pit.scaling = new Vector3(1.12, 1.34, 1);
    pit.position = new Vector3(0, 0.028, 0);

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.3;
      const rim = createOrganicRockMesh(`erRim_${idx}_${i}`, this.scene, {
        rx: 0.28 + (i % 2) * 0.08,
        ry: 0.15 + (i % 3) * 0.05,
        rz: 0.30,
        seed: 180 + idx * 7 + i,
        latSteps: 4,
        lonSteps: 6,
      });
      rim.material = this._materials.sertaoSandstone;
      rim.parent = root;
      rim.position = new Vector3(Math.cos(ang) * 0.82, 0.05, Math.sin(ang) * 0.96);
    }

    this._optimizeAnimalMeshes(root);
    return { node: root };
  }

  _buildCarrocaVelha(idx) {
    const root = new TransformNode(`carrocaObs_${idx}`, this.scene);
    this._addShadow(root, `carSh_${idx}`, 1.10, 1.25);

    // Carroça rústica nordestina parada na estrada com duas rodas e carga de feno
    const bed = MeshBuilder.CreateBox(
      `carBed_${idx}`,
      { width: 1.48, height: 0.48, depth: 1.68 },
      this.scene
    );
    bed.material = this._materials.sertaoWood;
    bed.parent = root;
    bed.position = new Vector3(0, 0.78, 0);

    const hay = createOrganicRockMesh(`carHay_${idx}`, this.scene, {
      rx: 0.66,
      ry: 0.56,
      rz: 0.74,
      seed: 210 + idx,
      latSteps: 5,
      lonSteps: 8,
      baseColor: [0.68, 0.54, 0.22],
      topColor: [0.98, 0.84, 0.38],
      strataColor: [0.84, 0.68, 0.28],
    });
    hay.material = this._materials.sertaoStraw;
    hay.parent = root;
    hay.position = new Vector3(0, 1.25, -0.05);

    [-0.84, 0.84].forEach((wx, wi) => {
      const wheel = MeshBuilder.CreateCylinder(
        `carWheel_${idx}_${wi}`,
        { diameter: 0.96, height: 0.14, tessellation: 12 },
        this.scene
      );
      wheel.material = this._materials.sertaoRoot;
      wheel.parent = root;
      wheel.rotation.z = Math.PI / 2;
      wheel.position = new Vector3(wx, 0.48, 0);

      const hub = MeshBuilder.CreateCylinder(
        `carHub_${idx}_${wi}`,
        { diameter: 0.28, height: 0.22, tessellation: 8 },
        this.scene
      );
      hub.material = this._materials.sertaoWoodPale;
      hub.parent = root;
      hub.rotation.z = Math.PI / 2;
      hub.position = new Vector3(wx, 0.48, 0);
    });

    [-0.44, 0.44].forEach((sx, si) => {
      const shaft = MeshBuilder.CreateBox(
        `carShaft_${idx}_${si}`,
        { width: 0.10, height: 0.10, depth: 1.05 },
        this.scene
      );
      shaft.material = this._materials.sertaoWoodPale;
      shaft.parent = root;
      shaft.position = new Vector3(sx, 0.42, -1.15);
      shaft.rotation.x = 0.24;
    });

    this._optimizeAnimalMeshes(root);
    return { node: root };
  }

  _buildJararaca(idx) {
    const root = new TransformNode(`jararacaObs_${idx}`, this.scene);
    this._addShadow(root, `snkSh_${idx}`, 0.72, 0.72);

    // Anel sutil de alerta amarelo-avermelhado no chão para destacar a jararaca da terra marrom
    const ringMat = new StandardMaterial(`snkWarnMat_${idx}`, this.scene);
    ringMat.diffuseColor = new Color3(0.98, 0.84, 0.14);
    ringMat.emissiveColor = new Color3(0.86, 0.34, 0.04);
    ringMat.specularColor = Color3.Black();
    ringMat.alpha = 0.72;
    const dangerRing = MeshBuilder.CreateTorus(
      `snkWarnRing_${idx}`,
      { diameter: 1.52, thickness: 0.06, tessellation: 18 },
      this.scene
    );
    dangerRing.material = ringMat;
    dangerRing.parent = root;
    dangerRing.position = new Vector3(0, 0.032, 0);
    dangerRing.isPickable = false;

    // Fallback procedural simples (ocultado quando jararaca.glb / jararaca_enrolada.glb carrega)
    const bodyPivot = new TransformNode(`jararacaBody_${idx}`, this.scene);
    bodyPivot.parent = root;
    bodyPivot.position = new Vector3(0, 0.16, 0);

    const body = MeshBuilder.CreateCapsule(`jararacaSeg_${idx}`, { radius: 0.12, height: 1.9, tessellation: 8 }, this.scene);
    body.material = this._materials.leafLight;
    body.parent = bodyPivot;
    body.rotation.x = Math.PI / 2;

    const head = MeshBuilder.CreateSphere(`jararacaHead_${idx}`, { diameter: 0.34, segments: 7 }, this.scene);
    head.material = this._materials.puFruitUmbu;
    head.parent = bodyPivot;
    head.scaling = new Vector3(1.1, 0.72, 1.3);
    head.position = new Vector3(0, 0.24, -0.88);

    this._optimizeAnimalMeshes(root);
    return { node: root, bodyPivot, dangerRing };
  }


  _buildScorpion(idx) {
    const root = new TransformNode(`scorpionObs_${idx}`, this.scene);
    this._addShadow(root, `scpSh_${idx}`, 0.80, 0.80);

    // Anel sutil de alerta âmbar no chão para destacar o escorpião amarelo
    const ringMat = new StandardMaterial(`scpWarnMat_${idx}`, this.scene);
    ringMat.diffuseColor = new Color3(1.0, 0.72, 0.10);
    ringMat.emissiveColor = new Color3(0.92, 0.38, 0.04);
    ringMat.specularColor = Color3.Black();
    ringMat.alpha = 0.72;
    const dangerRing = MeshBuilder.CreateTorus(
      `scpWarnRing_${idx}`,
      { diameter: 1.56, thickness: 0.06, tessellation: 18 },
      this.scene
    );
    dangerRing.material = ringMat;
    dangerRing.parent = root;
    dangerRing.position = new Vector3(0, 0.032, 0);
    dangerRing.isPickable = false;

    // Fallback procedural simples (ocultado quando escorpiao.glb carrega)
    const bodyPivot = new TransformNode(`scorpionBody_${idx}`, this.scene);
    bodyPivot.parent = root;
    bodyPivot.position = new Vector3(0, 0.24, 0);

    const torso = MeshBuilder.CreateSphere(`scorpionTorso_${idx}`, { diameter: 0.54, segments: 7 }, this.scene);
    torso.material = this._materials.bellGold;
    torso.parent = bodyPivot;
    torso.scaling = new Vector3(1.0, 0.55, 1.35);

    const tail = MeshBuilder.CreateCylinder(`scorpionTail_${idx}`, { diameter: 0.14, height: 0.75, tessellation: 8 }, this.scene);
    tail.material = this._materials.bellGold;
    tail.parent = bodyPivot;
    tail.position = new Vector3(0, 0.42, 0.16);
    tail.rotation.x = -0.35;

    this._optimizeAnimalMeshes(root);
    return { node: root, bodyPivot, dangerRing };
  }


  _buildCascavel(idx) {
    const root = new TransformNode(`cascavelObs_${idx}`, this.scene);
    this._addShadow(root, `casSh_${idx}`, 0.85, 0.85);

    // Anel sutil bege-dourado no chão destacando a cascavel e seu guizo erguido
    const ringMat = new StandardMaterial(`casWarnMat_${idx}`, this.scene);
    ringMat.diffuseColor = new Color3(0.98, 0.78, 0.24);
    ringMat.emissiveColor = new Color3(0.86, 0.44, 0.06);
    ringMat.specularColor = Color3.Black();
    ringMat.alpha = 0.72;
    const dangerRing = MeshBuilder.CreateTorus(
      `casWarnRing_${idx}`,
      { diameter: 1.62, thickness: 0.058, tessellation: 18 },
      this.scene
    );
    dangerRing.material = ringMat;
    dangerRing.parent = root;
    dangerRing.position = new Vector3(0, 0.032, 0);
    dangerRing.isPickable = false;

    // Fallback procedural simples (ocultado quando cascavel.glb carrega)
    const bodyPivot = new TransformNode(`cascavelBody_${idx}`, this.scene);
    bodyPivot.parent = root;
    bodyPivot.position = new Vector3(0, 0.14, 0);

    const coil = MeshBuilder.CreateTorus(`cascavelCoil_${idx}`, { diameter: 0.82, thickness: 0.18, tessellation: 12 }, this.scene);
    coil.material = this._materials.goatMuzzle;
    coil.parent = bodyPivot;

    this._optimizeAnimalMeshes(root);
    return { node: root, bodyPivot, dangerRing };
  }

  _addGroundMound(parent, name, x, z, radiusX, radiusZ, height = 0.08) {
    const mound = MeshBuilder.CreateCylinder(
      name,
      { diameterTop: radiusX * 1.15, diameterBottom: radiusX * 1.95, height, tessellation: 8 },
      this.scene
    );
    mound.material = this._materials.dirtBase;
    mound.parent = parent;
    mound.position = new Vector3(x, height * 0.42, z);
    mound.scaling = new Vector3(1, 1, radiusZ / Math.max(0.01, radiusX));
    return mound;
  }

  _buildRock(idx) {
    const root = new TransformNode(`rockObs_${idx}`, this.scene);
    this._addShadow(root, `rockSh_${idx}`, 0.96, 0.84);
    this._addGroundMound(root, `rockBase_${idx}`, 0, 0, 0.72, 0.62, 0.07);

    // Poliedros facetados (flat-shaded) evitam faixas de sombreamento suave nas interseções
    const main = MeshBuilder.CreatePolyhedron(
      `rockMain_${idx}`,
      { type: 2, size: 0.56, flat: true },
      this.scene
    );
    main.material = this._materials.rockA;
    main.parent = root;
    main.scaling = new Vector3(1.22, 0.72, 1.04);
    main.rotation = new Vector3(0.12, 0.45, -0.08);
    main.position = new Vector3(-0.08, 0.34, 0);

    const side = MeshBuilder.CreatePolyhedron(
      `rockSide_${idx}`,
      { type: 3, size: 0.34, flat: true },
      this.scene
    );
    side.material = this._materials.rockB;
    side.parent = root;
    side.scaling = new Vector3(1.08, 0.76, 0.96);
    side.rotation = new Vector3(-0.18, 1.1, 0.22);
    side.position = new Vector3(0.56, 0.22, -0.22);

    const pebble = MeshBuilder.CreatePolyhedron(
      `rockPebble_${idx}`,
      { type: 1, size: 0.2, flat: true },
      this.scene
    );
    pebble.material = this._materials.rockB;
    pebble.parent = root;
    pebble.scaling = new Vector3(1.15, 0.75, 1.0);
    pebble.rotation = new Vector3(0.25, 0.6, 0.15);
    pebble.position = new Vector3(-0.62, 0.12, 0.28);

    this._optimizeAnimalMeshes(root);
    return { node: root };
  }

  _buildHole(idx) {
    const root = new TransformNode(`holeObs_${idx}`, this.scene);

    const rim = MeshBuilder.CreateTorus(
      `holeRim_${idx}`,
      { diameter: 1.72, thickness: 0.26, tessellation: 14 },
      this.scene
    );
    rim.material = this._materials.holeRim;
    rim.parent = root;
    rim.position = new Vector3(0, 0.036, 0);
    rim.scaling = new Vector3(1, 0.42, 0.85);

    const pit = MeshBuilder.CreateCylinder(
      `holePit_${idx}`,
      { diameter: 1.54, height: 0.03, tessellation: 14 },
      this.scene
    );
    pit.material = this._materials.holeDark;
    pit.parent = root;
    pit.position = new Vector3(0, 0.016, 0);
    pit.scaling = new Vector3(1, 1, 0.85);

    // Torrões facetados ao redor da borda integrando o buraco ao solo
    [
      { x: -0.74, z: -0.36, s: 0.16, r: 0.5 },
      { x: 0.68, z: 0.34, s: 0.13, r: 1.3 },
    ].forEach((c, i) => {
      const clod = MeshBuilder.CreatePolyhedron(`holeClod_${idx}_${i}`, { type: 2, size: c.s, flat: true }, this.scene);
      clod.material = this._materials.dirtBase;
      clod.parent = root;
      clod.scaling = new Vector3(1.15, 0.65, 1.0);
      clod.rotation.y = c.r;
      clod.position = new Vector3(c.x, 0.075, c.z);
    });

    this._optimizeAnimalMeshes(root);
    return { node: root };
  }

  _buildCactusLow(idx) {
    const root = new TransformNode(`cactusLow_${idx}`, this.scene);
    this._addShadow(root, `clSh_${idx}`, 0.68, 0.55);
    this._addGroundMound(root, `clBase_${idx}`, 0, 0, 0.42, 0.38, 0.08);

    const stem = MeshBuilder.CreateCapsule(
      `cactusLowStem_${idx}`,
      { radius: 0.22, height: 0.92, tessellation: 8 },
      this.scene
    );
    stem.material = this._materials.cactus;
    stem.parent = root;
    stem.position = new Vector3(0, 0.44, 0);

    [-1, 1].forEach((dir, i) => {
      const arm = MeshBuilder.CreateCapsule(
        `cactusLowArm_${idx}_${i}`,
        { radius: 0.15, height: 0.72, tessellation: 6 },
        this.scene
      );
      arm.material = this._materials.cactus;
      arm.parent = root;
      arm.position = new Vector3(dir * 0.44, 0.34, (i - 0.5) * 0.18);
      arm.rotation.z = dir * -0.58;
    });

    const flower = MeshBuilder.CreateSphere(`cactusLowFl_${idx}`, { diameter: 0.22, segments: 5 }, this.scene);
    flower.material = this._materials.flower;
    flower.parent = root;
    flower.position = new Vector3(0, 0.91, 0);

    this._optimizeAnimalMeshes(root);
    return { node: root };
  }

  _buildMandacaru(idx) {
    const root = new TransformNode(`mandacaruObs_${idx}`, this.scene);
    this._addShadow(root, `mdSh_${idx}`, 0.75, 0.75);
    this._addGroundMound(root, `mdBase_${idx}`, 0, 0, 0.48, 0.48, 0.10);

    const trunk = MeshBuilder.CreateCylinder(
      `mandacaruTrunk_${idx}`,
      { diameter: 0.48, height: 2.35, tessellation: 8 },
      this.scene
    );
    trunk.material = this._materials.cactus;
    trunk.parent = root;
    trunk.position = new Vector3(0, 1.15, 0);

    const cap = MeshBuilder.CreateSphere(`mandacaruCap_${idx}`, { diameter: 0.48, segments: 6 }, this.scene);
    cap.material = this._materials.cactus;
    cap.parent = root;
    cap.position = new Vector3(0, 2.32, 0);

    [
      { dx: -0.44, dy: 1.35, rot: 0.42 },
      { dx: 0.44, dy: 1.05, rot: -0.45 },
    ].forEach((a, i) => {
      const arm = MeshBuilder.CreateCapsule(
        `mandacaruArm_${idx}_${i}`,
        { radius: 0.17, height: 0.95, tessellation: 7 },
        this.scene
      );
      arm.material = this._materials.cactus;
      arm.parent = root;
      arm.position = new Vector3(a.dx, a.dy, 0);
      arm.rotation.z = a.rot;

      if (i === 0) {
        const bud = MeshBuilder.CreateSphere(`mandacaruBud_${idx}`, { diameter: 0.18, segments: 5 }, this.scene);
        bud.material = this._materials.flower;
        bud.parent = arm;
        bud.position = new Vector3(0, 0.47, 0);
      }
    });

    const flower = MeshBuilder.CreateSphere(`mandacaruFl_${idx}`, { diameter: 0.25, segments: 5 }, this.scene);
    flower.material = this._materials.flower;
    flower.parent = root;
    flower.position = new Vector3(0, 2.55, 0);

    this._optimizeAnimalMeshes(root);
    return { node: root };
  }

  _buildArticulatedLeg(parent, name, pos, upperMat, hoofMat, upperH, lowerH, rTop, rMid, rHoof, isBack = false) {
    const hipPivot = new TransformNode(`${name}_hip`, this.scene);
    hipPivot.parent = parent;
    hipPivot.position = pos;

    // Ombro/coxa musculosa conectando suavemente a perna ao tronco (remove o aspecto de cilindro solto)
    const haunch = MeshBuilder.CreateSphere(
      `${name}_haunch`,
      { diameter: rTop * (isBack ? 2.85 : 2.35), segments: 7 },
      this.scene
    );
    haunch.material = upperMat;
    haunch.parent = hipPivot;
    haunch.scaling = new Vector3(0.78, 1.18, isBack ? 1.22 : 1.0);
    haunch.position = new Vector3(0, -upperH * 0.18, isBack ? 0.03 : -0.02);

    const upper = MeshBuilder.CreateCylinder(
      `${name}_up`,
      { diameterTop: rTop * 2.05, diameterBottom: rMid * 2, height: upperH, tessellation: 8 },
      this.scene
    );
    upper.material = upperMat;
    upper.parent = hipPivot;
    upper.position = new Vector3(0, -upperH * 0.48, 0);

    const kneePivot = new TransformNode(`${name}_knee`, this.scene);
    kneePivot.parent = hipPivot;
    kneePivot.position = new Vector3(0, -upperH * 0.94, 0);

    // Articulação anatômica de joelho/jarrete
    const joint = MeshBuilder.CreateSphere(
      `${name}_joint`,
      { diameter: rMid * 2.15, segments: 6 },
      this.scene
    );
    joint.material = upperMat;
    joint.parent = kneePivot;

    const lower = MeshBuilder.CreateCylinder(
      `${name}_lo`,
      { diameterTop: rMid * 1.85, diameterBottom: rHoof * 1.65, height: lowerH, tessellation: 8 },
      this.scene
    );
    lower.material = upperMat;
    lower.parent = kneePivot;
    lower.position = new Vector3(0, -lowerH * 0.46, 0);

    // Boleto sutil acima do casco
    const fetlock = MeshBuilder.CreateSphere(
      `${name}_fetlock`,
      { diameter: rHoof * 1.95, segments: 5 },
      this.scene
    );
    fetlock.material = upperMat;
    fetlock.parent = kneePivot;
    fetlock.position = new Vector3(0, -lowerH + 0.08, 0.01);

    const hoof = MeshBuilder.CreateCylinder(
      `${name}_hoof`,
      { diameterTop: rHoof * 1.7, diameterBottom: rHoof * 2.15, height: 0.095, tessellation: 8 },
      this.scene
    );
    hoof.material = hoofMat;
    hoof.parent = kneePivot;
    hoof.position = new Vector3(0, -lowerH + 0.02, -0.02);

    return { hipPivot, kneePivot };
  }

  _buildCow(idx) {
    const root = new TransformNode(`cowObs_${idx}`, this.scene);
    this._addShadow(root, `cowSh_${idx}`, 0.72, 1.08);

    const bodyPivot = new TransformNode(`cowBody_${idx}`, this.scene);
    bodyPivot.parent = root;
    bodyPivot.position = new Vector3(0, 0.96, 0);

    // Tórax + abdômen + traseiro arredondados formando silhueta bovina orgânica
    const chest = MeshBuilder.CreateSphere(`cowChest_${idx}`, { diameter: 0.92, segments: 8 }, this.scene);
    chest.material = this._materials.cowHide;
    chest.parent = bodyPivot;
    chest.scaling = new Vector3(0.92, 0.95, 1.15);
    chest.position = new Vector3(0, -0.02, -0.32);

    const barrel = MeshBuilder.CreateCapsule(`cowBarrel_${idx}`, { radius: 0.44, height: 1.55, tessellation: 10 }, this.scene);
    barrel.material = this._materials.cowHide;
    barrel.parent = bodyPivot;
    barrel.rotation.x = Math.PI / 2;

    const rump = MeshBuilder.CreateSphere(`cowRump_${idx}`, { diameter: 0.88, segments: 8 }, this.scene);
    rump.material = this._materials.cowHide;
    rump.parent = bodyPivot;
    rump.scaling = new Vector3(0.92, 0.90, 1.0);
    rump.position = new Vector3(0, -0.02, 0.46);

    // Cupim zebu nos ombros + barbela pendurada + úbere
    const hump = MeshBuilder.CreateSphere(`cowHump_${idx}`, { diameter: 0.48, segments: 7 }, this.scene);
    hump.material = this._materials.cowPatch;
    hump.parent = bodyPivot;
    hump.scaling = new Vector3(0.75, 1.05, 1.15);
    hump.position = new Vector3(0, 0.40, -0.40);

    const dewlap = MeshBuilder.CreateCapsule(`cowDewlap_${idx}`, { radius: 0.11, height: 0.42, tessellation: 6 }, this.scene);
    dewlap.material = this._materials.cowCream;
    dewlap.parent = bodyPivot;
    dewlap.scaling = new Vector3(0.75, 1.0, 1.2);
    dewlap.rotation.x = 0.55;
    dewlap.position = new Vector3(0, -0.25, -0.66);

    const udder = MeshBuilder.CreateSphere(`cowUdder_${idx}`, { diameter: 0.28, segments: 6 }, this.scene);
    udder.material = this._materials.cowMuzzle;
    udder.parent = bodyPivot;
    udder.position = new Vector3(0, -0.40, 0.34);

    // 4 pernas articuladas com ombros/coxas anatômicos
    const legs = {
      fl: this._buildArticulatedLeg(bodyPivot, `cowLegFL_${idx}`, new Vector3(0.24, -0.22, -0.48), this._materials.cowCream, this._materials.hoofDark, 0.38, 0.36, 0.11, 0.075, 0.065, false),
      fr: this._buildArticulatedLeg(bodyPivot, `cowLegFR_${idx}`, new Vector3(-0.24, -0.22, -0.48), this._materials.cowCream, this._materials.hoofDark, 0.38, 0.36, 0.11, 0.075, 0.065, false),
      bl: this._buildArticulatedLeg(bodyPivot, `cowLegBL_${idx}`, new Vector3(0.24, -0.20, 0.50), this._materials.cowCream, this._materials.hoofDark, 0.40, 0.36, 0.125, 0.078, 0.065, true),
      br: this._buildArticulatedLeg(bodyPivot, `cowLegBR_${idx}`, new Vector3(-0.24, -0.20, 0.50), this._materials.cowCream, this._materials.hoofDark, 0.40, 0.36, 0.125, 0.078, 0.065, true),
    };

    // Pescoço e cabeça esculpida com focinho arredondado, mandíbula (mastigação), olhos expressivos e orelhas com pivô na raiz
    const headPivot = new TransformNode(`cowHead_${idx}`, this.scene);
    headPivot.parent = bodyPivot;
    headPivot.position = new Vector3(0, 0.16, -0.78);

    const neck = MeshBuilder.CreateCylinder(`cowNeck_${idx}`, { diameterTop: 0.34, diameterBottom: 0.46, height: 0.48, tessellation: 8 }, this.scene);
    neck.material = this._materials.cowHide;
    neck.parent = headPivot;
    neck.rotation.x = 0.65;
    neck.position = new Vector3(0, -0.02, 0.06);

    const skull = MeshBuilder.CreateSphere(`cowSkull_${idx}`, { diameter: 0.42, segments: 7 }, this.scene);
    skull.material = this._materials.cowPatch;
    skull.parent = headPivot;
    skull.scaling = new Vector3(0.95, 0.90, 1.25);
    skull.position = new Vector3(0, 0.08, -0.18);

    const muzzle = MeshBuilder.CreateSphere(`cowMuzzle_${idx}`, { diameter: 0.30, segments: 7 }, this.scene);
    muzzle.material = this._materials.cowMuzzle;
    muzzle.parent = headPivot;
    muzzle.scaling = new Vector3(1.06, 0.78, 0.92);
    muzzle.position = new Vector3(0, -0.01, -0.37);

    // Mandíbula inferior sutil para mastigação natural da vaca
    const jawPivot = new TransformNode(`cowJawPiv_${idx}`, this.scene);
    jawPivot.parent = headPivot;
    jawPivot.position = new Vector3(0, -0.085, -0.31);
    const jaw = MeshBuilder.CreateSphere(`cowJaw_${idx}`, { diameter: 0.22, segments: 6 }, this.scene);
    jaw.material = this._materials.cowMuzzle;
    jaw.parent = jawPivot;
    jaw.scaling = new Vector3(1.02, 0.56, 1.05);
    jaw.position = new Vector3(0, -0.02, -0.05);

    [-1, 1].forEach((dir, i) => {
      const nostril = MeshBuilder.CreateSphere(`cowNostril_${idx}_${i}`, { diameter: 0.036, segments: 4 }, this.scene);
      nostril.material = this._materials.eyeDark;
      nostril.parent = headPivot;
      nostril.position = new Vector3(dir * 0.072, 0.015, -0.495);

      // Chifres curvos em 2 segmentos
      const hornA = MeshBuilder.CreateCylinder(`cowHornA_${idx}_${i}`, { diameterTop: 0.055, diameterBottom: 0.085, height: 0.24, tessellation: 6 }, this.scene);
      hornA.material = this._materials.horn;
      hornA.parent = headPivot;
      hornA.position = new Vector3(dir * 0.22, 0.24, -0.10);
      hornA.rotation.z = dir * -0.95;

      const hornB = MeshBuilder.CreateCylinder(`cowHornB_${idx}_${i}`, { diameterTop: 0.015, diameterBottom: 0.055, height: 0.22, tessellation: 6 }, this.scene);
      hornB.material = this._materials.horn;
      hornB.parent = hornA;
      hornB.position = new Vector3(dir * 0.04, 0.18, -0.04);
      hornB.rotation.z = dir * 0.72;
      hornB.rotation.x = 0.25;
    });

    const eyeL = this._buildExpressiveEye(headPivot, `cowEyeL_${idx}`, new Vector3(0.175, 0.135, -0.255), 0.042, 1);
    const eyeR = this._buildExpressiveEye(headPivot, `cowEyeR_${idx}`, new Vector3(-0.175, 0.135, -0.255), 0.042, -1);

    // Orelhas caídas compridas com interior rosado e pivô na raiz da cabeça
    const earPivotL = new TransformNode(`cowEarPivL_${idx}`, this.scene);
    earPivotL.parent = headPivot;
    earPivotL.position = new Vector3(0.18, 0.10, -0.07);
    const earL = MeshBuilder.CreateSphere(`cowEarL_${idx}`, { diameter: 0.26, segments: 7 }, this.scene);
    earL.material = this._materials.cowPatch;
    earL.parent = earPivotL;
    earL.scaling = new Vector3(1.22, 0.34, 0.65);
    earL.position = new Vector3(0.12, -0.04, 0);
    earL.rotation.z = -0.35;
    const earLIn = MeshBuilder.CreateSphere(`cowEarLIn_${idx}`, { diameter: 0.18, segments: 5 }, this.scene);
    earLIn.material = this._materials.earInner;
    earLIn.parent = earL;
    earLIn.position = new Vector3(0.02, -0.02, -0.05);

    const earPivotR = new TransformNode(`cowEarPivR_${idx}`, this.scene);
    earPivotR.parent = headPivot;
    earPivotR.position = new Vector3(-0.18, 0.10, -0.07);
    const earR = MeshBuilder.CreateSphere(`cowEarR_${idx}`, { diameter: 0.26, segments: 7 }, this.scene);
    earR.material = this._materials.cowPatch;
    earR.parent = earPivotR;
    earR.scaling = new Vector3(1.22, 0.34, 0.65);
    earR.position = new Vector3(-0.12, -0.04, 0);
    earR.rotation.z = 0.35;
    const earRIn = MeshBuilder.CreateSphere(`cowEarRIn_${idx}`, { diameter: 0.18, segments: 5 }, this.scene);
    earRIn.material = this._materials.earInner;
    earRIn.parent = earR;
    earRIn.position = new Vector3(-0.02, -0.02, -0.05);

    // Coleira vermelha + chocalho oscilante acompanhando pescoço/peito
    const collar = MeshBuilder.CreateTorus(`cowCollar_${idx}`, { diameter: 0.52, thickness: 0.065, tessellation: 10 }, this.scene);
    collar.material = this._materials.strapRed;
    collar.parent = bodyPivot;
    collar.position = new Vector3(0, 0.06, -0.68);
    collar.rotation.x = 0.32;

    const bellPivot = new TransformNode(`cowBellPiv_${idx}`, this.scene);
    bellPivot.parent = bodyPivot;
    bellPivot.position = new Vector3(0, -0.12, -0.82);

    const bell = MeshBuilder.CreateCylinder(`cowBell_${idx}`, { diameterTop: 0.08, diameterBottom: 0.16, height: 0.18, tessellation: 6 }, this.scene);
    bell.material = this._materials.bellGold;
    bell.parent = bellPivot;
    bell.position = new Vector3(0, -0.10, 0);

    // Rabo articulado com tufo
    const tailPivot = new TransformNode(`cowTailPiv_${idx}`, this.scene);
    tailPivot.parent = bodyPivot;
    tailPivot.position = new Vector3(0, 0.24, 0.84);

    const tail = MeshBuilder.CreateCylinder(`cowTail_${idx}`, { diameterTop: 0.055, diameterBottom: 0.03, height: 0.68, tessellation: 5 }, this.scene);
    tail.material = this._materials.cowCream;
    tail.parent = tailPivot;
    tail.position = new Vector3(0, -0.32, 0.08);
    tail.rotation.x = 0.22;

    const tuft = MeshBuilder.CreateSphere(`cowTailTuft_${idx}`, { diameter: 0.12, segments: 5 }, this.scene);
    tuft.material = this._materials.cowPatch;
    tuft.parent = tailPivot;
    tuft.position = new Vector3(0, -0.64, 0.15);

    this._optimizeAnimalMeshes(root);

    return { node: root, bodyPivot, torso: barrel, headPivot, jawPivot, bellPivot, tailPivot, earPivotL, earPivotR, eyeL, eyeR, legs };
  }

  _buildDonkey(idx) {
    const root = new TransformNode(`donkeyObs_${idx}`, this.scene);
    this._addShadow(root, `dnkSh_${idx}`, 0.56, 0.92);

    const bodyPivot = new TransformNode(`donkeyBody_${idx}`, this.scene);
    bodyPivot.parent = root;
    bodyPivot.position = new Vector3(0, 0.84, 0);

    const torso = MeshBuilder.CreateCapsule(`donkeyTorso_${idx}`, { radius: 0.31, height: 1.28, tessellation: 9 }, this.scene);
    torso.material = this._materials.donkeyHide;
    torso.parent = bodyPivot;
    torso.rotation.x = Math.PI / 2;

    const croup = MeshBuilder.CreateSphere(`donkeyCroup_${idx}`, { diameter: 0.62, segments: 7 }, this.scene);
    croup.material = this._materials.donkeyHide;
    croup.parent = bodyPivot;
    croup.position = new Vector3(0, 0.03, 0.42);

    // Manta vermelha arredondada + Cangalha tradicional nordestina
    const blanket = MeshBuilder.CreateCapsule(`donkeyBlanket_${idx}`, { radius: 0.325, height: 0.72, tessellation: 8 }, this.scene);
    blanket.material = this._materials.donkeyBlanket;
    blanket.parent = bodyPivot;
    blanket.rotation.x = Math.PI / 2;
    blanket.scaling = new Vector3(1.02, 1.0, 0.78);
    blanket.position = new Vector3(0, 0.08, 0.02);

    [-0.36, 0.36].forEach((sx, i) => {
      const pack = MeshBuilder.CreateCylinder(`donkeyPack_${idx}_${i}`, { diameter: 0.28, height: 0.54, tessellation: 7 }, this.scene);
      pack.material = this._materials.donkeySaddle;
      pack.parent = bodyPivot;
      pack.rotation.x = Math.PI / 2;
      pack.position = new Vector3(sx, 0.08, 0.02);
    });

    const legs = {
      fl: this._buildArticulatedLeg(bodyPivot, `dnkLegFL_${idx}`, new Vector3(0.18, -0.18, -0.40), this._materials.donkeyHide, this._materials.hoofDark, 0.34, 0.34, 0.085, 0.058, 0.052, false),
      fr: this._buildArticulatedLeg(bodyPivot, `dnkLegFR_${idx}`, new Vector3(-0.18, -0.18, -0.40), this._materials.donkeyHide, this._materials.hoofDark, 0.34, 0.34, 0.085, 0.058, 0.052, false),
      bl: this._buildArticulatedLeg(bodyPivot, `dnkLegBL_${idx}`, new Vector3(0.18, -0.18, 0.42), this._materials.donkeyHide, this._materials.hoofDark, 0.35, 0.33, 0.098, 0.06, 0.052, true),
      br: this._buildArticulatedLeg(bodyPivot, `dnkLegBR_${idx}`, new Vector3(-0.18, -0.18, 0.42), this._materials.donkeyHide, this._materials.hoofDark, 0.35, 0.33, 0.098, 0.06, 0.052, true),
    };

    // Pescoço arqueado + crina ereta em tufos + cabeça esculpida + anel claro nos olhos/focinho + orelhas detalhadas
    const headPivot = new TransformNode(`donkeyHead_${idx}`, this.scene);
    headPivot.parent = bodyPivot;
    headPivot.position = new Vector3(0, 0.14, -0.56);

    const neck = MeshBuilder.CreateCylinder(`donkeyNeck_${idx}`, { diameterTop: 0.24, diameterBottom: 0.36, height: 0.54, tessellation: 8 }, this.scene);
    neck.material = this._materials.donkeyHide;
    neck.parent = headPivot;
    neck.rotation.x = 0.52;
    neck.position = new Vector3(0, 0.18, -0.06);

    // Crina ereta em 4 tufos característicos de jumento nordestino
    [0, 1, 2, 3].forEach((mIdx) => {
      const tuft = MeshBuilder.CreateCapsule(`donkeyMane_${idx}_${mIdx}`, { radius: 0.044, height: 0.14, tessellation: 6 }, this.scene);
      tuft.material = this._materials.donkeyDark;
      tuft.parent = headPivot;
      tuft.position = new Vector3(0, 0.10 + mIdx * 0.105, 0.12 - mIdx * 0.05);
      tuft.rotation.x = 0.48;
    });

    const head = MeshBuilder.CreateSphere(`donkeySkull_${idx}`, { diameter: 0.30, segments: 8 }, this.scene);
    head.material = this._materials.donkeyHide;
    head.parent = headPivot;
    head.scaling = new Vector3(0.84, 0.88, 1.32);
    head.rotation.x = -0.32;
    head.position = new Vector3(0, 0.38, -0.22);

    const muzzle = MeshBuilder.CreateSphere(`donkeyMuzzle_${idx}`, { diameter: 0.24, segments: 8 }, this.scene);
    muzzle.material = this._materials.donkeyPale;
    muzzle.parent = headPivot;
    muzzle.scaling = new Vector3(0.92, 0.84, 1.38);
    muzzle.position = new Vector3(0, 0.28, -0.44);

    [-1, 1].forEach((dir, i) => {
      // Anel claro ao redor dos olhos (marca registrada do jumento!)
      const eyeRing = MeshBuilder.CreateSphere(`dnkEyeRing_${idx}_${i}`, { diameter: 0.105, segments: 6 }, this.scene);
      eyeRing.material = this._materials.donkeyPale;
      eyeRing.parent = headPivot;
      eyeRing.scaling = new Vector3(0.45, 0.95, 1.05);
      eyeRing.position = new Vector3(dir * 0.108, 0.42, -0.26);

      const nostril = MeshBuilder.CreateSphere(`dnkNostril_${idx}_${i}`, { diameter: 0.028, segments: 4 }, this.scene);
      nostril.material = this._materials.eyeDark;
      nostril.parent = headPivot;
      nostril.position = new Vector3(dir * 0.048, 0.295, -0.575);
    });

    const eyeL = this._buildExpressiveEye(headPivot, `dnkEyeL_${idx}`, new Vector3(0.118, 0.42, -0.265), 0.036, 1);
    const eyeR = this._buildExpressiveEye(headPivot, `dnkEyeR_${idx}`, new Vector3(-0.118, 0.42, -0.265), 0.036, -1);

    // Orelhas icônicas do jumento com interior claro e pontas escuras
    const earPivotL = new TransformNode(`dnkEarPivL_${idx}`, this.scene);
    earPivotL.parent = headPivot;
    earPivotL.position = new Vector3(0.088, 0.49, -0.14);
    const earL = MeshBuilder.CreateCapsule(`dnkEarL_${idx}`, { radius: 0.048, height: 0.38, tessellation: 7 }, this.scene);
    earL.material = this._materials.donkeyHide;
    earL.parent = earPivotL;
    earL.scaling = new Vector3(0.92, 1.0, 0.62);
    earL.position = new Vector3(0.025, 0.16, 0);
    earL.rotation.z = -0.18;
    const earLIn = MeshBuilder.CreateCapsule(`dnkEarLIn_${idx}`, { radius: 0.028, height: 0.26, tessellation: 5 }, this.scene);
    earLIn.material = this._materials.donkeyPale;
    earLIn.parent = earL;
    earLIn.position = new Vector3(0, -0.01, -0.025);
    const earLTip = MeshBuilder.CreateSphere(`dnkEarLTip_${idx}`, { diameter: 0.075, segments: 5 }, this.scene);
    earLTip.material = this._materials.donkeyDark;
    earLTip.parent = earL;
    earLTip.position = new Vector3(0, 0.16, 0);

    const earPivotR = new TransformNode(`dnkEarPivR_${idx}`, this.scene);
    earPivotR.parent = headPivot;
    earPivotR.position = new Vector3(-0.088, 0.49, -0.14);
    const earR = MeshBuilder.CreateCapsule(`dnkEarR_${idx}`, { radius: 0.048, height: 0.38, tessellation: 7 }, this.scene);
    earR.material = this._materials.donkeyHide;
    earR.parent = earPivotR;
    earR.scaling = new Vector3(0.92, 1.0, 0.62);
    earR.position = new Vector3(-0.025, 0.16, 0);
    earR.rotation.z = 0.18;
    const earRIn = MeshBuilder.CreateCapsule(`dnkEarRIn_${idx}`, { radius: 0.028, height: 0.26, tessellation: 5 }, this.scene);
    earRIn.material = this._materials.donkeyPale;
    earRIn.parent = earR;
    earRIn.position = new Vector3(0, -0.01, -0.025);
    const earRTip = MeshBuilder.CreateSphere(`dnkEarRTip_${idx}`, { diameter: 0.075, segments: 5 }, this.scene);
    earRTip.material = this._materials.donkeyDark;
    earRTip.parent = earR;
    earRTip.position = new Vector3(0, 0.16, 0);

    const tailPivot = new TransformNode(`dnkTailPiv_${idx}`, this.scene);
    tailPivot.parent = bodyPivot;
    tailPivot.position = new Vector3(0, 0.16, 0.66);

    const tail = MeshBuilder.CreateCylinder(`dnkTail_${idx}`, { diameterTop: 0.05, diameterBottom: 0.028, height: 0.52, tessellation: 5 }, this.scene);
    tail.material = this._materials.donkeyDark;
    tail.parent = tailPivot;
    tail.position = new Vector3(0, -0.24, 0.06);
    tail.rotation.x = 0.2;

    const tailTuft = MeshBuilder.CreateSphere(`dnkTailTuft_${idx}`, { diameter: 0.10, segments: 5 }, this.scene);
    tailTuft.material = this._materials.donkeyDark;
    tailTuft.parent = tailPivot;
    tailTuft.scaling = new Vector3(0.85, 1.25, 0.85);
    tailTuft.position = new Vector3(0, -0.50, 0.11);

    this._optimizeAnimalMeshes(root);

    return { node: root, bodyPivot, torso, headPivot, earPivotL, earPivotR, eyeL, eyeR, tailPivot, legs };
  }

  _buildExpressiveEye(parent, name, pos, radius = 0.032, sideDir = 1) {
    const pivot = new TransformNode(`${name}_piv`, this.scene);
    pivot.parent = parent;
    pivot.position = pos;

    const sclera = MeshBuilder.CreateSphere(
      `${name}_sclera`,
      { diameter: radius * 2, segments: 6 },
      this.scene
    );
    sclera.material = this._materials.eyeWhite;
    sclera.parent = pivot;
    sclera.scaling = new Vector3(0.76, 1.0, 0.94);

    const pupil = MeshBuilder.CreateSphere(
      `${name}_pupil`,
      { diameter: radius * 1.18, segments: 5 },
      this.scene
    );
    pupil.material = this._materials.eyeDark;
    pupil.parent = pivot;
    pupil.position = new Vector3(sideDir * radius * 0.34, 0, -radius * 0.32);

    return pivot;
  }

  _optimizeAnimalMeshes(root) {
    for (const mesh of root.getChildMeshes()) {
      mesh.isPickable = false;
    }
  }

  _buildGoat(idx) {
    const root = new TransformNode(`goatObs_${idx}`, this.scene);
    this._addShadow(root, `gtSh_${idx}`, 0.42, 0.68);

    const bodyPivot = new TransformNode(`goatBody_${idx}`, this.scene);
    bodyPivot.parent = root;
    bodyPivot.position = new Vector3(0, 0.56, 0);

    const torso = MeshBuilder.CreateCapsule(`goatTorso_${idx}`, { radius: 0.22, height: 0.88, tessellation: 8 }, this.scene);
    torso.material = this._materials.goatHide;
    torso.parent = bodyPivot;
    torso.rotation.x = Math.PI / 2;

    const legs = {
      fl: this._buildArticulatedLeg(bodyPivot, `gtLegFL_${idx}`, new Vector3(0.12, -0.12, -0.26), this._materials.goatHide, this._materials.hoofDark, 0.22, 0.22, 0.06, 0.042, 0.04, false),
      fr: this._buildArticulatedLeg(bodyPivot, `gtLegFR_${idx}`, new Vector3(-0.12, -0.12, -0.26), this._materials.goatHide, this._materials.hoofDark, 0.22, 0.22, 0.06, 0.042, 0.04, false),
      bl: this._buildArticulatedLeg(bodyPivot, `gtLegBL_${idx}`, new Vector3(0.12, -0.12, 0.26), this._materials.goatCaramel, this._materials.hoofDark, 0.23, 0.22, 0.068, 0.044, 0.04, true),
      br: this._buildArticulatedLeg(bodyPivot, `gtLegBR_${idx}`, new Vector3(-0.12, -0.12, 0.26), this._materials.goatCaramel, this._materials.hoofDark, 0.23, 0.22, 0.068, 0.044, 0.04, true),
    };

    const headPivot = new TransformNode(`goatHead_${idx}`, this.scene);
    headPivot.parent = bodyPivot;
    headPivot.position = new Vector3(0, 0.12, -0.38);

    const neck = MeshBuilder.CreateCylinder(`goatNeck_${idx}`, { diameterTop: 0.17, diameterBottom: 0.22, height: 0.34, tessellation: 7 }, this.scene);
    neck.material = this._materials.goatCaramel;
    neck.parent = headPivot;
    neck.rotation.x = 0.45;
    neck.position = new Vector3(0, 0.12, -0.04);

    // Crânio arredondado + focinho suave mantendo a silhueta original da cabra
    const head = MeshBuilder.CreateSphere(`goatSkull_${idx}`, { diameter: 0.24, segments: 7 }, this.scene);
    head.material = this._materials.goatHide;
    head.parent = headPivot;
    head.scaling = new Vector3(0.84, 0.86, 1.15);
    head.rotation.x = -0.18;
    head.position = new Vector3(0, 0.27, -0.13);

    const muzzle = MeshBuilder.CreateSphere(`goatMuzzle_${idx}`, { diameter: 0.15, segments: 6 }, this.scene);
    muzzle.material = this._materials.goatMuzzle;
    muzzle.parent = headPivot;
    muzzle.scaling = new Vector3(0.92, 0.78, 1.18);
    muzzle.position = new Vector3(0, 0.22, -0.25);

    [-1, 1].forEach((dir, i) => {
      const nostril = MeshBuilder.CreateSphere(`gtNostril_${idx}_${i}`, { diameter: 0.022, segments: 4 }, this.scene);
      nostril.material = this._materials.eyeDark;
      nostril.parent = headPivot;
      nostril.position = new Vector3(dir * 0.032, 0.23, -0.335);
    });

    // Cavanhaque característico do bode + chifres curvados para trás
    const beard = MeshBuilder.CreateCylinder(`goatBeard_${idx}`, { diameterTop: 0.07, diameterBottom: 0.015, height: 0.16, tessellation: 5 }, this.scene);
    beard.material = this._materials.goatCaramel;
    beard.parent = headPivot;
    beard.position = new Vector3(0, 0.12, -0.24);

    [-1, 1].forEach((dir, i) => {
      const horn = MeshBuilder.CreateCylinder(`goatHorn_${idx}_${i}`, { diameterTop: 0.015, diameterBottom: 0.05, height: 0.32, tessellation: 6 }, this.scene);
      horn.material = this._materials.horn;
      horn.parent = headPivot;
      horn.position = new Vector3(dir * 0.08, 0.40, -0.04);
      horn.rotation.x = -0.65;
      horn.rotation.z = dir * -0.18;
    });

    // Olhos expressivos com esclera, pupila e suporte a piscada/susto
    const eyeL = this._buildExpressiveEye(headPivot, `gtEyeL_${idx}`, new Vector3(0.086, 0.295, -0.185), 0.031, 1);
    const eyeR = this._buildExpressiveEye(headPivot, `gtEyeR_${idx}`, new Vector3(-0.086, 0.295, -0.185), 0.031, -1);

    // Orelhas independentes com pivô na raiz da cabeça
    const earPivotL = new TransformNode(`gtEarPivL_${idx}`, this.scene);
    earPivotL.parent = headPivot;
    earPivotL.position = new Vector3(0.095, 0.315, -0.085);
    const earMeshL = MeshBuilder.CreateCapsule(`gtEarL_${idx}`, { radius: 0.032, height: 0.165, tessellation: 6 }, this.scene);
    earMeshL.material = this._materials.goatCaramel;
    earMeshL.parent = earPivotL;
    earMeshL.scaling = new Vector3(0.85, 1.0, 0.52);
    earMeshL.rotation.z = -1.18;
    earMeshL.position = new Vector3(0.072, -0.018, 0);

    const earPivotR = new TransformNode(`gtEarPivR_${idx}`, this.scene);
    earPivotR.parent = headPivot;
    earPivotR.position = new Vector3(-0.095, 0.315, -0.085);
    const earMeshR = MeshBuilder.CreateCapsule(`gtEarR_${idx}`, { radius: 0.032, height: 0.165, tessellation: 6 }, this.scene);
    earMeshR.material = this._materials.goatCaramel;
    earMeshR.parent = earPivotR;
    earMeshR.scaling = new Vector3(0.85, 1.0, 0.52);
    earMeshR.rotation.z = 1.18;
    earMeshR.position = new Vector3(-0.072, -0.018, 0);

    // Cauda articulada com pivô na base
    const tailPivot = new TransformNode(`goatTailPiv_${idx}`, this.scene);
    tailPivot.parent = bodyPivot;
    tailPivot.position = new Vector3(0, 0.14, 0.41);

    const tail = MeshBuilder.CreateCapsule(`goatTail_${idx}`, { radius: 0.035, height: 0.16, tessellation: 5 }, this.scene);
    tail.material = this._materials.goatCaramel;
    tail.parent = tailPivot;
    tail.position = new Vector3(0, 0.04, 0.035);
    tail.rotation.x = -0.65;

    this._optimizeAnimalMeshes(root);

    return { node: root, bodyPivot, torso, headPivot, tailPivot, earPivotL, earPivotR, eyeL, eyeR, legs };
  }

  _buildPorteira(idx) {
    const root = new TransformNode(`porteiraObs_${idx}`, this.scene);
    this._addShadow(root, `portSh_${idx}`, 1.05, 0.35);

    [-0.92, 0.92].forEach((x, i) => {
      this._addGroundMound(root, `portBase_${idx}_${i}`, x, 0, 0.24, 0.24, 0.08);
      const post = MeshBuilder.CreateCylinder(
        `portPost_${idx}_${i}`,
        { diameterTop: 0.18, diameterBottom: 0.23, height: 2.34, tessellation: 6 },
        this.scene
      );
      post.material = this._materials.woodDark;
      post.parent = root;
      post.position = new Vector3(x, 1.17, 0);
    });

    [1.56, 2.02].forEach((yPos, i) => {
      const beam = MeshBuilder.CreateCylinder(
        `portBeam_${idx}_${i}`,
        { diameter: 0.16, height: 2.05, tessellation: 6 },
        this.scene
      );
      beam.material = i === 0 ? this._materials.wood : this._materials.woodDark;
      beam.parent = root;
      beam.rotation.z = Math.PI / 2;
      beam.position = new Vector3(0, yPos, 0);
    });

    this._optimizeAnimalMeshes(root);
    return { node: root };
  }

  _buildBranch(idx) {
    const root = new TransformNode(`branchObs_${idx}`, this.scene);
    this._addShadow(root, `brSh_${idx}`, 1.12, 0.45);

    [-0.95, 0.95].forEach((x, i) => {
      this._addGroundMound(root, `brBase_${idx}_${i}`, x, 0, 0.28, 0.26, 0.09);
      const fork = MeshBuilder.CreateCylinder(
        `brSupport_${idx}_${i}`,
        { diameterTop: 0.18, diameterBottom: 0.26, height: 1.58, tessellation: 6 },
        this.scene
      );
      fork.material = this._materials.woodDark;
      fork.parent = root;
      fork.position = new Vector3(x, 0.79, 0);
      fork.rotation.z = i === 0 ? -0.14 : 0.14;
    });

    const limb = MeshBuilder.CreateCapsule(
      `brLimb_${idx}`,
      { radius: 0.22, height: 2.35, tessellation: 7 },
      this.scene
    );
    limb.material = this._materials.wood;
    limb.parent = root;
    limb.rotation.z = Math.PI / 2 + 0.05;
    limb.position = new Vector3(0, 1.60, 0);

    const foliagePivot = new TransformNode(`brFolPiv_${idx}`, this.scene);
    foliagePivot.parent = root;
    foliagePivot.position = new Vector3(0, 1.72, 0);

    [-0.45, 0.15, 0.55].forEach((lx, i) => {
      const bush = MeshBuilder.CreateSphere(
        `brLeaf_${idx}_${i}`,
        { diameter: 0.92 - i * 0.08, segments: 5 },
        this.scene
      );
      bush.material = i === 1 ? this._materials.leafLight : this._materials.leaf;
      bush.parent = foliagePivot;
      bush.scaling = new Vector3(1.1, 0.55, 0.95);
      bush.position = new Vector3(lx, 0.14 + (i % 2) * 0.14, (i - 1) * 0.12);
    });

    this._optimizeAnimalMeshes(root);
    return { node: root, foliagePivot };
  }

  _buildCarcaraSwoop(idx) {
    const root = new TransformNode(`carcaraObs_${idx}`, this.scene);
    const groundShadow = this._addShadow(root, `ccSh_${idx}`, 0.85, 0.55);

    const birdPivot = new TransformNode(`carcaraPivot_${idx}`, this.scene);
    birdPivot.parent = root;
    birdPivot.position = new Vector3(0, 2.35, 0);

    // Corpo estilizado de rapina + peito claro
    const body = MeshBuilder.CreateCapsule(`ccBody_${idx}`, { radius: 0.17, height: 0.78, tessellation: 8 }, this.scene);
    body.material = this._materials.carcaraBrown;
    body.parent = birdPivot;
    body.rotation.x = Math.PI / 2;

    const chest = MeshBuilder.CreateSphere(`ccChest_${idx}`, { diameter: 0.34, segments: 7 }, this.scene);
    chest.material = this._materials.carcaraWhite;
    chest.parent = birdPivot;
    chest.position = new Vector3(0, -0.04, -0.22);

    // Cabeça articulada para escanear o ambiente e focar no alvo
    const headPivot = new TransformNode(`ccHeadPiv_${idx}`, this.scene);
    headPivot.parent = birdPivot;
    headPivot.position = new Vector3(0, 0.08, -0.38);

    const head = MeshBuilder.CreateSphere(`ccHead_${idx}`, { diameter: 0.22, segments: 7 }, this.scene);
    head.material = this._materials.carcaraWhite;
    head.parent = headPivot;

    // Topete escuro + cera vermelha arredondada + olhos expressivos + bico adunco
    const crest = MeshBuilder.CreateSphere(`ccCrest_${idx}`, { diameter: 0.18, segments: 6 }, this.scene);
    crest.material = this._materials.carcaraCap;
    crest.parent = headPivot;
    crest.scaling = new Vector3(0.84, 0.52, 1.35);
    crest.position = new Vector3(0, 0.08, 0.02);
    crest.rotation.x = 0.22;

    const face = MeshBuilder.CreateSphere(`ccFace_${idx}`, { diameter: 0.15, segments: 6 }, this.scene);
    face.material = this._materials.carcaraFace;
    face.parent = headPivot;
    face.scaling = new Vector3(0.95, 0.74, 0.95);
    face.position = new Vector3(0, -0.01, -0.10);

    const eyeL = this._buildExpressiveEye(headPivot, `ccEyeL_${idx}`, new Vector3(0.078, 0.022, -0.075), 0.026, 1);
    const eyeR = this._buildExpressiveEye(headPivot, `ccEyeR_${idx}`, new Vector3(-0.078, 0.022, -0.075), 0.026, -1);

    // Bico adunco de ave de rapina em 2 segmentos + topete arrepiado em 2 camadas
    const beakBase = MeshBuilder.CreateCylinder(`ccBeak_${idx}`, { diameterTop: 0.042, diameterBottom: 0.092, height: 0.12, tessellation: 6 }, this.scene);
    beakBase.material = this._materials.carcaraBeak;
    beakBase.parent = headPivot;
    beakBase.rotation.x = -Math.PI / 2 - 0.22;
    beakBase.position = new Vector3(0, -0.03, -0.17);

    const beakHook = MeshBuilder.CreateCylinder(`ccBeakHook_${idx}`, { diameterTop: 0.008, diameterBottom: 0.042, height: 0.09, tessellation: 5 }, this.scene);
    beakHook.material = this._materials.carcaraBeak;
    beakHook.parent = headPivot;
    beakHook.rotation.x = -Math.PI / 2 - 0.78;
    beakHook.position = new Vector3(0, -0.065, -0.24);

    // Cauda articulada em leque com faixa terminal escura típica do Carcará
    const tailPivot = new TransformNode(`ccTailPiv_${idx}`, this.scene);
    tailPivot.parent = birdPivot;
    tailPivot.position = new Vector3(0, 0.03, 0.34);

    const tail = MeshBuilder.CreateCylinder(`ccTail_${idx}`, { diameterTop: 0.12, diameterBottom: 0.44, height: 0.42, tessellation: 7 }, this.scene);
    tail.material = this._materials.carcaraWhite;
    tail.parent = tailPivot;
    tail.rotation.x = -Math.PI / 2 + 0.12;
    tail.position = new Vector3(0, 0.01, 0.16);

    const tailBand = MeshBuilder.CreateBox(`ccTailBand_${idx}`, { width: 0.42, height: 0.032, depth: 0.11 }, this.scene);
    tailBand.material = this._materials.carcaraCap;
    tailBand.parent = tailPivot;
    tailBand.position = new Vector3(0, 0.03, 0.34);

    // Garras retraídas (estendem levemente no rasante)
    const talonPivot = new TransformNode(`ccTalonPiv_${idx}`, this.scene);
    talonPivot.parent = birdPivot;
    talonPivot.position = new Vector3(0, -0.13, 0.08);
    [-0.075, 0.075].forEach((tx, i) => {
      const leg = MeshBuilder.CreateCylinder(`ccLeg_${idx}_${i}`, { diameter: 0.042, height: 0.16, tessellation: 5 }, this.scene);
      leg.material = this._materials.carcaraBeak;
      leg.parent = talonPivot;
      leg.position = new Vector3(tx, -0.05, 0.02);
      leg.rotation.x = 0.55;
    });

    // Asas bi-articuladas (ombro -> ponta primária) para bater e planar realista de ave de rapina
    const innerWingL = new TransformNode(`ccInWL_${idx}`, this.scene);
    innerWingL.parent = birdPivot;
    innerWingL.position = new Vector3(-0.14, 0.06, -0.05);
    const inMeshL = MeshBuilder.CreateSphere(`ccInML_${idx}`, { diameter: 0.58, segments: 6 }, this.scene);
    inMeshL.material = this._materials.carcaraBrown;
    inMeshL.parent = innerWingL;
    inMeshL.scaling = new Vector3(1.04, 0.12, 0.68);
    inMeshL.position = new Vector3(-0.28, 0, 0.04);

    const outerWingL = new TransformNode(`ccOutWL_${idx}`, this.scene);
    outerWingL.parent = innerWingL;
    outerWingL.position = new Vector3(-0.54, 0, 0.04);
    const outMeshL = MeshBuilder.CreateSphere(`ccOutML_${idx}`, { diameter: 0.54, segments: 7 }, this.scene);
    outMeshL.material = this._materials.carcaraCap;
    outMeshL.parent = outerWingL;
    outMeshL.scaling = new Vector3(1.06, 0.09, 0.50);
    outMeshL.position = new Vector3(-0.25, 0, 0.08);
    outMeshL.rotation.y = 0.22;
    // Penas primárias abertas na ponta da asa ("dedos" de ave de rapina)
    [-0.08, 0.02, 0.12].forEach((fz, fi) => {
      const feather = MeshBuilder.CreateBox(`ccPrimL_${idx}_${fi}`, { width: 0.24, height: 0.016, depth: 0.045 }, this.scene);
      feather.material = this._materials.carcaraCap;
      feather.parent = outerWingL;
      feather.position = new Vector3(-0.54, 0, 0.08 + fz);
      feather.rotation.y = 0.18 + fi * 0.14;
    });

    const innerWingR = new TransformNode(`ccInWR_${idx}`, this.scene);
    innerWingR.parent = birdPivot;
    innerWingR.position = new Vector3(0.14, 0.06, -0.05);
    const inMeshR = MeshBuilder.CreateSphere(`ccInMR_${idx}`, { diameter: 0.58, segments: 6 }, this.scene);
    inMeshR.material = this._materials.carcaraBrown;
    inMeshR.parent = innerWingR;
    inMeshR.scaling = new Vector3(1.04, 0.12, 0.68);
    inMeshR.position = new Vector3(0.28, 0, 0.04);

    const outerWingR = new TransformNode(`ccOutWR_${idx}`, this.scene);
    outerWingR.parent = innerWingR;
    outerWingR.position = new Vector3(0.54, 0, 0.04);
    const outMeshR = MeshBuilder.CreateSphere(`ccOutMR_${idx}`, { diameter: 0.54, segments: 7 }, this.scene);
    outMeshR.material = this._materials.carcaraCap;
    outMeshR.parent = outerWingR;
    outMeshR.scaling = new Vector3(1.06, 0.09, 0.50);
    outMeshR.position = new Vector3(0.25, 0, 0.08);
    outMeshR.rotation.y = -0.22;
    [-0.08, 0.02, 0.12].forEach((fz, fi) => {
      const feather = MeshBuilder.CreateBox(`ccPrimR_${idx}_${fi}`, { width: 0.24, height: 0.016, depth: 0.045 }, this.scene);
      feather.material = this._materials.carcaraCap;
      feather.parent = outerWingR;
      feather.position = new Vector3(0.54, 0, 0.08 + fz);
      feather.rotation.y = -0.18 - fi * 0.14;
    });

    this._optimizeAnimalMeshes(root);

    return {
      node: root,
      birdPivot,
      headPivot,
      tailPivot,
      talonPivot,
      eyeL,
      eyeR,
      groundShadow,
      innerWingL,
      outerWingL,
      innerWingR,
      outerWingR,
    };
  }

  _createCoinMaterials() {
    const edgeMat = new PBRMaterial('coinGoldEdgeMat', this.scene);
    edgeMat.albedoColor = Color3.FromHexString('#f0b01a').toLinearSpace();
    edgeMat.metallic = 0.82;
    edgeMat.roughness = 0.28;
    edgeMat.emissiveColor = new Color3(0.18, 0.11, 0.01);
    this._coinEdgeMat = edgeMat;

    this._coinFaceMats = {};
    this._coinSparkMats = {};
    for (const [key, spec] of Object.entries(COIN_TIERS)) {
      const tex = this._buildCoinFaceTexture(spec);
      const mat = new PBRMaterial(`coinFaceMat_${key}`, this.scene);
      mat.albedoTexture = tex;
      mat.metallic = key === 'gold' ? 0.52 : 0.36;
      mat.roughness = key === 'gold' ? 0.28 : 0.30;
      mat.emissiveTexture = tex;
      mat.emissiveColor = new Color3(spec.glow[0], spec.glow[1], spec.glow[2]);
      mat.emissiveIntensity = key === 'gold' ? 0.38 : 0.48;
      this._coinFaceMats[key] = mat;

      const spMat = new StandardMaterial(`coinSparkMat_${key}`, this.scene);
      spMat.diffuseColor = new Color3(spec.spark[0], spec.spark[1], spec.spark[2]);
      spMat.emissiveColor = new Color3(spec.spark[0] * 0.92, spec.spark[1] * 0.86, spec.spark[2] * 0.82);
      spMat.specularColor = Color3.Black();
      this._coinSparkMats[key] = spMat;
    }
  }

  _buildCoinFaceTexture(spec) {
    const size = 256;
    const cx = size / 2;
    const cy = size / 2;
    const tex = new DynamicTexture(`coinTex_${spec.key}`, { width: size, height: size }, this.scene, true);
    const ctx = tex.getContext();
    if (!ctx || typeof ctx.createRadialGradient !== 'function' || typeof ctx.arc !== 'function') {
      tex.update();
      return tex;
    }

    ctx.clearRect(0, 0, size, size);

    // Base dourada circular com relevo metálico
    const rimGrad = ctx.createRadialGradient(cx - 28, cy - 34, 18, cx, cy, 126);
    rimGrad.addColorStop(0.0, '#fff27a');
    rimGrad.addColorStop(0.55, '#f6b818');
    rimGrad.addColorStop(0.85, '#ce7c08');
    rimGrad.addColorStop(1.0, '#965100');
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 126, 0, Math.PI * 2);
    ctx.fill();

    // Borda externa com grega geométrica (como nos medalhões coloridos de referência!)
    if (spec.key !== 'gold' && typeof ctx.translate === 'function' && typeof ctx.rotate === 'function') {
      ctx.strokeStyle = '#ffdf4d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 120, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#9a5400';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 94, 0, Math.PI * 2);
      ctx.stroke();

      const tiles = 16;
      ctx.strokeStyle = '#a35400';
      ctx.lineWidth = 3;
      for (let i = 0; i < tiles; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((i / tiles) * Math.PI * 2);
        ctx.beginPath();
        ctx.moveTo(-12, -112);
        ctx.lineTo(12, -112);
        ctx.lineTo(12, -98);
        ctx.lineTo(-4, -98);
        ctx.lineTo(-4, -106);
        ctx.lineTo(4, -106);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Poço interno dourado brilhante
    const innerR = spec.key === 'gold' ? 102 : 91;
    const innerGrad = ctx.createRadialGradient(cx - 24, cy - 26, 8, cx, cy, innerR);
    innerGrad.addColorStop(0.0, '#fff06e');
    innerGrad.addColorStop(0.58, '#f4ae12');
    innerGrad.addColorStop(1.0, '#c87006');
    ctx.fillStyle = innerGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.fill();

    // Brilho sutil na borda interna
    ctx.strokeStyle = '#fff59c';
    ctx.lineWidth = spec.key === 'gold' ? 6 : 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR - 2, 0, Math.PI * 2);
    ctx.stroke();

    const [cHi, cMid, cDark, cDeep] = spec.gemColors;
    const drawFacet = (pts, fill) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };

    if (spec.shape === 'star') {
      // Estrela 3D facetada dourada (igual à moeda de referência!)
      const outerR = 72;
      const innerStarR = 31;
      for (let i = 0; i < 5; i++) {
        const aOut = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        const aL = aOut - Math.PI / 5;
        const aR = aOut + Math.PI / 5;
        const pOut = [cx + Math.cos(aOut) * outerR, cy + Math.sin(aOut) * outerR];
        const pL = [cx + Math.cos(aL) * innerStarR, cy + Math.sin(aL) * innerStarR];
        const pR = [cx + Math.cos(aR) * innerStarR, cy + Math.sin(aR) * innerStarR];
        drawFacet([[cx, cy], pL, pOut], i % 2 === 0 ? cHi : '#ffe954');
        drawFacet([[cx, cy], pOut, pR], i % 2 === 0 ? cMid : cDark);
      }
      ctx.strokeStyle = '#a86400';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? outerR : innerStarR;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    } else if (spec.shape === 'diamond') {
      // Esmeralda verde lapidada (losango)
      const top = [cx, cy - 62];
      const right = [cx + 50, cy];
      const bot = [cx, cy + 62];
      const left = [cx - 50, cy];
      const iTop = [cx, cy - 42];
      const iRight = [cx + 33, cy];
      const iBot = [cx, cy + 42];
      const iLeft = [cx - 33, cy];
      drawFacet([top, right, iRight, iTop], cHi);
      drawFacet([right, bot, iBot, iRight], cDark);
      drawFacet([bot, left, iLeft, iBot], cDeep);
      drawFacet([left, top, iTop, iLeft], cMid);
      drawFacet([iTop, iRight, iBot, iLeft], cMid);
      drawFacet([iTop, iRight, [cx, cy]], cHi);
      ctx.strokeStyle = 'rgba(255,255,255,0.68)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(iTop[0], iTop[1]); ctx.lineTo(iRight[0], iRight[1]);
      ctx.lineTo(iBot[0], iBot[1]); ctx.lineTo(iLeft[0], iLeft[1]);
      ctx.closePath(); ctx.stroke();
    } else if (spec.shape === 'heart') {
      // Rubi vermelho em formato de coração facetado
      const drawHeart = (scale, dx = 0, dy = 0) => {
        ctx.beginPath();
        ctx.moveTo(cx + dx, cy + 56 * scale + dy);
        ctx.lineTo(cx - 54 * scale + dx, cy + 2 * scale + dy);
        ctx.lineTo(cx - 52 * scale + dx, cy - 28 * scale + dy);
        ctx.lineTo(cx - 24 * scale + dx, cy - 48 * scale + dy);
        ctx.lineTo(cx + dx, cy - 28 * scale + dy);
        ctx.lineTo(cx + 24 * scale + dx, cy - 48 * scale + dy);
        ctx.lineTo(cx + 52 * scale + dx, cy - 28 * scale + dy);
        ctx.lineTo(cx + 54 * scale + dx, cy + 2 * scale + dy);
        ctx.closePath();
      };
      drawHeart(1.0);
      ctx.fillStyle = cDeep;
      ctx.fill();
      ctx.strokeStyle = '#ff9aa0';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      drawHeart(0.84, 0, 2);
      ctx.fillStyle = cMid;
      ctx.fill();
      drawFacet([[cx - 24, cy - 44], [cx, cy - 25], [cx, cy + 6], [cx - 46, cy - 2]], cHi);
      drawFacet([[cx + 24, cy - 44], [cx + 46, cy - 2], [cx, cy + 6], [cx, cy - 25]], cDark);
      drawFacet([[cx - 46, cy - 2], [cx, cy + 6], [cx, cy + 52]], cDark);
      drawFacet([[cx + 46, cy - 2], [cx, cy + 52], [cx, cy + 6]], cDeep);
    } else if (spec.shape === 'spade') {
      // Safira azul (espadas facetada)
      drawFacet([[cx, cy - 60], [cx + 48, cy + 6], [cx, cy + 16], [cx - 48, cy + 6]], cMid);
      drawFacet([[cx, cy - 60], [cx, cy + 16], [cx - 48, cy + 6]], cHi);
      drawFacet([[cx, cy - 60], [cx + 48, cy + 6], [cx, cy + 16]], cDark);
      drawFacet([[cx - 48, cy + 6], [cx - 26, cy + 32], [cx, cy + 16]], cDark);
      drawFacet([[cx + 48, cy + 6], [cx, cy + 16], [cx + 26, cy + 32]], cDeep);
      drawFacet([[cx, cy + 12], [cx + 18, cy + 56], [cx - 18, cy + 56]], cDeep);
      drawFacet([[cx, cy + 12], [cx, cy + 56], [cx - 18, cy + 56]], cMid);
      ctx.strokeStyle = 'rgba(210,245,255,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 58); ctx.lineTo(cx + 46, cy + 6);
      ctx.lineTo(cx + 26, cy + 30); ctx.lineTo(cx, cy + 14);
      ctx.lineTo(cx - 26, cy + 30); ctx.lineTo(cx - 46, cy + 6);
      ctx.closePath(); ctx.stroke();
    } else {
      // Ametista roxa (paus facetado em 3 losangos + haste)
      const drawGemLob = (lx, ly, r) => {
        drawFacet([[lx, ly - r], [lx + r * 0.9, ly], [lx, ly]], cHi);
        drawFacet([[lx, ly - r], [lx, ly], [lx - r * 0.9, ly]], cMid);
        drawFacet([[lx + r * 0.9, ly], [lx, ly + r], [lx, ly]], cDark);
        drawFacet([[lx - r * 0.9, ly], [lx, ly], [lx, ly + r]], cDeep);
        ctx.strokeStyle = 'rgba(255,220,255,0.65)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(lx, ly - r); ctx.lineTo(lx + r * 0.9, ly);
        ctx.lineTo(lx, ly + r); ctx.lineTo(lx - r * 0.9, ly);
        ctx.closePath(); ctx.stroke();
      };
      drawGemLob(cx, cy - 28, 30);
      drawGemLob(cx - 29, cy + 8, 27);
      drawGemLob(cx + 29, cy + 8, 27);
      drawFacet([[cx, cy + 14], [cx + 16, cy + 56], [cx - 16, cy + 56]], cDeep);
      drawFacet([[cx, cy + 14], [cx, cy + 56], [cx - 16, cy + 56]], cMid);
    }

    // Estrela de brilho branca crisp no canto superior (dá vida e cara de moeda preciosa!)
    const sx = spec.key === 'gold' ? cx + 52 : cx - 44;
    const sy = spec.key === 'gold' ? cy - 48 : cy - 44;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? 22 : 6;
      const px = sx + Math.cos(a) * r;
      const py = sy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    tex.update();
    return tex;
  }

  _setCoinTier(coin, tierKey) {
    const spec = COIN_TIERS[tierKey] || COIN_TIERS.gold;
    coin.tier = spec.key;
    coin.value = spec.value;
    coin.baseScale = spec.scale;
    const faceMat = this._coinFaceMats[spec.key];
    if (faceMat) {
      if (coin.faceFront) coin.faceFront.material = faceMat;
      if (coin.faceBack) coin.faceBack.material = faceMat;
    }
    coin.node.scaling.setAll(spec.scale);
  }

  _pickCoinTier(distanceMeters = 0) {
    // 78% moedas douradas simples + 22% coloridas (mais escassas e valiosas)
    const r = Math.random();
    if (r < 0.78) return 'gold';
    const rareBoost = distanceMeters > 800 ? 0.03 : 0;
    if (r < 0.87 - rareBoost) return 'blue';
    if (r < 0.93 - rareBoost * 0.5) return 'green';
    if (r < 0.97) return 'purple';
    return 'red';
  }

  _spawnCoinTrail(laneIdx, startZ, arcHeight = 0.85, count = 4, gapZ = 2.4, distanceMeters = 0, options = null) {
    const forceFull = Boolean(options?.forceFull);
    if (!forceFull && Math.random() < 0.28) return;
    const actualCount = forceFull ? count : Math.max(2, Math.min(3, Math.round(count * 0.48)));
    const spacedGapZ = forceFull ? gapZ : Math.max(2.65, gapZ * 1.35);
    const forcedTier = options?.tier || null;
    let coloredCount = 0;
    for (let i = 0; i < actualCount; i++) {
      const freeCoin = this.coins.find((c) => !c.active);
      if (!freeCoin) break;
      freeCoin.active = true;
      freeCoin.flyingToBag = false;
      freeCoin.bagFlightT = 0;
      freeCoin.bagTrailTimer = 0;
      let tierKey = forcedTier || this._pickCoinTier(distanceMeters);
      // Reduz quantidade na pista mantendo recompensas claras com gemas coloridas nítidas
      if (!forcedTier && coloredCount === 0 && (i === Math.floor(actualCount / 2) || Math.random() < 0.35)) {
        const colors = ['blue', 'green', 'purple', 'red'];
        tierKey = colors[Math.floor(Math.random() * colors.length)];
      }
      if (tierKey !== 'gold') coloredCount++;
      this._setCoinTier(freeCoin, tierKey);
      const yPos = Array.isArray(arcHeight) ? (arcHeight[Math.min(i, arcHeight.length - 1)] ?? 0.85) : arcHeight;
      freeCoin.baseY = yPos;
      freeCoin.node.position.set(this.lanes[laneIdx], yPos, startZ + i * spacedGapZ);
      freeCoin.node.rotation.setAll(0);
      freeCoin.node.setEnabled(true);
    }
  }

  _spawnPowerupByType(type, laneIdx, zPos, fruitVariant = null) {
    const item = this.powerups.find((p) => !p.active && p.type === type);
    if (!item) return false;
    if (type === 'fruit') {
      this._setFruitVariant(item, fruitVariant || this._pickNextFruit());
    } else if (type === 'water') {
      this._waterSpawnedInRun = true;
    }
    item.active = true;
    item.flyingToBag = false;
    item.bagFlightT = 0;
    item.baseY = type === 'fruit' || type === 'acaraje' ? 0.98 : 1.06;
    item.node.position.set(this.lanes[laneIdx], item.baseY, zPos);
    item.node.scaling.setAll(1);
    item.node.setEnabled(true);
    return true;
  }

  _spawnTutorialEvent(event, distanceMeters) {
    const zPos = Math.max(18, event.reachDist - distanceMeters);
    if (Array.isArray(event.obstacles)) {
      for (const spec of event.obstacles) {
        this._activateObstacle(spec.type, spec.lane, zPos, 1, null, false, false);
      }
    }
    if (Array.isArray(event.powerups)) {
      for (const puSpec of event.powerups) {
        this._spawnPowerupByType(puSpec.type, puSpec.lane, zPos + (puSpec.offsetZ || 0));
      }
    }
    if (event.coins) {
      const c = event.coins;
      this._spawnCoinTrail(
        c.lane,
        zPos + (c.offsetZ || 0),
        c.arcHeight ?? 0.85,
        c.count ?? 4,
        c.gapZ ?? 2.0,
        distanceMeters,
        { forceFull: true, tier: c.tier || 'gold' }
      );
    }
  }

  _acquireSpark() {
    const len = this.coinSparks.length;
    for (let i = 0; i < len; i++) {
      const idx = (this._sparkCursor + i) % len;
      if (!this.coinSparks[idx].active) {
        this._sparkCursor = (idx + 1) % len;
        return this.coinSparks[idx];
      }
    }
    return null;
  }

  _acquireDust() {
    const len = this.dustPuffs.length;
    for (let i = 0; i < len; i++) {
      const idx = (this._dustCursor + i) % len;
      if (!this.dustPuffs[idx].active) {
        this._dustCursor = (idx + 1) % len;
        return this.dustPuffs[idx];
      }
    }
    return null;
  }

  emitShieldBurst(pos) {
    for (let i = 0; i < 12; i++) {
      const spark = this._acquireSpark();
      if (!spark) break;
      const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.25;
      spark.active = true;
      spark.life = 0;
      spark.mesh.position.set(pos.x, pos.y + 0.9, pos.z + 0.3);
      spark.mesh.scaling.setAll(1.35);
      spark.mesh.setEnabled(true);
      spark.vel.set(
        Math.cos(ang) * (3.6 + Math.random() * 1.8),
        2.0 + Math.random() * 2.8,
        Math.sin(ang) * (3.2 + Math.random() * 1.6)
      );
    }
  }

  emitCartSmashBurst(pos) {
    for (let i = 0; i < 14; i++) {
      const spark = this._acquireSpark();
      if (!spark) break;
      const ang = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
      spark.active = true;
      spark.life = 0;
      spark.mesh.material = i % 2 === 0 ? this._materials.puDendeFlame : this._materials.coin;
      spark.mesh.position.set(pos.x, pos.y + 0.75, pos.z + 0.25);
      spark.mesh.scaling.setAll(1.55);
      spark.mesh.setEnabled(true);
      spark.vel.set(
        Math.cos(ang) * (4.8 + Math.random() * 2.6),
        3.0 + Math.random() * 3.4,
        Math.sin(ang) * (4.2 + Math.random() * 2.2) + 3.5
      );
    }
    for (let i = 0; i < 6; i++) {
      const dust = this._acquireDust();
      if (!dust) break;
      dust.active = true;
      dust.life = 0;
      dust.mesh.position.set(pos.x + (Math.random() - 0.5) * 1.1, pos.y + 0.45, pos.z + 0.2);
      dust.mesh.scaling.setAll(1.45);
      dust.mesh.setEnabled(true);
      dust.vel.set((Math.random() - 0.5) * 4.5, 1.8 + Math.random() * 2.2, 2.5 + Math.random() * 3.0);
    }
  }

  spawnTestCart(laneIdx = 1, zPos = 24) {
    const existing = this.powerups.find((p) => p.active && p.type === 'cart');
    if (existing) {
      existing.node.position.set(this.lanes[laneIdx], existing.baseY || 1.06, zPos);
      return true;
    }
    return this._spawnPowerupByType('cart', laneIdx, zPos);
  }

  spawnTestAnimal(type = 'jararaca', laneIdx = 1, zPos = 18) {
    for (const obs of this.obstacles) {
      if (obs.active) {
        obs.active = false;
        obs.smashed = false;
        this._stopGlbAnim(obs);
        obs.node.setEnabled(false);
      }
    }
    return this._activateObstacle(type, Math.max(0, Math.min(2, laneIdx)), zPos, 1, null, false, false);
  }

  _trySpawnFruit(laneIdx, zPos) {
    const acarajeFree = this.powerups.find((p) => !p.active && p.type === 'acaraje');
    const fruitFree = this.powerups.find((p) => !p.active && p.type === 'fruit');
    // Frutas do Sertão (15 espécies) disponíveis desde a Fase 1 (0m+), porém raras e alternando com Acarajé
    const pickAcaraje = acarajeFree && (!fruitFree || Math.random() < 0.24);
    const chosen = pickAcaraje ? acarajeFree : fruitFree;
    if (!chosen) return false;
    if (chosen.type === 'fruit') {
      this._setFruitVariant(chosen, this._pickNextFruit());
    }
    chosen.active = true;
    chosen.flyingToBag = false;
    chosen.bagFlightT = 0;
    chosen.baseY = 0.98;
    chosen.node.position.set(this.lanes[laneIdx], chosen.baseY, zPos);
    chosen.node.scaling.setAll(1);
    chosen.node.setEnabled(true);
    this._distSinceFruit = 0;
    this._nextFruitGap = 250 + Math.random() * 220;
    return true;
  }

  _trySpawnPowerup(laneIdx, zPos, distanceMeters = 0) {
    const phaseIdx = this._currentPhaseIndex || 0;
    const rareTypes = new Set(['dende', 'cart', 'dog', 'magnet', 'doubleJump', 'water']);

    // Itens raros: Carroça Lendária (ultra-rara, máx 1 por corrida), Água (máx 1), Azeite de Dendê, Boca-preta, Ímã e Foguete
    let chosen = null;

    const cartFree = this.powerups.find((p) => !p.active && p.type === 'cart');
    if (
      cartFree &&
      !this._cartSpawnedInRun &&
      (phaseIdx >= 1 || distanceMeters >= 650) &&
      Math.random() < 0.055
    ) {
      chosen = cartFree;
      this._cartSpawnedInRun = true;
    }

    const waterFree = this.powerups.find((p) => !p.active && p.type === 'water');
    if (
      !chosen &&
      waterFree &&
      this._allowWaterInRun &&
      !this._waterSpawnedInRun &&
      distanceMeters >= 120 &&
      Math.random() < 0.44
    ) {
      chosen = waterFree;
      this._waterSpawnedInRun = true;
    }

    if (!chosen) {
      const dendeFree = this.powerups.find((p) => !p.active && p.type === 'dende');
      if (dendeFree && (phaseIdx >= 2 || distanceMeters >= 1400) && Math.random() < 0.10) {
        chosen = dendeFree;
        this._dendeSpawnedInRun = true;
      }
    }

    if (!chosen) {
      const dogFree = this.powerups.find((p) => !p.active && p.type === 'dog');
      if (dogFree && (phaseIdx >= 1 || distanceMeters >= 900) && Math.random() < 0.12) {
        chosen = dogFree;
      }
    }

    if (!chosen) {
      const allowMidRare = phaseIdx >= 1 || distanceMeters >= 550;
      const candidates = this.powerups.filter((p) => {
        if (p.active || p.type === 'fruit' || p.type === 'acaraje' || p.type === 'dende' || p.type === 'cart' || p.type === 'dog' || p.type === 'water') return false;
        if (rareTypes.has(p.type) && !allowMidRare) return false;
        return true;
      });
      if (candidates.length === 0) return false;
      const nonRepeat = candidates.filter((p) => p.type !== this._lastPowerupType);
      const pool = nonRepeat.length > 0 ? nonRepeat : candidates;
      chosen = pool[Math.floor(Math.random() * pool.length)];
    }

    chosen.active = true;
    chosen.flyingToBag = false;
    chosen.bagFlightT = 0;
    chosen.baseY = 1.06;
    chosen.node.position.set(this.lanes[laneIdx], chosen.baseY, zPos);
    chosen.node.scaling.setAll(1);
    chosen.node.setEnabled(true);
    this._lastPowerupType = chosen.type;
    this._distSincePowerup = 0;
    this._nextPowerupGap = 300 + Math.random() * 140;
    return true;
  }

  emitCoinBurst(pos, tierKey = 'gold') {
    const spMat = this._coinSparkMats?.[tierKey] || this._materials.spark;
    for (let i = 0; i < 8; i++) {
      const spark = this._acquireSpark();
      if (!spark) break;
      const ang = (i / 8) * Math.PI * 2 + Math.random() * 0.4;
      spark.active = true;
      spark.life = 0;
      spark.mesh.material = spMat;
      spark.mesh.position.copyFrom(pos);
      spark.mesh.scaling.setAll(tierKey === 'gold' ? 1.0 : 1.25);
      spark.mesh.setEnabled(true);
      spark.vel.set(
        Math.cos(ang) * (2.4 + Math.random() * 1.5),
        2.3 + Math.random() * 2.2,
        Math.sin(ang) * (1.8 + Math.random() * 1.2)
      );
    }
  }

  emitBagPullSparks(fromPos, bagPos, count = 3, tierKey = 'gold') {
    // Faíscas magnéticas coloridas voando diretamente para a mochilinha amarela nas costas!
    const spMat = this._coinSparkMats?.[tierKey] || this._materials.spark;
    for (let i = 0; i < count; i++) {
      const sp = this._acquireSpark();
      if (!sp) break;
      sp.active = true;
      sp.life = 0.06;
      sp.mesh.material = spMat;
      sp.mesh.position.set(
        fromPos.x + (Math.random() - 0.5) * 0.25,
        fromPos.y + (Math.random() - 0.5) * 0.2,
        fromPos.z
      );
      sp.mesh.scaling.setAll(tierKey === 'gold' ? 0.92 : 1.12);
      sp.mesh.setEnabled(true);
      const invDur = 4.6;
      sp.vel.set(
        (bagPos.x - sp.mesh.position.x) * invDur,
        (bagPos.y - sp.mesh.position.y) * invDur + 1.0,
        (bagPos.z - sp.mesh.position.z) * invDur
      );
    }
  }

  emitSlideDust(x, z = -0.15) {
    const dust = this._acquireDust();
    if (!dust) return;
    dust.active = true;
    dust.life = 0;
    dust.mesh.position.set(x + (Math.random() - 0.5) * 0.45, 0.14, z);
    dust.mesh.scaling.setAll(0.7 + Math.random() * 0.4);
    dust.mesh.setEnabled(true);
    dust.vel.set((Math.random() - 0.5) * 1.6, 0.9 + Math.random() * 0.8, -3.5 - Math.random() * 2.0);
  }

  emitNearMissBurst(playerX, obsX) {
    const midX = (playerX + obsX) * 0.5;
    const awayDir = Math.sign(playerX - obsX) || 1;
    // Efeito sutil de vento/poeira e 2 faíscas rápidas marcando a raspada sem poluir a visão
    for (let i = 0; i < 2; i++) {
      const dust = this._acquireDust();
      if (!dust) break;
      dust.active = true;
      dust.life = 0.08;
      dust.mesh.position.set(midX + (Math.random() - 0.5) * 0.25, 0.48 + i * 0.32, 0.2);
      dust.mesh.scaling.setAll(0.58);
      dust.mesh.setEnabled(true);
      dust.vel.set(awayDir * (1.8 + Math.random() * 0.9), 0.7 + Math.random() * 0.5, -5.2 - i * 1.2);
    }
    for (let i = 0; i < 2; i++) {
      const spark = this._acquireSpark();
      if (!spark) break;
      spark.active = true;
      spark.life = 0.10;
      spark.mesh.position.set(midX, 0.85 + i * 0.22, 0.15);
      spark.mesh.scaling.setAll(0.72);
      spark.mesh.setEnabled(true);
      spark.vel.set(awayDir * (2.4 + i * 0.8), 1.6 + Math.random() * 0.8, -3.8);
    }
  }

  _isRiverBlockedAtZ(zWorld, getSegmentInfo) {
    if (typeof getSegmentInfo !== 'function') return false;
    const offsets = [-5.5, 0, 5.5];
    for (let i = 0; i < offsets.length; i++) {
      const info = getSegmentInfo(zWorld + offsets[i]);
      if (info?.archetype === 'sertao_rio_pinguela' && info.zLocal >= 1.0 && info.zLocal <= 23.0) {
        return true;
      }
    }
    return false;
  }

  _activateObstacle(type, laneIdx, zPos, tier, blockedLanes = null, allowLateral = true) {
    if (this._isRiverBlockedAtZ(zPos, this._lastGetSegmentInfo)) {
      return null;
    }
    const freeObs = this.obstacles.find((o) => !o.active && o.type === type);
    if (!freeObs) return null;

    freeObs.active = true;
    freeObs.smashed = false;
    freeObs.smashLife = 0;
    freeObs.nearMissed = false;
    freeObs.animalReactedNear = false;
    freeObs.soundPlayed = false;
    freeObs.tailWhipSounded = false;
    freeObs.reacted = false;
    freeObs.node.rotation.setAll(0);
    freeObs.kickTimer = 0;
    freeObs.pawTimer = 0;
    freeObs.hopPhase = 0;
    freeObs.hopSpeed = 1.74 + Math.random() * 0.24;
    freeObs.startleTimer = 0;
    freeObs.startleDir = 1;
    freeObs.landBounceTimer = 0;
    freeObs.breathPhase = Math.random() * Math.PI * 2;
    freeObs.breathRate = 2.2 + Math.random() * 0.85;
    freeObs.headPhase = Math.random() * Math.PI * 2;
    freeObs.headRate = 0.8 + Math.random() * 0.45;
    freeObs.tailPhase = Math.random() * Math.PI * 2;
    freeObs.tailBurstTimer = 0.7 + Math.random() * 2.1;
    freeObs.tailBurstDur = 0;
    freeObs.earPhaseL = Math.random() * Math.PI * 2;
    freeObs.earPhaseR = Math.random() * Math.PI * 2;
    freeObs.earTwitchTimerL = 0.6 + Math.random() * 2.2;
    freeObs.earTwitchDurL = 0;
    freeObs.earTwitchAmpL = 0.22;
    freeObs.earTwitchTimerR = 0.9 + Math.random() * 2.4;
    freeObs.earTwitchDurR = 0;
    freeObs.earTwitchAmpR = 0.22;
    freeObs.blinkCooldown = 0.8 + Math.random() * 2.4;
    freeObs.blinkProgress = 0;
    freeObs.blinkSpeed = 1 / (0.13 + Math.random() * 0.04);
    freeObs.isBlinking = false;
    freeObs.doubleBlinkQueued = false;
    freeObs.idleStepTimer = 1.1 + Math.random() * 2.3;
    freeObs.idleStepDur = 0;
    freeObs.idleStepLeg = Math.random() < 0.5 ? 0 : 1;
    freeObs.chewPhase = Math.random() * Math.PI * 2;
    freeObs.chewBurstTimer = 0.4 + Math.random() * 1.4;
    freeObs.chewBurstDur = 1.1 + Math.random() * 1.5;
    freeObs.brayTimer = 0;
    freeObs.glideTimer = 0.6 + Math.random() * 1.0;
    freeObs.isGliding = Math.random() < 0.45;
    freeObs.cruiseY = 2.36 + Math.random() * 0.24;
    freeObs.bankSign = Math.random() < 0.5 ? 1 : -1;
    freeObs.pawDustDone = false;
    freeObs.snakeState = Math.random() < 0.45 ? 'locomocao' : 'repouso';
    freeObs.snakeStateTimer = 0;
    freeObs.snakeAttackCooldown = 0;
    freeObs.snakeWanderPhase = Math.random() * Math.PI * 2;
    freeObs.activeAnimKey = null;
    freeObs.node.position.set(this.lanes[laneIdx], 0, zPos);
    freeObs.lateralTargetX = this.lanes[laneIdx];
    freeObs.lateralSpeed = 0;

    if (type === 'hole' && freeObs.tatu) {
      const tu = freeObs.tatu;
      tu.enabled = Math.random() < 0.65;
      tu.state = 'idle';
      tu.t = 0;
      tu.side = Math.random() < 0.5 ? -1 : 1;
      tu.startX = tu.side * (1.10 + Math.random() * 0.25);
      tu.startZ = 0.45 + Math.random() * 0.25;
      tu.root.setEnabled(tu.enabled);
      tu.root.position.set(tu.startX, 0.02, tu.startZ);
      tu.root.rotation.set(0, tu.side > 0 ? 0.32 : Math.PI - 0.32, 0);
      tu.orient.scaling.setAll(0.95);
      tu.orient.rotation.setAll(0);
    }

    if ((type === 'porteira' || type === 'branch') && freeObs.asaBranca) {
      const ab = freeObs.asaBranca;
      const perches =
        type === 'porteira'
          ? [
              { x: -0.38, y: 2.05 },
              { x: 0.36, y: 2.05 },
              { x: -0.92, y: 2.345 },
              { x: 0.92, y: 2.345 },
            ]
          : [
              { x: 0.05, y: 2.21 },
              { x: -0.55, y: 2.12 },
              { x: 0.45, y: 2.17 },
            ];
      const slot = perches[Math.floor(Math.random() * perches.length)];
      ab.enabled = Math.random() < 0.78;
      ab.state = 'perched';
      ab.t = 0;
      ab.startX = slot.x;
      ab.startY = slot.y;
      ab.flySide = slot.x !== 0 ? Math.sign(slot.x) : Math.random() < 0.5 ? 1 : -1;
      ab.startRotY = -Math.PI / 2 + (Math.random() - 0.5) * 0.62;
      ab.calledPerched = false;
      ab.flyAnim?.stop();
      ab.root.position.set(ab.startX, ab.startY, 0);
      ab.root.rotation.set(0, ab.startRotY, 0);
      ab.motionPivot.rotation.setAll(0);
      ab.motionPivot.position.setAll(0);
      ab.root.setEnabled(ab.enabled);
      if (ab.enabled) {
        ab.perchAnim?.start(true, 0.92 + Math.random() * 0.2);
      }
    }

    if (freeObs.bodyPivot) {
      freeObs.bodyPivot.rotation.setAll(0);
      if (type === 'goat') {
        freeObs.bodyPivot.position.y = 0.56;
      } else if (type === 'cow') {
        freeObs.bodyPivot.position.y = 0.96;
      } else if (type === 'donkey' || type === 'jumento_branco') {
        freeObs.bodyPivot.position.y = 0.84;
      }
    }
    if (freeObs.glb) {
      freeObs.glb.motionPivot.rotation.setAll(0);
      freeObs.glb.motionPivot.position.y = freeObs.glb.spec.baseY || 0;
      this._stopGlbAnim(freeObs);
      this._resetGlbBones(freeObs);
      if (freeObs.coiledGlb) {
        freeObs.coiledGlb.root.setEnabled(true);
        freeObs.coiledGlb.motionPivot.rotation.setAll(0);
        freeObs.coiledGlb.motionPivot.position.set(0, 0, 0);
        freeObs.coiledGlb.motionPivot.scaling.setAll(1);
        freeObs.glb.root.setEnabled(false);
      }
    }
    if (freeObs.dangerRing) {
      freeObs.dangerRing.setEnabled(true);
      freeObs.dangerRing.scaling.setAll(1);
    }
    if (freeObs.birdPivot) {
      freeObs.birdPivot.rotation.setAll(0);
      freeObs.birdPivot.position.x = 0;
      freeObs.birdPivot.position.y = freeObs.cruiseY;
    }
    if (freeObs.torso) {
      freeObs.torso.scaling.setAll(1);
    }
    if (freeObs.headPivot) {
      freeObs.headPivot.rotation.setAll(0);
    }
    if (freeObs.jawPivot) {
      freeObs.jawPivot.rotation.setAll(0);
      freeObs.jawPivot.position.x = 0;
    }
    if (freeObs.bellPivot) {
      freeObs.bellPivot.rotation.setAll(0);
    }
    if (freeObs.tailPivot) {
      freeObs.tailPivot.rotation.setAll(0);
      freeObs.tailPivot.scaling.setAll(1);
    }
    if (freeObs.talonPivot) {
      freeObs.talonPivot.rotation.setAll(0);
    }
    if (freeObs.earPivotL) {
      freeObs.earPivotL.rotation.setAll(0);
    }
    if (freeObs.earPivotR) {
      freeObs.earPivotR.rotation.setAll(0);
    }
    if (freeObs.eyeL) {
      freeObs.eyeL.scaling.setAll(1);
    }
    if (freeObs.eyeR) {
      freeObs.eyeR.scaling.setAll(1);
    }
    if (freeObs.legs) {
      this._animateQuadrupedWalk(freeObs.legs, 0, 0);
    }

    // Escolhe pista lateral apenas se livre nesta onda (evita animais atravessando obstáculos ou criando paredes impossíveis)
    const pickFreeAdjLane = () => {
      const candidates = [];
      if (laneIdx > 0 && (!blockedLanes || !blockedLanes.has(laneIdx - 1))) candidates.push(laneIdx - 1);
      if (laneIdx < 2 && (!blockedLanes || !blockedLanes.has(laneIdx + 1))) candidates.push(laneIdx + 1);
      if (candidates.length === 0) return -1;
      return candidates[Math.floor(Math.random() * candidates.length)];
    };

    if (type === 'carcara_swoop') {
      freeObs.moveSpeed = 4.2 + Math.min(4.2, (tier - 1) * 0.85);
      if (freeObs.birdPivot) {
        freeObs.birdPivot.position.y = freeObs.cruiseY;
      }
    } else if ((type === 'donkey' || type === 'jumento_branco') && tier >= 2 && Math.random() < 0.50 && !this._hasUnsafeFastOverlap(laneIdx, zPos, 54)) {
      freeObs.moveSpeed = 2.2 + Math.min(2.2, (tier - 2) * 0.55);
    } else if (type === 'cow' && allowLateral && tier >= 2 && Math.random() < 0.42) {
      const altLane = pickFreeAdjLane();
      if (altLane >= 0) {
        freeObs.lateralTargetX = this.lanes[altLane];
        freeObs.lateralSpeed = 2.2 + Math.min(1.2, (tier - 2) * 0.3);
        freeObs.moveSpeed = 0.6;
        blockedLanes?.add(altLane);
      } else {
        freeObs.moveSpeed = 0;
      }
    } else if (type === 'goat' && allowLateral && Math.random() < 0.45) {
      const altLane = pickFreeAdjLane();
      if (altLane >= 0) {
        freeObs.lateralTargetX = this.lanes[altLane];
        freeObs.lateralSpeed = 2.8;
        freeObs.moveSpeed = 0.8;
        blockedLanes?.add(altLane);
      } else {
        freeObs.moveSpeed = 0;
      }
    } else if (type === 'jararaca' || type === 'escorpiao' || type === 'cascavel') {
      // Parada e pronta para dar o bote / ferroada!
      freeObs.moveSpeed = 0;
    } else {
      freeObs.moveSpeed = 0;
    }

    freeObs.node.setEnabled(true);
    return freeObs;
  }

  _hasAvailableCopy(type) {
    return this.obstacles.some((o) => !o.active && o.type === type);
  }

  _pickFrom(arr, exclude = null) {
    const available = arr.filter((item) => this._hasAvailableCopy(item));
    const base = available.length > 0 ? available : arr;
    if (!exclude || base.length <= 1) {
      return base[Math.floor(Math.random() * base.length)];
    }
    const filtered = base.filter((item) => item !== exclude);
    const pool = filtered.length > 0 ? filtered : base;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  _hasUnsafeFastOverlap(laneIdx, zSpawn, minGap = 54) {
    // Evita que animais velozes (Carcará/Jegue correndo) alcancem outro obstáculo na mesma faixa ou onda vizinha antes de z = 0
    const laneX = this.lanes[laneIdx];
    for (const obs of this.obstacles) {
      if (!obs.active) continue;
      if (Math.abs(obs.node.position.x - laneX) < 1.0 && obs.node.position.z > zSpawn - minGap) {
        return true;
      }
    }
    return false;
  }

  _spawnWave(tier, distanceMeters = 0, segInfo = null) {
    const zBase = 104;
    const lanesOrder = [0, 1, 2].sort(() => Math.random() - 0.5);
    const phaseIdx = this._currentPhaseIndex || 0;
    const allowVenomBasic = phaseIdx >= 1;
    const allowVenomHeavy = phaseIdx >= 2;
    const inNewSertao = segInfo?.biome === 'sertao_brabo';
    const segArch = segInfo?.archetype || 'classic';
    const regionId = segInfo?.regionId || 'caatinga_aberta';
    const regionDiff = Number(segInfo?.difficulty) || 0.2;
    const sertaoTier = inNewSertao
      ? Math.max(tier, Math.min(4, 1 + Math.round(regionDiff * 2.5)))
      : tier;

    // Em trecho de rio/córrego com pinguelas, garante margem limpa na entrada, pontes e saída
    if (inNewSertao && this._isRiverBlockedAtZ(zBase, this._lastGetSegmentInfo)) {
      const bLanes = Array.isArray(segInfo?.bridgeLanes) && segInfo.bridgeLanes.length > 0 ? segInfo.bridgeLanes : [1];
      const safeBridgeLane = bLanes[Math.floor(Math.random() * bLanes.length)];
      if (this._distSincePowerup >= this._nextPowerupGap) {
        this._trySpawnPowerup(safeBridgeLane, zBase, distanceMeters);
      } else if (this._distSinceFruit >= this._nextFruitGap) {
        this._trySpawnFruit(safeBridgeLane, zBase);
      } else {
        this._spawnCoinTrail(safeBridgeLane, zBase - 2.0, 0.85, 5, 2.0, distanceMeters);
      }
      return 0;
    }

    let lowTypes = ['rock', 'hole', 'cactus_low', 'goat'];
    let slideTypes = ['porteira', 'branch', 'carcara_swoop'];
    let dodgeTypes = ['cow', 'donkey', 'jumento_branco', 'mandacaru'];

    if (inNewSertao) {
      if (regionId === 'caatinga_aberta') {
        lowTypes = ['rock', 'raiz_retorcida', 'tronco_caido', 'cactus_low', 'goat'];
        slideTypes = ['porteira', 'branch'];
        dodgeTypes = ['mandacaru', 'rocha_sertao', 'jumento_branco', 'carroca_velha'];
      } else if (regionId === 'lajedo_pedras') {
        lowTypes = ['rock', 'erosao_buraco', 'tronco_caido', 'raiz_retorcida'];
        slideTypes = ['passagem_rochosa', 'passagem_rochosa', 'branch'];
        dodgeTypes = ['rocha_sertao', 'rocha_sertao', 'mandacaru', 'goat'];
      } else if (regionId === 'fazenda_varzea') {
        lowTypes = ['tronco_caido', 'lama_atolada', 'erosao_buraco', 'goat'];
        slideTypes = ['porteira', 'porteira', 'branch', 'passagem_rochosa'];
        dodgeTypes = ['carroca_velha', 'carroca_velha', 'carroca_velha', 'cow', 'jumento_branco', 'donkey'];
      } else if (regionId === 'mata_densa_lama') {
        lowTypes = ['raiz_retorcida', 'tronco_caido', 'lama_atolada', 'erosao_buraco', 'goat'];
        slideTypes = ['branch', 'passagem_rochosa', 'carcara_swoop'];
        dodgeTypes = ['mandacaru', 'rocha_sertao', 'carroca_velha', 'cow'];
      } else {
        // 5/5 Boqueirão Final: variedade completa e sequências desafiadoras justas
        lowTypes = ['tronco_caido', 'erosao_buraco', 'raiz_retorcida', 'lama_atolada', 'rock'];
        slideTypes = ['passagem_rochosa', 'carcara_swoop', 'porteira', 'branch'];
        dodgeTypes = ['rocha_sertao', 'carroca_velha', 'carroca_velha', 'cow', 'jumento_branco', 'mandacaru'];
      }

      if (segArch === 'sertao_estreito_lama') {
        lowTypes.push('lama_atolada', 'raiz_retorcida', 'erosao_buraco');
      } else if (segArch === 'sertao_tunel_pedra') {
        slideTypes = ['passagem_rochosa', 'passagem_rochosa', 'branch'];
      } else if (segArch === 'sertao_fazenda_roca') {
        dodgeTypes.push('carroca_velha', 'carroca_velha', 'carroca_velha', 'cow');
      } else if (segArch === 'sertao_morro' || segArch === 'sertao_desnivel') {
        slideTypes = slideTypes.filter((t) => t !== 'passagem_rochosa');
        if (slideTypes.length === 0) slideTypes = ['branch', 'porteira'];
      }
    }

    if (allowVenomBasic) lowTypes.push('jararaca', 'escorpiao');
    if (allowVenomHeavy) lowTypes.push('cascavel');

    const allTypes = [...lowTypes, ...slideTypes, ...dodgeTypes];

    const r = Math.random();
    let laneCount = 1;
    if (inNewSertao && regionId === 'caatinga_aberta') {
      laneCount = r < 0.78 ? 1 : 2;
    } else if (inNewSertao && segArch === 'sertao_estreito_lama') {
      laneCount = r < 0.48 ? 1 : 2;
    } else if (sertaoTier === 1) {
      laneCount = r < 0.62 ? 1 : 2;
    } else if (sertaoTier === 2) {
      laneCount = r < 0.42 ? 1 : r < 0.88 ? 2 : 3;
    } else if (sertaoTier === 3) {
      laneCount = r < 0.28 ? 1 : r < 0.80 ? 2 : 3;
    } else {
      laneCount = r < 0.20 ? 1 : r < 0.72 ? 2 : 3;
    }

    const pickSafeType = (pool, laneIdx, prevType = null) => {
      let sourcePool = pool;
      if (inNewSertao && Array.isArray(this._sertaoRecentQueue)) {
        const recentSet = new Set(this._sertaoRecentQueue);
        const freshPool = pool.filter((item) => !recentSet.has(item));
        if (freshPool.length > 0) {
          sourcePool = freshPool;
        }
      }
      let chosen = this._pickFrom(sourcePool, prevType);
      if (chosen === 'carcara_swoop' && this._hasUnsafeFastOverlap(laneIdx, zBase, 56)) {
        chosen = this._pickFrom(sourcePool.filter((t) => t !== 'carcara_swoop'), prevType);
      }
      if (inNewSertao && chosen) {
        this._sertaoRecentQueue.push(chosen);
        if (this._sertaoRecentQueue.length > 8) {
          this._sertaoRecentQueue.shift();
        }
      }
      return chosen;
    };

    if (laneCount === 1) {
      const lane = lanesOrder[0];
      const obsType = pickSafeType(allTypes, lane, this._lastWaveSig);
      this._lastWaveSig = obsType;
      const blocked = new Set([lane]);
      const spawned = this._activateObstacle(obsType, lane, zBase, tier, blocked, true);

      const safeLane = blocked.has(lanesOrder[1]) ? lanesOrder[2] : lanesOrder[1];
      if (this._distSincePowerup >= this._nextPowerupGap) {
        this._trySpawnPowerup(safeLane, zBase, distanceMeters);
      } else if (this._distSinceFruit >= this._nextFruitGap) {
        this._trySpawnFruit(safeLane, zBase);
      } else if (slideTypes.includes(obsType)) {
        this._spawnCoinTrail(lane, zBase - 2.6, [0.42, 0.42, 0.42, 0.42, 0.42], 5, 1.9, distanceMeters);
      } else if (lowTypes.includes(obsType)) {
        this._spawnCoinTrail(lane, zBase - 2.4, [0.95, 1.55, 1.85, 1.85, 1.55, 0.95], 6, 1.35, distanceMeters);
      } else {
        this._spawnCoinTrail(safeLane, zBase - 2.2, 0.85, 6, 2.0, distanceMeters);
      }
      return (spawned?.moveSpeed || 0) > 2.0 ? 6.5 : 0;
    }

    if (laneCount === 2) {
      const laneA = lanesOrder[0];
      const laneB = lanesOrder[1];
      const freeLane = lanesOrder[2];
      // Mantém a 3ª pista garantidamente livre contra cruzamento lateral se ambos forem altos
      const obsA = pickSafeType(allTypes, laneA, this._lastWaveSig);
      const obsB = pickSafeType(allTypes, laneB, obsA);
      this._lastWaveSig = obsA;

      const blocked = new Set([laneA, laneB]);
      const bothTallDodge = dodgeTypes.includes(obsA) && dodgeTypes.includes(obsB);
      if (bothTallDodge) blocked.add(freeLane);

      const sA = this._activateObstacle(obsA, laneA, zBase, tier, blocked, !bothTallDodge);
      const sB = this._activateObstacle(obsB, laneB, zBase + (Math.random() < 0.35 ? 1.5 : 0), tier, blocked, !bothTallDodge);

      if (this._distSincePowerup >= this._nextPowerupGap && !blocked.has(freeLane)) {
        this._trySpawnPowerup(freeLane, zBase, distanceMeters);
      } else if (this._distSinceFruit >= this._nextFruitGap && !blocked.has(freeLane)) {
        this._trySpawnFruit(freeLane, zBase);
      } else {
        this._spawnCoinTrail(freeLane, zBase - 2.2, 0.85, 6, 2.0, distanceMeters);
      }
      const fastMax = Math.max(sA?.moveSpeed || 0, sB?.moveSpeed || 0);
      return fastMax > 2.0 ? 6.5 : 0;
    }

    const passablePool = [...lowTypes, ...slideTypes];
    const passableLane = lanesOrder[0];
    const passType = pickSafeType(passablePool, passableLane, this._lastWaveSig);
    this._lastWaveSig = passType;

    // Em onda de 3 pistas, desabilita cruzamento lateral na pista passável para garantir rota limpa
    const blockedAll = new Set([0, 1, 2]);
    const sPass = this._activateObstacle(passType, passableLane, zBase, tier, blockedAll, false);

    const otherA = pickSafeType(allTypes, lanesOrder[1], passType);
    const otherB = pickSafeType(allTypes, lanesOrder[2], otherA);
    const sOtherA = this._activateObstacle(otherA, lanesOrder[1], zBase, tier, blockedAll, false);
    const sOtherB = this._activateObstacle(otherB, lanesOrder[2], zBase, tier, blockedAll, false);

    if (slideTypes.includes(passType)) {
      this._spawnCoinTrail(passableLane, zBase - 2.2, [0.42, 0.42, 0.42, 0.42, 0.42], 5, 1.7, distanceMeters);
    } else {
      this._spawnCoinTrail(passableLane, zBase - 2.2, [1.0, 1.6, 1.9, 1.9, 1.6, 1.0], 6, 1.35, distanceMeters);
    }
    const fastMax3 = Math.max(sPass?.moveSpeed || 0, sOtherA?.moveSpeed || 0, sOtherB?.moveSpeed || 0);
    return fastMax3 > 2.0 ? 6.5 : 0;
  }

  _animateQuadrupedWalk(legs, phase, amp = 0.42) {
    if (!legs) return;
    const sA = Math.sin(phase);
    const sB = Math.sin(phase + Math.PI);
    legs.fl.hipPivot.rotation.x = sA * amp;
    legs.fl.kneePivot.rotation.x = Math.max(0, -sA) * amp * 1.1;
    legs.br.hipPivot.rotation.x = sA * amp * 0.9;
    legs.br.kneePivot.rotation.x = -Math.max(0, -sA) * amp * 0.8;

    legs.fr.hipPivot.rotation.x = sB * amp;
    legs.fr.kneePivot.rotation.x = Math.max(0, -sB) * amp * 1.1;
    legs.bl.hipPivot.rotation.x = sB * amp * 0.9;
    legs.bl.kneePivot.rotation.x = -Math.max(0, -sB) * amp * 0.8;
  }

  _updateAnimalBlink(obs, deltaTime, suppress = false) {
    if (suppress) {
      obs.isBlinking = false;
      obs.blinkProgress = 0;
      return 0;
    }

    if (!obs.isBlinking) {
      obs.blinkCooldown -= deltaTime;
      if (obs.blinkCooldown <= 0) {
        obs.isBlinking = true;
        obs.blinkProgress = 0;
        obs.blinkSpeed = 1 / (0.12 + Math.random() * 0.05);
        obs.doubleBlinkQueued = Math.random() < 0.24;
      }
      return 0;
    }

    obs.blinkProgress += deltaTime * obs.blinkSpeed;
    if (obs.blinkProgress >= 1) {
      if (obs.doubleBlinkQueued) {
        obs.doubleBlinkQueued = false;
        obs.blinkProgress = 0;
      } else {
        obs.isBlinking = false;
        obs.blinkCooldown = 1.6 + Math.random() * 2.8;
      }
      return 0;
    }
    return Math.sin(obs.blinkProgress * Math.PI);
  }

  _updateGoatBehavior(obs, deltaTime, sfx, playerX) {
    const z = obs.node.position.z;
    const dxPlayer = playerX - obs.node.position.x;

    // Contexto espacial: calmo -> percebendo Lulinha -> perto -> susto (near-miss) -> retorno natural
    const approaching = z < 38 && z > 1.2;
    const closeAlert = z < 26 && z > -1.0;
    const passed = z <= -1.0;

    if (!obs.soundPlayed && z < 42 && z > 10) {
      obs.soundPlayed = true;
      sfx?.playGoatBleat();
    }
    if (!obs.reacted && z < 34) {
      obs.reacted = true;
      obs.hopPhase = 0.001;
    }

    if (obs.startleTimer > 0) {
      obs.startleTimer = Math.max(0, obs.startleTimer - deltaTime);
    }
    if (obs.landBounceTimer > 0) {
      obs.landBounceTimer = Math.max(0, obs.landBounceTimer - deltaTime);
    }

    const startleK = obs.startleTimer > 0 ? Math.sin((obs.startleTimer / 0.68) * Math.PI) : 0;
    const startled = obs.startleTimer > 0;

    // 1. Respiração natural no tronco (acelera sutilmente em alerta e no susto)
    obs.breathPhase += deltaTime * obs.breathRate * (startled ? 1.85 : approaching ? 1.25 : 1.0);
    const breath = Math.sin(obs.breathPhase);
    if (obs.torso) {
      const bAmp = startled ? 0.036 : approaching ? 0.028 : 0.022;
      obs.torso.scaling.set(1 + breath * bAmp, 1 + breath * bAmp * 0.85, 1 - breath * bAmp * 0.45);
    }

    // 2. Piscar dos olhos com intervalos variados + expressão de alerta/susto
    const blink = this._updateAnimalBlink(obs, deltaTime, startled && startleK > 0.35);
    if (obs.eyeL && obs.eyeR) {
      const baseScaleY = startled ? 1 + startleK * 0.24 : closeAlert ? 1.07 : 1.0;
      const eyeScaleY = Math.max(0.11, baseScaleY * (1 - blink * 0.88));
      const eyeScaleZ = startled ? 1 + startleK * 0.08 : 1.0;
      obs.eyeL.scaling.set(1, eyeScaleY, eyeScaleZ);
      obs.eyeR.scaling.set(1, eyeScaleY, eyeScaleZ);
    }

    // 3. Orelhas independentes com micro-movimentos e reação contextual
    obs.earPhaseL += deltaTime * (startled ? 7.5 : approaching ? 3.8 : 2.1);
    obs.earPhaseR += deltaTime * (startled ? 8.2 : approaching ? 4.2 : 1.85);

    obs.earTwitchTimerL -= deltaTime;
    if (obs.earTwitchTimerL <= 0) {
      obs.earTwitchDurL = 0.16 + Math.random() * 0.14;
      obs.earTwitchAmpL = 0.22 + Math.random() * 0.22;
      obs.earTwitchTimerL = (approaching ? 0.9 : 1.7) + Math.random() * 2.4;
    }
    let twitchL = 0;
    if (obs.earTwitchDurL > 0) {
      obs.earTwitchDurL = Math.max(0, obs.earTwitchDurL - deltaTime);
      twitchL = Math.sin(obs.earTwitchDurL * 22) * obs.earTwitchAmpL;
    }

    obs.earTwitchTimerR -= deltaTime;
    if (obs.earTwitchTimerR <= 0) {
      obs.earTwitchDurR = 0.16 + Math.random() * 0.14;
      obs.earTwitchAmpR = 0.22 + Math.random() * 0.22;
      obs.earTwitchTimerR = (approaching ? 1.0 : 1.9) + Math.random() * 2.6;
    }
    let twitchR = 0;
    if (obs.earTwitchDurR > 0) {
      obs.earTwitchDurR = Math.max(0, obs.earTwitchDurR - deltaTime);
      twitchR = Math.sin(obs.earTwitchDurR * 24) * obs.earTwitchAmpR;
    }

    const earLerp = 1 - Math.exp(-deltaTime * 11);
    const attentionBias = Math.max(-1, Math.min(1, dxPlayer * 0.35));
    if (obs.earPivotL && obs.earPivotR) {
      // Relaxado: levemente caídas | Alerta: erguidas/atentas | Susto: recuo rápido
      const targetEarZL = startled
        ? 0.32 * startleK + Math.sin(obs.earPhaseL) * 0.16
        : approaching
        ? 0.22 + Math.sin(obs.earPhaseL) * 0.08 + twitchL
        : -0.18 + Math.sin(obs.earPhaseL) * 0.06 + twitchL;
      const targetEarZR = startled
        ? -0.32 * startleK - Math.sin(obs.earPhaseR) * 0.16
        : approaching
        ? -0.22 - Math.sin(obs.earPhaseR) * 0.08 - twitchR
        : 0.18 - Math.sin(obs.earPhaseR) * 0.06 - twitchR;

      const targetEarXL = startled
        ? 0.32 * startleK
        : approaching
        ? -0.18 + Math.max(0, attentionBias) * -0.12
        : 0.04 + Math.sin(obs.earPhaseL * 0.7) * 0.05;
      const targetEarXR = startled
        ? 0.28 * startleK
        : approaching
        ? -0.18 + Math.max(0, -attentionBias) * -0.12
        : 0.04 + Math.cos(obs.earPhaseR * 0.7) * 0.05;

      obs.earPivotL.rotation.z += (targetEarZL - obs.earPivotL.rotation.z) * earLerp;
      obs.earPivotR.rotation.z += (targetEarZR - obs.earPivotR.rotation.z) * earLerp;
      obs.earPivotL.rotation.x += (targetEarXL - obs.earPivotL.rotation.x) * earLerp;
      obs.earPivotR.rotation.x += (targetEarXR - obs.earPivotR.rotation.x) * earLerp;
    }

    // 4. Pequenos movimentos de cabeça + acompanhamento do Lulinha + susto + retorno calmo
    obs.headPhase += deltaTime * obs.headRate;
    const headLerp = 1 - Math.exp(-deltaTime * (startled ? 15 : 7.5));
    if (obs.headPivot) {
      let targetHeadX;
      let targetHeadY;
      let targetHeadZ;

      if (startled) {
        // Susto curto: ergue rápido a cabeça e olha na direção de quem passou raspando
        targetHeadX = 0.34 * startleK + 0.06;
        targetHeadY = obs.startleDir * 0.46 * startleK;
        targetHeadZ = -obs.startleDir * 0.16 * startleK;
      } else if (approaching || closeAlert) {
        const lookYaw = Math.max(-0.46, Math.min(0.46, -dxPlayer * 0.22));
        targetHeadX = (closeAlert ? 0.22 : 0.09) + Math.sin(obs.headPhase * 1.4) * 0.045;
        targetHeadY = lookYaw + Math.sin(obs.headPhase * 0.8) * 0.04;
        targetHeadZ = -lookYaw * 0.22;
      } else {
        // Comportamento normal / retorno após interação (pastando e observando o ambiente)
        const calmBlend = passed ? 0.85 : 1.0;
        targetHeadX = (-0.14 + Math.sin(obs.headPhase) * 0.10) * calmBlend;
        targetHeadY = Math.sin(obs.headPhase * 0.62) * 0.18;
        targetHeadZ = Math.sin(obs.headPhase * 0.45) * 0.055;
      }

      obs.headPivot.rotation.x += (targetHeadX - obs.headPivot.rotation.x) * headLerp;
      obs.headPivot.rotation.y += (targetHeadY - obs.headPivot.rotation.y) * headLerp;
      obs.headPivot.rotation.z += (targetHeadZ - obs.headPivot.rotation.z) * headLerp;
    }

    // 5. Corpo, patas e pequenos saltos (preservando altura/colisão originais da cabriola!)
    const bodyLerp = 1 - Math.exp(-deltaTime * 10);
    const inHop = obs.hopPhase > 0 && obs.hopPhase < 1;

    if (inHop) {
      obs.hopPhase = Math.min(1, obs.hopPhase + deltaTime * obs.hopSpeed);
      const lift = Math.sin(obs.hopPhase * Math.PI);
      const hopY = lift * 0.62;
      obs.bodyPivot.position.y = 0.56 + hopY;
      obs.bodyPivot.rotation.x = Math.cos(obs.hopPhase * Math.PI) * -0.26;

      // Patas recolhem no ápice da cabriola e estendem para amortecer o pouso
      const tuck = lift;
      const push = obs.hopPhase < 0.38 ? (1 - obs.hopPhase / 0.38) : 0;
      const landPrep = obs.hopPhase > 0.72 ? (obs.hopPhase - 0.72) / 0.28 : 0;
      obs.legs.fl.hipPivot.rotation.x = -0.68 * tuck + 0.18 * landPrep;
      obs.legs.fl.kneePivot.rotation.x = 0.96 * tuck * (1 - landPrep * 0.65);
      obs.legs.fr.hipPivot.rotation.x = -0.58 * tuck + 0.14 * landPrep;
      obs.legs.fr.kneePivot.rotation.x = 0.88 * tuck * (1 - landPrep * 0.65);

      obs.legs.bl.hipPivot.rotation.x = 0.58 * push - 0.34 * tuck * (1 - push);
      obs.legs.bl.kneePivot.rotation.x = -0.58 * tuck;
      obs.legs.br.hipPivot.rotation.x = 0.52 * push - 0.28 * tuck * (1 - push);
      obs.legs.br.kneePivot.rotation.x = -0.52 * tuck;

      if (obs.lateralSpeed > 0) {
        const diff = obs.lateralTargetX - obs.node.position.x;
        const step = Math.sign(diff) * Math.min(Math.abs(diff), obs.lateralSpeed * deltaTime);
        obs.node.position.x += step;
        const targetYaw = Math.abs(diff) > 0.04 ? Math.sign(diff) * -0.45 : 0;
        const targetRoll = Math.abs(diff) > 0.04 ? Math.sign(diff) * -0.14 : 0;
        obs.bodyPivot.rotation.y += (targetYaw - obs.bodyPivot.rotation.y) * bodyLerp;
        obs.bodyPivot.rotation.z += (targetRoll - obs.bodyPivot.rotation.z) * bodyLerp;
      }

      if (obs.hopPhase >= 1) {
        obs.landBounceTimer = 0.24;
        this.emitSlideDust(obs.node.position.x, obs.node.position.z);
      }
    } else {
      const bounce = obs.landBounceTimer > 0 ? Math.sin((obs.landBounceTimer / 0.24) * Math.PI) : 0;
      // Micro-salto de susto apenas após near-miss (jogador já passou lateralmente, zero impacto na colisão)
      const startleHop = startled ? Math.sin((obs.startleTimer / 0.68) * Math.PI) * 0.14 : 0;
      const idleBob = obs.moveSpeed > 0 ? Math.abs(Math.sin(obs.animPhase * 1.5)) * 0.028 : breath * 0.008;

      obs.bodyPivot.position.y = 0.56 + startleHop + idleBob - bounce * 0.032;

      const targetBodyX = startled ? -0.14 * startleK : bounce * 0.08;
      const targetBodyY = startled ? obs.startleDir * 0.18 * startleK : 0;
      const targetBodyZ = startled ? -obs.startleDir * 0.16 * startleK : 0;
      obs.bodyPivot.rotation.x += (targetBodyX - obs.bodyPivot.rotation.x) * bodyLerp;
      obs.bodyPivot.rotation.y += (targetBodyY - obs.bodyPivot.rotation.y) * bodyLerp;
      obs.bodyPivot.rotation.z += (targetBodyZ - obs.bodyPivot.rotation.z) * bodyLerp;

      if (startled) {
        // Recuo rápido das patas ao se assustar
        obs.legs.fl.hipPivot.rotation.x = -0.34 * startleK;
        obs.legs.fl.kneePivot.rotation.x = 0.52 * startleK;
        obs.legs.fr.hipPivot.rotation.x = -0.22 * startleK;
        obs.legs.fr.kneePivot.rotation.x = 0.36 * startleK;
        obs.legs.bl.hipPivot.rotation.x = 0.22 * startleK;
        obs.legs.bl.kneePivot.rotation.x = -0.26 * startleK;
        obs.legs.br.hipPivot.rotation.x = 0.18 * startleK;
        obs.legs.br.kneePivot.rotation.x = -0.22 * startleK;
      } else if (obs.moveSpeed > 0) {
        this._animateQuadrupedWalk(obs.legs, obs.animPhase * 1.5, 0.38);
      } else {
        // Postura viva quando parada: leve amortecimento + passo ocasional de acomodação
        obs.idleStepTimer -= deltaTime;
        if (obs.idleStepTimer <= 0) {
          obs.idleStepDur = 0.34 + Math.random() * 0.18;
          obs.idleStepLeg = obs.idleStepLeg === 0 ? 1 : 0;
          obs.idleStepTimer = (approaching ? 1.0 : 2.1) + Math.random() * 2.2;
        }
        let stepWave = 0;
        if (obs.idleStepDur > 0) {
          obs.idleStepDur = Math.max(0, obs.idleStepDur - deltaTime);
          stepWave = Math.sin(obs.idleStepDur * 9.5);
        }

        const cushion = bounce * 0.26;
        const flStep = obs.idleStepLeg === 0 ? Math.max(0, stepWave) * 0.24 : 0;
        const frStep = obs.idleStepLeg === 1 ? Math.max(0, stepWave) * 0.24 : 0;

        obs.legs.fl.hipPivot.rotation.x = -flStep - cushion * 0.5 + breath * 0.025;
        obs.legs.fl.kneePivot.rotation.x = flStep * 1.4 + cushion;
        obs.legs.fr.hipPivot.rotation.x = -frStep - cushion * 0.5 - breath * 0.025;
        obs.legs.fr.kneePivot.rotation.x = frStep * 1.4 + cushion;
        obs.legs.bl.hipPivot.rotation.x = cushion * 0.45 - breath * 0.02;
        obs.legs.bl.kneePivot.rotation.x = -cushion * 0.85;
        obs.legs.br.hipPivot.rotation.x = cushion * 0.45 + breath * 0.02;
        obs.legs.br.kneePivot.rotation.x = -cushion * 0.85;
      }
    }

    // 6. Cauda viva com rajadas ocasionais, alerta e susto
    if (obs.tailPivot) {
      obs.tailBurstTimer -= deltaTime;
      if (obs.tailBurstTimer <= 0) {
        obs.tailBurstDur = 0.35 + Math.random() * 0.45;
        obs.tailBurstTimer = 1.4 + Math.random() * 2.6;
      }
      if (obs.tailBurstDur > 0) {
        obs.tailBurstDur = Math.max(0, obs.tailBurstDur - deltaTime);
      }
      const tailRate = startled ? 22 : approaching || inHop ? 12.5 : obs.tailBurstDur > 0 ? 10 : 3.2;
      const tailAmp = startled ? 0.55 * startleK + 0.15 : approaching || inHop ? 0.34 : obs.tailBurstDur > 0 ? 0.28 : 0.06;
      obs.tailPhase += deltaTime * tailRate;
      obs.tailPivot.rotation.z = Math.sin(obs.tailPhase) * tailAmp;
      obs.tailPivot.rotation.x = startled ? 0.28 * startleK : inHop ? 0.16 : 0;
    }

    if (obs.glb) {
      const moving = inHop || obs.moveSpeed > 0.05;
      const animSpeed = inHop
        ? 2.4
        : moving
        ? obs.glb.spec.walkSpeedBase
        : startled
        ? 1.65
        : obs.glb.spec.idleAnimSpeed;
      this._syncGlbAnimalMotion(obs, {
        yaw: obs.bodyPivot.rotation.y,
        pitch: obs.bodyPivot.rotation.x,
        roll: obs.bodyPivot.rotation.z,
        bobY: Math.max(0, obs.bodyPivot.position.y - 0.56),
        animSpeed,
        playAnim: true,
      });
    }
  }

  _updateCowBehavior(obs, deltaTime, sfx, playerX) {
    const z = obs.node.position.z;
    const dxPlayer = playerX - obs.node.position.x;
    const approaching = z < 36 && z > 1.2;
    const alerted = z < 30 && z > -1.0;

    if (!obs.soundPlayed && z < 44 && z > 10) {
      obs.soundPlayed = true;
      obs.brayTimer = 0.65;
      sfx?.playCowMoo(obs.lateralSpeed > 0);
    }
    if (!obs.reacted && z < 26) {
      obs.reacted = true;
      obs.pawTimer = 0.65;
      obs.pawDustDone = false;
    }
    if (obs.pawTimer > 0) {
      obs.pawTimer = Math.max(0, obs.pawTimer - deltaTime);
      if (!obs.pawDustDone && obs.pawTimer < 0.38) {
        obs.pawDustDone = true;
        this.emitSlideDust(obs.node.position.x - 0.22, obs.node.position.z - 0.55);
      }
    }
    if (obs.brayTimer > 0) {
      obs.brayTimer = Math.max(0, obs.brayTimer - deltaTime);
    }
    if (obs.startleTimer > 0) {
      obs.startleTimer = Math.max(0, obs.startleTimer - deltaTime);
    }

    const startled = obs.startleTimer > 0;
    const startleK = startled ? Math.sin((obs.startleTimer / 0.62) * Math.PI) : 0;

    // 1. Respiração bovina profunda e lenta
    obs.breathPhase += deltaTime * obs.breathRate * (startled ? 1.45 : alerted ? 1.15 : 0.72);
    const breath = Math.sin(obs.breathPhase);
    if (obs.torso) {
      const bAmp = startled ? 0.028 : 0.02;
      obs.torso.scaling.set(1 + breath * bAmp, 1 + breath * bAmp * 0.85, 1);
    }

    // 2. Olhos com piscadas variadas e atenção ao jogador
    const blink = this._updateAnimalBlink(obs, deltaTime, startled && startleK > 0.4);
    if (obs.eyeL && obs.eyeR) {
      const baseScaleY = startled ? 1 + startleK * 0.18 : alerted ? 1.05 : 1.0;
      const eyeScaleY = Math.max(0.11, baseScaleY * (1 - blink * 0.88));
      obs.eyeL.scaling.set(1, eyeScaleY, 1);
      obs.eyeR.scaling.set(1, eyeScaleY, 1);
    }

    // 3. Movimento lateral + patas + postura idle viva
    const bodyLerp = 1 - Math.exp(-deltaTime * 7.5);
    const isCrossing = obs.lateralSpeed > 0 && z < 48 && z > 12 && Math.abs(obs.lateralTargetX - obs.node.position.x) > 0.03;

    if (isCrossing) {
      const diff = obs.lateralTargetX - obs.node.position.x;
      const step = Math.sign(diff) * Math.min(Math.abs(diff), obs.lateralSpeed * deltaTime);
      obs.node.position.x += step;
      const targetYaw = Math.sign(diff) * -0.35;
      const targetRoll = Math.sign(diff) * -0.055;
      obs.bodyPivot.rotation.y += (targetYaw - obs.bodyPivot.rotation.y) * bodyLerp;
      obs.bodyPivot.rotation.z += (targetRoll - obs.bodyPivot.rotation.z) * bodyLerp;
      obs.bodyPivot.rotation.x += (0 - obs.bodyPivot.rotation.x) * bodyLerp;
      obs.bodyPivot.position.y = 0.96 + Math.abs(Math.sin(obs.animPhase * 1.1)) * 0.025;
      this._animateQuadrupedWalk(obs.legs, obs.animPhase * 1.1, 0.34);
    } else {
      const pawDip = obs.pawTimer > 0 ? Math.sin((obs.pawTimer / 0.65) * Math.PI) * 0.045 : 0;
      const targetYaw = startled ? obs.startleDir * 0.10 * startleK : 0;
      const targetRoll = startled ? -obs.startleDir * 0.075 * startleK : pawDip * 0.8;
      const targetPitch = pawDip * 1.1;

      obs.bodyPivot.rotation.y += (targetYaw - obs.bodyPivot.rotation.y) * bodyLerp;
      obs.bodyPivot.rotation.z += (targetRoll - obs.bodyPivot.rotation.z) * bodyLerp;
      obs.bodyPivot.rotation.x += (targetPitch - obs.bodyPivot.rotation.x) * bodyLerp;
      obs.bodyPivot.position.y = 0.96 + breath * 0.008 - pawDip * 0.35;

      // Postura viva (leve transferência de peso sem ficar rígida)
      obs.legs.fl.hipPivot.rotation.x = breath * 0.02;
      obs.legs.fl.kneePivot.rotation.x = 0.03;
      obs.legs.fr.hipPivot.rotation.x = -breath * 0.02;
      obs.legs.fr.kneePivot.rotation.x = 0.03;
      obs.legs.bl.hipPivot.rotation.x = -breath * 0.015;
      obs.legs.bl.kneePivot.rotation.x = 0;
      obs.legs.br.hipPivot.rotation.x = breath * 0.015;
      obs.legs.br.kneePivot.rotation.x = 0;

      // Pata dianteira direita raspando o chão em reação bovina de alerta
      if (obs.pawTimer > 0 && obs.legs?.fr) {
        const pawSwing = Math.sin(obs.pawTimer * 18);
        obs.legs.fr.hipPivot.rotation.x = -0.38 + pawSwing * 0.35;
        obs.legs.fr.kneePivot.rotation.x = 0.55;
      }
    }

    // 4. Cabeça + mastigação natural (pausa quando alerta/mugindo)
    obs.headPhase += deltaTime * obs.headRate * 0.72;
    const headLerp = 1 - Math.exp(-deltaTime * 6.5);
    const mooLift = obs.brayTimer > 0 ? Math.sin((obs.brayTimer / 0.65) * Math.PI) * 0.16 : 0;

    if (obs.headPivot) {
      let targetHeadX;
      let targetHeadY;
      let targetHeadZ;

      if (startled) {
        targetHeadX = 0.22 * startleK + 0.04;
        targetHeadY = obs.startleDir * 0.36 * startleK;
        targetHeadZ = -obs.startleDir * 0.09 * startleK;
      } else if (alerted || approaching) {
        const lookYaw = Math.max(-0.38, Math.min(0.38, -dxPlayer * 0.18));
        targetHeadX = (alerted ? 0.14 : -0.10) + mooLift;
        targetHeadY = lookYaw;
        targetHeadZ = -lookYaw * 0.16;
      } else {
        targetHeadX = -0.36 + Math.sin(obs.headPhase) * 0.10 + mooLift;
        targetHeadY = Math.sin(obs.headPhase * 0.52) * 0.12;
        targetHeadZ = Math.sin(obs.headPhase * 0.38) * 0.04;
      }

      obs.headPivot.rotation.x += (targetHeadX - obs.headPivot.rotation.x) * headLerp;
      obs.headPivot.rotation.y += (targetHeadY - obs.headPivot.rotation.y) * headLerp;
      obs.headPivot.rotation.z += (targetHeadZ - obs.headPivot.rotation.z) * headLerp;
    }

    // Mastigação intermitente no estado calmo
    if (obs.jawPivot) {
      if (!alerted && !startled && obs.brayTimer <= 0) {
        if (obs.chewBurstDur > 0) {
          obs.chewBurstDur = Math.max(0, obs.chewBurstDur - deltaTime);
          obs.chewPhase += deltaTime * 7.2;
          obs.jawPivot.rotation.x = Math.max(0, Math.sin(obs.chewPhase)) * 0.18;
          obs.jawPivot.position.x = Math.sin(obs.chewPhase * 0.5) * 0.018;
        } else {
          obs.chewBurstTimer -= deltaTime;
          obs.jawPivot.rotation.x *= 1 - Math.min(1, deltaTime * 8);
          obs.jawPivot.position.x *= 1 - Math.min(1, deltaTime * 8);
          if (obs.chewBurstTimer <= 0) {
            obs.chewBurstDur = 1.2 + Math.random() * 1.8;
            obs.chewBurstTimer = 0.8 + Math.random() * 1.6;
          }
        }
      } else {
        // Abre sutilmente a boca durante o mugido
        const targetJaw = mooLift * 0.9;
        obs.jawPivot.rotation.x += (targetJaw - obs.jawPivot.rotation.x) * Math.min(1, deltaTime * 10);
        obs.jawPivot.position.x *= 1 - Math.min(1, deltaTime * 10);
      }
    }

    // 5. Orelhas independentes com pivô na raiz
    obs.earPhaseL += deltaTime * (alerted ? 3.2 : 1.7);
    obs.earPhaseR += deltaTime * (alerted ? 3.6 : 1.5);
    obs.earTwitchTimerL -= deltaTime;
    if (obs.earTwitchTimerL <= 0) {
      obs.earTwitchDurL = 0.22 + Math.random() * 0.18;
      obs.earTwitchAmpL = 0.22 + Math.random() * 0.20;
      obs.earTwitchTimerL = 1.6 + Math.random() * 2.8;
    }
    let twitchL = 0;
    if (obs.earTwitchDurL > 0) {
      obs.earTwitchDurL = Math.max(0, obs.earTwitchDurL - deltaTime);
      twitchL = Math.sin(obs.earTwitchDurL * 18) * obs.earTwitchAmpL;
    }

    obs.earTwitchTimerR -= deltaTime;
    if (obs.earTwitchTimerR <= 0) {
      obs.earTwitchDurR = 0.22 + Math.random() * 0.18;
      obs.earTwitchAmpR = 0.22 + Math.random() * 0.20;
      obs.earTwitchTimerR = 1.9 + Math.random() * 3.0;
    }
    let twitchR = 0;
    if (obs.earTwitchDurR > 0) {
      obs.earTwitchDurR = Math.max(0, obs.earTwitchDurR - deltaTime);
      twitchR = Math.sin(obs.earTwitchDurR * 20) * obs.earTwitchAmpR;
    }

    if (obs.earPivotL && obs.earPivotR) {
      const eLerp = 1 - Math.exp(-deltaTime * 9);
      const tZL = (alerted || startled ? 0.18 : -0.14) + Math.sin(obs.earPhaseL) * 0.06 + twitchL;
      const tZR = (alerted || startled ? -0.18 : 0.14) - Math.sin(obs.earPhaseR) * 0.06 - twitchR;
      obs.earPivotL.rotation.z += (tZL - obs.earPivotL.rotation.z) * eLerp;
      obs.earPivotR.rotation.z += (tZR - obs.earPivotR.rotation.z) * eLerp;
    }

    // 6. Chocalho e cauda em intervalos variados
    if (obs.bellPivot) {
      const bellAmp = startled ? 0.42 * startleK + 0.12 : isCrossing ? 0.28 : alerted ? 0.20 : 0.06;
      const bellSpeed = startled ? 2.4 : isCrossing ? 1.5 : 1.05;
      obs.bellPivot.rotation.z = Math.sin(obs.animPhase * bellSpeed) * bellAmp;
    }

    if (obs.tailPivot) {
      obs.tailBurstTimer -= deltaTime;
      if (obs.tailBurstTimer <= 0) {
        obs.tailBurstDur = 0.6 + Math.random() * 0.9;
        obs.tailBurstTimer = 1.6 + Math.random() * 2.8;
      }
      if (obs.tailBurstDur > 0) {
        obs.tailBurstDur = Math.max(0, obs.tailBurstDur - deltaTime);
      }
      const tailRate = startled ? 14 : alerted ? 7.5 : obs.tailBurstDur > 0 ? 6.2 : 1.6;
      const tailAmp = startled ? 0.56 : alerted ? 0.36 : obs.tailBurstDur > 0 ? 0.44 : 0.07;
      obs.tailPhase += deltaTime * tailRate;
      obs.tailPivot.rotation.z = Math.sin(obs.tailPhase) * tailAmp;
    }

    if (obs.glb) {
      const moving = isCrossing || obs.moveSpeed > 0.05;
      const animSpeed = moving
        ? obs.glb.spec.walkSpeedBase
        : startled
        ? 1.15
        : obs.glb.spec.idleAnimSpeed;
      this._syncGlbAnimalMotion(obs, {
        yaw: obs.bodyPivot.rotation.y,
        pitch: obs.bodyPivot.rotation.x,
        roll: obs.bodyPivot.rotation.z,
        bobY: Math.max(0, obs.bodyPivot.position.y - 0.96),
        animSpeed,
        playAnim: true,
      });
    }
  }

  _updateDonkeyBehavior(obs, deltaTime, sfx, playerX) {
    const z = obs.node.position.z;
    const dxPlayer = playerX - obs.node.position.x;
    const noticing = z < 42 && z > 26;
    const alerted = z < 30 && z > -1.0;

    if (!obs.soundPlayed && z < 36 && z > 6) {
      const played = sfx ? sfx.playDonkeyBray(false, false) !== false : true;
      if (played) {
        obs.soundPlayed = true;
        obs.brayTimer = 0.72;
      }
    }
    if (!obs.reacted && z < 22) {
      obs.reacted = true;
      obs.kickTimer = 0.48;
      this.emitSlideDust(obs.node.position.x, obs.node.position.z + 0.6);
    }
    if (obs.kickTimer > 0) {
      obs.kickTimer = Math.max(0, obs.kickTimer - deltaTime);
    }
    if (obs.brayTimer > 0) {
      obs.brayTimer = Math.max(0, obs.brayTimer - deltaTime);
    }
    if (obs.startleTimer > 0) {
      obs.startleTimer = Math.max(0, obs.startleTimer - deltaTime);
    }

    const startled = obs.startleTimer > 0;
    const startleK = startled ? Math.sin((obs.startleTimer / 0.64) * Math.PI) : 0;
    const kick = obs.kickTimer > 0 ? Math.sin((obs.kickTimer / 0.48) * Math.PI) : 0;

    // 1. Respiração no tronco
    obs.breathPhase += deltaTime * obs.breathRate * (startled ? 1.6 : alerted ? 1.2 : 0.9);
    const breath = Math.sin(obs.breathPhase);
    if (obs.torso) {
      const bAmp = startled ? 0.032 : 0.022;
      obs.torso.scaling.set(1 + breath * bAmp, 1 + breath * bAmp * 0.85, 1);
    }

    // 2. Piscar dos olhos + alerta/susto
    const blink = this._updateAnimalBlink(obs, deltaTime, startled && startleK > 0.35);
    if (obs.eyeL && obs.eyeR) {
      const baseScaleY = startled ? 1 + startleK * 0.22 : alerted ? 1.07 : 1.0;
      const eyeScaleY = Math.max(0.11, baseScaleY * (1 - blink * 0.88));
      obs.eyeL.scaling.set(1, eyeScaleY, 1);
      obs.eyeR.scaling.set(1, eyeScaleY, 1);
    }

    // 3. Corpo e patas (inclinação física no coice + postura viva quando empacado)
    const bodyLerp = 1 - Math.exp(-deltaTime * 9);
    const targetPitch = kick * 0.22;
    const targetYaw = startled ? obs.startleDir * 0.14 * startleK : 0;
    const targetRoll = startled ? -obs.startleDir * 0.12 * startleK : 0;

    obs.bodyPivot.rotation.x += (targetPitch - obs.bodyPivot.rotation.x) * bodyLerp;
    obs.bodyPivot.rotation.y += (targetYaw - obs.bodyPivot.rotation.y) * bodyLerp;
    obs.bodyPivot.rotation.z += (targetRoll - obs.bodyPivot.rotation.z) * bodyLerp;

    if (obs.moveSpeed > 0 && kick <= 0.05) {
      this._animateQuadrupedWalk(obs.legs, obs.animPhase * 1.4, 0.48);
      obs.bodyPivot.position.y = 0.84 + Math.abs(Math.sin(obs.animPhase * 1.4)) * 0.055;
    } else {
      obs.bodyPivot.position.y = 0.84 + breath * 0.008 + kick * 0.04;
      // Leve acomodação quando empacado
      obs.idleStepTimer -= deltaTime;
      if (obs.idleStepTimer <= 0) {
        obs.idleStepDur = 0.36 + Math.random() * 0.2;
        obs.idleStepLeg = obs.idleStepLeg === 0 ? 1 : 0;
        obs.idleStepTimer = 1.7 + Math.random() * 2.4;
      }
      let stepWave = 0;
      if (obs.idleStepDur > 0) {
        obs.idleStepDur = Math.max(0, obs.idleStepDur - deltaTime);
        stepWave = Math.sin(obs.idleStepDur * 9);
      }
      const flStep = obs.idleStepLeg === 0 ? Math.max(0, stepWave) * 0.18 : 0;
      const frStep = obs.idleStepLeg === 1 ? Math.max(0, stepWave) * 0.18 : 0;

      obs.legs.fl.hipPivot.rotation.x = -flStep + breath * 0.02;
      obs.legs.fl.kneePivot.rotation.x = flStep * 1.3;
      obs.legs.fr.hipPivot.rotation.x = -frStep - breath * 0.02;
      obs.legs.fr.kneePivot.rotation.x = frStep * 1.3;
      obs.legs.bl.hipPivot.rotation.x = -breath * 0.015;
      obs.legs.bl.kneePivot.rotation.x = 0;
      obs.legs.br.hipPivot.rotation.x = breath * 0.015;
      obs.legs.br.kneePivot.rotation.x = 0;
    }

    // Coice defensivo com as patas traseiras
    if (kick > 0 && obs.legs?.bl && obs.legs?.br) {
      obs.legs.bl.hipPivot.rotation.x = kick * 0.88;
      obs.legs.br.hipPivot.rotation.x = kick * 0.78;
      obs.legs.bl.kneePivot.rotation.x = -kick * 0.68;
      obs.legs.br.kneePivot.rotation.x = -kick * 0.65;
    }

    // 4. Orelhas longas independentes (radar quando calmo -> atentas -> murchas para trás quando empaca/susto)
    obs.earPhaseL += deltaTime * (alerted ? 3.5 : 1.9);
    obs.earPhaseR += deltaTime * (alerted ? 4.0 : 1.65);

    obs.earTwitchTimerL -= deltaTime;
    if (obs.earTwitchTimerL <= 0) {
      obs.earTwitchDurL = 0.22 + Math.random() * 0.18;
      obs.earTwitchAmpL = 0.24 + Math.random() * 0.22;
      obs.earTwitchTimerL = 1.1 + Math.random() * 2.2;
    }
    let twitchL = 0;
    if (obs.earTwitchDurL > 0) {
      obs.earTwitchDurL = Math.max(0, obs.earTwitchDurL - deltaTime);
      twitchL = Math.sin(obs.earTwitchDurL * 18) * obs.earTwitchAmpL;
    }

    obs.earTwitchTimerR -= deltaTime;
    if (obs.earTwitchTimerR <= 0) {
      obs.earTwitchDurR = 0.22 + Math.random() * 0.18;
      obs.earTwitchAmpR = 0.24 + Math.random() * 0.22;
      obs.earTwitchTimerR = 1.3 + Math.random() * 2.4;
    }
    let twitchR = 0;
    if (obs.earTwitchDurR > 0) {
      obs.earTwitchDurR = Math.max(0, obs.earTwitchDurR - deltaTime);
      twitchR = Math.sin(obs.earTwitchDurR * 20) * obs.earTwitchAmpR;
    }

    if (obs.earPivotL && obs.earPivotR) {
      const eLerp = 1 - Math.exp(-deltaTime * 9.5);
      const targetXL = alerted || startled
        ? 0.56 + startleK * 0.18 + Math.sin(obs.earPhaseL) * 0.06
        : noticing
        ? -0.22 + twitchL * 0.5
        : -0.06 + Math.sin(obs.earPhaseL) * 0.12 + twitchL;
      const targetXR = alerted || startled
        ? 0.52 + startleK * 0.18 + Math.cos(obs.earPhaseR) * 0.06
        : noticing
        ? -0.20 + twitchR * 0.5
        : -0.06 + Math.cos(obs.earPhaseR) * 0.12 + twitchR;

      const targetZL = alerted || startled ? -0.18 : Math.sin(obs.earPhaseL * 0.8) * 0.12;
      const targetZR = alerted || startled ? 0.18 : -Math.cos(obs.earPhaseR * 0.8) * 0.12;

      obs.earPivotL.rotation.x += (targetXL - obs.earPivotL.rotation.x) * eLerp;
      obs.earPivotR.rotation.x += (targetXR - obs.earPivotR.rotation.x) * eLerp;
      obs.earPivotL.rotation.z += (targetZL - obs.earPivotL.rotation.z) * eLerp;
      obs.earPivotR.rotation.z += (targetZR - obs.earPivotR.rotation.z) * eLerp;
    }

    // 5. Cabeça (movimentos sutis + zurro + acompanhamento + susto)
    obs.headPhase += deltaTime * obs.headRate;
    const headLerp = 1 - Math.exp(-deltaTime * 8);
    const brayNod = obs.brayTimer > 0 ? Math.sin(obs.brayTimer * 18) * 0.14 + 0.12 : 0;

    if (obs.headPivot) {
      let targetHeadX;
      let targetHeadY;
      let targetHeadZ;

      if (startled) {
        targetHeadX = 0.20 * startleK;
        targetHeadY = obs.startleDir * 0.40 * startleK;
        targetHeadZ = -obs.startleDir * 0.12 * startleK;
      } else if (alerted || noticing) {
        const lookYaw = Math.max(-0.42, Math.min(0.42, -dxPlayer * 0.20));
        targetHeadX = (alerted ? -0.16 : 0.04) + brayNod + Math.sin(obs.headPhase * 1.4) * 0.05;
        targetHeadY = lookYaw;
        targetHeadZ = -lookYaw * 0.18;
      } else {
        targetHeadX = -0.04 + Math.sin(obs.headPhase) * 0.07 + brayNod;
        targetHeadY = Math.sin(obs.headPhase * 0.6) * 0.15;
        targetHeadZ = Math.sin(obs.headPhase * 0.45) * 0.04;
      }

      obs.headPivot.rotation.x += (targetHeadX - obs.headPivot.rotation.x) * headLerp;
      obs.headPivot.rotation.y += (targetHeadY - obs.headPivot.rotation.y) * headLerp;
      obs.headPivot.rotation.z += (targetHeadZ - obs.headPivot.rotation.z) * headLerp;
    }

    // 6. Cauda com intervalos variados e reação no coice/susto
    if (obs.tailPivot) {
      obs.tailBurstTimer -= deltaTime;
      if (obs.tailBurstTimer <= 0) {
        obs.tailBurstDur = 0.5 + Math.random() * 0.7;
        obs.tailBurstTimer = 1.5 + Math.random() * 2.5;
      }
      if (obs.tailBurstDur > 0) {
        obs.tailBurstDur = Math.max(0, obs.tailBurstDur - deltaTime);
      }
      const tailRate = startled || kick > 0 ? 16 : alerted ? 9 : obs.tailBurstDur > 0 ? 7.5 : 2.2;
      const tailAmp = startled || kick > 0 ? 0.52 : alerted ? 0.34 : obs.tailBurstDur > 0 ? 0.38 : 0.07;
      obs.tailPhase += deltaTime * tailRate;
      obs.tailPivot.rotation.z = Math.sin(obs.tailPhase) * tailAmp;
    }

    if (obs.glb) {
      const running = obs.moveSpeed > 0.05 && kick <= 0.05;
      const animSpeed = running
        ? obs.glb.spec.walkSpeedBase
        : startled || kick > 0
        ? 1.35
        : obs.glb.spec.idleAnimSpeed;
      this._syncGlbAnimalMotion(obs, {
        yaw: obs.bodyPivot.rotation.y,
        pitch: obs.bodyPivot.rotation.x,
        roll: obs.bodyPivot.rotation.z,
        bobY: Math.max(0, obs.bodyPivot.position.y - 0.84),
        animSpeed,
        playAnim: !obs.glb.bones,
      });
      if (obs.glb.bones) {
        const walkAmp = running ? 0.50 : 0.14;
        const walkPhase = running ? obs.animPhase * 1.45 : obs.animPhase * 0.55;
        const headPitch = -brayNod * 1.4 + Math.sin(obs.headPhase) * 0.08;
        const headYaw = obs.headPivot ? obs.headPivot.rotation.y * 0.65 : 0;
        const tailWag = obs.tailPivot ? obs.tailPivot.rotation.z * 0.85 : 0;
        this._animateGlbQuadrupedBones(obs, { walkPhase, walkAmp, kick, headPitch, headYaw, tailWag });
      }
    }
  }

  _updateCarcaraBehavior(obs, deltaTime, sfx, playerX) {
    if (!obs.birdPivot) return;
    const z = obs.node.position.z;
    const dxPlayer = playerX - obs.node.position.x;

    if (!obs.soundPlayed && z < 44 && z > 12) {
      obs.soundPlayed = true;
      sfx?.playBirdCall('carcara');
    }
    if (obs.startleTimer > 0) {
      obs.startleTimer = Math.max(0, obs.startleTimer - deltaTime);
    }

    const startled = obs.startleTimer > 0;
    const startleK = startled ? Math.sin((obs.startleTimer / 0.55) * Math.PI) : 0;

    // Fases de voo: observação/cruzeiro alto (z >= 36) -> mergulho rasante (0.5 < z < 36) -> arremetida (z <= 0.5)
    const inCruise = z >= 36;
    const inSwoop = z < 36 && z > 0.5;
    const inPullUp = z <= 0.5;

    // Alternância natural entre batidas de asa e planar durante o cruzeiro
    obs.glideTimer -= deltaTime;
    if (obs.glideTimer <= 0) {
      obs.isGliding = !obs.isGliding;
      obs.glideTimer = obs.isGliding ? 0.75 + Math.random() * 0.95 : 0.55 + Math.random() * 0.65;
    }

    // Variações suaves de altura, trajetória lateral discreta e inclinação (bank)
    obs.breathPhase += deltaTime * 2.1;
    let targetY = obs.cruiseY + Math.sin(obs.breathPhase) * 0.14;
    let targetOffsetX = Math.sin(obs.breathPhase * 0.75) * 0.22 * obs.bankSign;
    let divePitch = Math.cos(obs.breathPhase) * 0.05;
    let targetBank = Math.cos(obs.breathPhase * 0.75) * 0.14 * obs.bankSign;

    if (inSwoop) {
      targetY = 1.56 + Math.sin(obs.breathPhase * 1.4) * 0.04;
      targetOffsetX = 0;
      divePitch = z > 10 ? 0.24 : -0.05;
      targetBank = Math.max(-0.24, Math.min(0.24, -dxPlayer * 0.07)) + (startled ? -obs.startleDir * 0.34 * startleK : 0);
    } else if (inPullUp) {
      targetY = 2.68;
      targetOffsetX = startled ? obs.startleDir * 0.32 * startleK : 0;
      divePitch = -0.36;
      targetBank = startled ? -obs.startleDir * 0.36 * startleK : obs.bankSign * 0.18;
    }

    const posLerp = 1 - Math.exp(-deltaTime * 5.6);
    const rotLerp = 1 - Math.exp(-deltaTime * 7.5);
    obs.birdPivot.position.y += (targetY - obs.birdPivot.position.y) * posLerp;
    obs.birdPivot.position.x += (targetOffsetX - obs.birdPivot.position.x) * posLerp;
    obs.birdPivot.rotation.x += (divePitch - obs.birdPivot.rotation.x) * rotLerp;
    obs.birdPivot.rotation.z += (targetBank - obs.birdPivot.rotation.z) * rotLerp;

    // Asas: alterna batida e planeio no cruzeiro; planeio tenso no mergulho; batida forte na arremetida
    const activeGliding = (inCruise && obs.isGliding) || (inSwoop && z < 26 && z > 4 && !startled);
    const flapSpeed = inPullUp || startled ? 19.5 : inSwoop ? 12.5 : 13.5;
    obs.tailPhase += deltaTime * flapSpeed;

    const wingLerp = 1 - Math.exp(-deltaTime * 12);
    let targetInL;
    let targetOutL;
    if (activeGliding) {
      const glideSway = Math.sin(obs.breathPhase * 1.6) * 0.06;
      targetInL = (inSwoop ? -0.14 : 0.08) + glideSway;
      targetOutL = (inSwoop ? -0.12 : 0.12) - glideSway * 0.6;
    } else {
      const spread = inPullUp || startled ? 1.25 : 1.0;
      targetInL = Math.sin(obs.tailPhase) * 0.44 * spread;
      targetOutL = Math.sin(obs.tailPhase - 0.55) * 0.38 * spread;
    }

    if (obs.innerWingL && obs.outerWingL) {
      obs.innerWingL.rotation.z += (targetInL - obs.innerWingL.rotation.z) * wingLerp;
      obs.outerWingL.rotation.z += (targetOutL - obs.outerWingL.rotation.z) * wingLerp;
    }
    if (obs.innerWingR && obs.outerWingR) {
      obs.innerWingR.rotation.z += (-targetInL - obs.innerWingR.rotation.z) * wingLerp;
      obs.outerWingR.rotation.z += (-targetOutL - obs.outerWingR.rotation.z) * wingLerp;
    }

    // Cabeça: escaneia o sertão em cruzeiro -> trava olhar estabilizado no Lulinha no rasante
    obs.headPhase += deltaTime * obs.headRate * 1.3;
    const blink = this._updateAnimalBlink(obs, deltaTime, inSwoop);
    if (obs.eyeL && obs.eyeR) {
      const eyeY = Math.max(0.12, (inSwoop ? 1.12 : 1.0) * (1 - blink * 0.88));
      obs.eyeL.scaling.set(1, eyeY, 1);
      obs.eyeR.scaling.set(1, eyeY, 1);
    }

    if (obs.headPivot) {
      const hLerp = 1 - Math.exp(-deltaTime * 10);
      const targetHeadY = inCruise
        ? Math.sin(obs.headPhase) * 0.38
        : Math.max(-0.42, Math.min(0.42, -dxPlayer * 0.18));
      // Estabilização natural da cabeça de rapina compensando parte do pitch/bank do corpo
      const targetHeadX = inCruise ? -0.18 : -obs.birdPivot.rotation.x * 0.55 - 0.08;
      const targetHeadZ = -obs.birdPivot.rotation.z * 0.6;
      obs.headPivot.rotation.x += (targetHeadX - obs.headPivot.rotation.x) * hLerp;
      obs.headPivot.rotation.y += (targetHeadY - obs.headPivot.rotation.y) * hLerp;
      obs.headPivot.rotation.z += (targetHeadZ - obs.headPivot.rotation.z) * hLerp;
    }

    // Cauda em leque e garras
    if (obs.tailPivot) {
      const tailPitch = inSwoop ? -0.18 : inPullUp ? 0.26 : 0.04;
      const tailFan = inSwoop || inPullUp ? 1.24 : 1.0;
      obs.tailPivot.rotation.x += (tailPitch - obs.tailPivot.rotation.x) * rotLerp;
      obs.tailPivot.rotation.z += (-obs.birdPivot.rotation.z * 0.45 - obs.tailPivot.rotation.z) * rotLerp;
      obs.tailPivot.scaling.x += (tailFan - obs.tailPivot.scaling.x) * rotLerp;
    }
    if (obs.talonPivot) {
      const talonAngle = inSwoop && z < 16 ? -0.55 : 0.12;
      obs.talonPivot.rotation.x += (talonAngle - obs.talonPivot.rotation.x) * rotLerp;
    }

    if (obs.groundShadow) {
      const sScale = Math.max(0.55, 1.15 - obs.birdPivot.position.y * 0.18);
      obs.groundShadow.position.x = obs.birdPivot.position.x;
      obs.groundShadow.scaling.set(0.85 * sScale, 0.55 * sScale, 1);
    }

    if (obs.glb) {
      const { motionPivot, bones } = obs.glb;
      motionPivot.position.set(obs.birdPivot.position.x, obs.birdPivot.position.y, 0);
      motionPivot.rotation.set(-obs.birdPivot.rotation.x, 0, obs.birdPivot.rotation.z);
      if (bones) {
        // Offset negativo baixa as asas da pose em V para um voo bem amplo e natural
        const flapIn = activeGliding
          ? -0.24 + Math.sin(obs.breathPhase * 1.6) * 0.06
          : -0.20 + Math.sin(obs.tailPhase) * (inPullUp || startled ? 0.58 : 0.44);
        const flapOut = activeGliding
          ? -0.14 - Math.sin(obs.breathPhase * 1.6) * 0.05
          : -0.10 + Math.sin(obs.tailPhase - 0.55) * (inPullUp || startled ? 0.52 : 0.40);
        const tailPitch = inSwoop ? 0.22 : inPullUp ? -0.24 : 0;
        this._applyGlbBoneOffset(bones.wingLIn, flapIn, 0, 0);
        this._applyGlbBoneOffset(bones.wingRIn, flapIn, 0, 0);
        this._applyGlbBoneOffset(bones.wingLOut, flapOut, 0, 0);
        this._applyGlbBoneOffset(bones.wingROut, flapOut, 0, 0);
        this._applyGlbBoneOffset(bones.tail, tailPitch, 0, 0);
      }
    }
  }

  _updateJararacaBehavior(obs, deltaTime, sfx, playerX) {
    const z = obs.node.position.z;
    obs.snakeStateTimer = Math.max(0, (obs.snakeStateTimer || 0) - deltaTime);
    obs.snakeAttackCooldown = Math.max(0, (obs.snakeAttackCooldown || 0) - deltaTime);
    obs.tailPhase += deltaTime * 8.5;

    if (!obs.soundPlayed && z < 26 && z > 2) {
      obs.soundPlayed = true;
      sfx?.playSnakeHiss();
    }

    // Máquina de estados anatômica local (sem perseguir o jogador)
    if (obs.snakeState === 'ataque') {
      if (obs.snakeStateTimer <= 0) {
        obs.snakeState = 'recuperacao';
        obs.snakeStateTimer = 0.85;
      }
    } else if (obs.snakeState === 'recuperacao') {
      if (obs.snakeStateTimer <= 0) {
        obs.snakeState = 'repouso';
        obs.snakeStateTimer = 1.5;
      }
    } else if (z > 1.2 && z <= 8.0) {
      if (obs.snakeAttackCooldown <= 0 && Math.abs(playerX - obs.node.position.x) < 2.2) {
        obs.snakeState = 'ataque';
        obs.snakeStateTimer = 0.78;
        obs.snakeAttackCooldown = 2.6;
        sfx?.playSnakeHiss();
      } else if (obs.snakeState !== 'alerta') {
        obs.snakeState = 'alerta';
      }
    } else if (z > 8.0 && z <= 21.0) {
      obs.snakeState = 'alerta';
    } else if (z > 21.0) {
      if (obs.snakeStateTimer <= 0) {
        obs.snakeState = obs.snakeState === 'locomocao' ? 'repouso' : 'locomocao';
        obs.snakeStateTimer = 1.6 + Math.random() * 1.4;
      }
    } else if (z <= 1.2) {
      // Ao ser ultrapassada pelo Pedrinho, permanece recolhida na sua posição sem perseguir
      if (obs.snakeState === 'alerta') {
        obs.snakeState = 'recuperacao';
        obs.snakeStateTimer = 0.75;
      }
    }

    if (obs.dangerRing) {
      const showRing = !obs.smashed && z > 0 && obs.snakeState !== 'recuperacao';
      if (obs.dangerRing.isEnabled() !== showRing) {
        obs.dangerRing.setEnabled(showRing);
      }
      if (showRing) {
        const isAlert = obs.snakeState === 'alerta' || obs.snakeState === 'ataque';
        const pulse = 0.96 + Math.sin(obs.tailPhase * (isAlert ? 1.6 : 0.7)) * (isAlert ? 0.09 : 0.04);
        obs.dangerRing.scaling.set(pulse, 1, pulse);
      }
    }

    const aimYaw = z > 1.0 && z < 21.0
      ? Math.max(-0.42, Math.min(0.42, (playerX - obs.node.position.x) * 0.16))
      : 0;

    if (obs.coiledGlb) {
      if (!obs.coiledGlb.root.isEnabled()) obs.coiledGlb.root.setEnabled(true);
      if (obs.glb?.root?.isEnabled()) obs.glb.root.setEnabled(false);

      const isAttack = obs.snakeState === 'ataque';
      const isAlert = obs.snakeState === 'alerta';
      const isRecov = obs.snakeState === 'recuperacao';
      const strikeT = isAttack ? Math.sin((1 - obs.snakeStateTimer / 0.78) * Math.PI) : 0;
      const lungeZ = isAttack ? -strikeT * 0.55 : 0;
      const coilBob = isAlert
        ? 0.05 + Math.sin(obs.tailPhase * 1.4) * 0.03
        : Math.sin(obs.tailPhase * 0.55) * 0.02;
      const pitchX = isAttack ? strikeT * 0.30 : isAlert ? -0.10 : isRecov ? 0.06 : 0;

      obs.coiledGlb.motionPivot.position.set(0, coilBob, lungeZ);
      obs.coiledGlb.motionPivot.rotation.set(pitchX, aimYaw, Math.sin(obs.tailPhase * 0.7) * (isAlert ? 0.05 : 0.02));
      const s = isAttack ? 1.0 + strikeT * 0.10 : isAlert ? 1.04 : 1.0;
      obs.coiledGlb.motionPivot.scaling.setAll(s);
    } else if (obs.glb) {
      const { motionPivot, bones } = obs.glb;
      const isAttack = obs.snakeState === 'ataque';
      const isAlert = obs.snakeState === 'alerta';
      const isCrawl = obs.snakeState === 'locomocao';
      const crawlOffset = isCrawl ? Math.sin(this._time * 2.4 + obs.snakeWanderPhase) * 0.16 : 0;
      const lungeZ = isAttack ? -Math.sin((1 - obs.snakeStateTimer / 0.78) * Math.PI) * 0.34 : 0;

      motionPivot.position.set(crawlOffset, 0, lungeZ);
      motionPivot.rotation.set(0, aimYaw, 0);

      const played = this._playGlbAnimClip(
        obs,
        obs.snakeState,
        obs.snakeState !== 'ataque' && obs.snakeState !== 'recuperacao',
        isAttack ? 1.25 : 1.0
      );

      if (!played && bones) {
        const waveAmp = isCrawl ? 0.24 : isAlert ? 0.10 : 0.05;
        for (let i = 0; i < 8; i++) {
          const entry = bones[`seg${i}`];
          if (!entry) continue;
          const phase = obs.tailPhase - i * 0.78;
          const slither = Math.sin(phase) * (waveAmp * (0.7 + i * 0.05));
          const rearUp = i === 0 ? (isAttack ? 0.35 : isAlert ? 0.22 : 0.04) : 0;
          this._applyGlbBoneOffset(entry, slither, 0, rearUp);
        }
      }
    } else if (obs.bodyPivot) {
      obs.bodyPivot.rotation.y = aimYaw + Math.sin(obs.tailPhase) * 0.16;
    }
  }

  _updateScorpionBehavior(obs, deltaTime, sfx, aggression = 0) {
    const z = obs.node.position.z;
    if (!obs.soundPlayed && z < 32 && z > 2) {
      obs.soundPlayed = true;
      sfx?.playScorpionClick(aggression >= 0.4);
    }

    // Nas Fases 2+, o Escorpião Amarelo avança rápido dando bote frontal
    if (aggression >= 0.30 && z > 2 && z < 18) {
      obs.moveSpeed = Math.max(obs.moveSpeed, 2.2 + aggression * 3.6);
    }

    obs.tailPhase += deltaTime * (7.5 + (obs.snakeWanderPhase % 2.0));
    const tense = z > 0 && z < 18 ? 1 - z / 18 : 0;

    if (obs.dangerRing) {
      const showRing = !obs.smashed;
      if (obs.dangerRing.isEnabled() !== showRing) {
        obs.dangerRing.setEnabled(showRing);
      }
      if (showRing) {
        const pulse = 0.96 + Math.sin(obs.tailPhase * (z < 14 ? 1.6 : 0.7)) * 0.08 * (z < 14 ? 1.0 : 0.45);
        obs.dangerRing.scaling.set(pulse, 1, pulse);
      }
    }

    const p = obs.tailPhase;
    const scuttleX = Math.sin(p * 0.38 + obs.snakeWanderPhase) * (0.14 + tense * 0.08);
    const sway = Math.sin(p * 0.65) * (0.06 + tense * 0.10);
    const strikeProgress = z > 0 && z < 7.0 ? Math.sin((1 - z / 7.0) * Math.PI) : 0;
    const strikeZ = -strikeProgress * 0.36;

    if (obs.glb) {
      const { motionPivot, bones } = obs.glb;
      motionPivot.position.set(scuttleX, 0, strikeZ);
      motionPivot.rotation.set(strikeProgress * 0.16, sway, -sway * 0.22);

      if (bones) {
        const legCycle = Math.sin(p * 2.2);
        this._applyGlbBoneOffset(bones.legsL, legCycle * 0.18, legCycle * 0.12, 0);
        this._applyGlbBoneOffset(bones.legsR, -legCycle * 0.18, -legCycle * 0.12, 0);

        const clawSnap = Math.sin(p * 1.4) * (0.08 + tense * 0.16) + strikeProgress * 0.24;
        this._applyGlbBoneOffset(bones.clawL, 0, clawSnap, clawSnap * 0.35);
        this._applyGlbBoneOffset(bones.clawR, 0, -clawSnap, -clawSnap * 0.35);

        const tailRaise = 0.10 + tense * 0.24 - strikeProgress * 0.42;
        const tailWhip = strikeProgress * 0.58;
        this._applyGlbBoneOffset(bones.tailBase, tailRaise, Math.sin(p * 0.9) * 0.08, 0);
        this._applyGlbBoneOffset(bones.tailMid, tailRaise * 0.8 + tailWhip * 0.5, 0, 0);
        this._applyGlbBoneOffset(bones.tailStinger, -tailRaise * 0.5 + tailWhip, 0, 0);
      }
    } else if (obs.bodyPivot) {
      obs.bodyPivot.position.set(scuttleX, 0.24, strikeZ);
      obs.bodyPivot.rotation.set(strikeProgress * 0.35, sway, 0);
    }
  }

  _updateCascavelBehavior(obs, deltaTime, sfx, playerX = 0, aggression = 0) {
    const z = obs.node.position.z;
    const canChase = this._currentPhaseIndex >= 2 || aggression >= 0.70;
    if (!obs.soundPlayed && z < 30 && z > 1) {
      obs.soundPlayed = true;
      sfx?.playRattlesnake(canChase);
    }

    // Nas Fases 3+, a Cascavel avança e mira levemente na direção do jogador
    if (canChase && z > 2 && z < 15) {
      obs.moveSpeed = Math.max(obs.moveSpeed, 1.6 + aggression * 3.0);
      const dx = playerX - obs.node.position.x;
      const step = Math.min(Math.abs(dx), (1.1 + aggression * 1.4) * deltaTime);
      obs.node.position.x += Math.sign(dx) * step;
    }

    obs.tailPhase += deltaTime * 12.0;
    const tense = z > 0 && z < 18 ? 1 - z / 18 : 0;

    if (obs.dangerRing) {
      const showRing = !obs.smashed;
      if (obs.dangerRing.isEnabled() !== showRing) obs.dangerRing.setEnabled(showRing);
      if (showRing) {
        const pulse = 0.96 + Math.sin(obs.tailPhase * (z < 14 ? 1.7 : 0.7)) * 0.08 * (z < 14 ? 1.0 : 0.45);
        obs.dangerRing.scaling.set(pulse, 1, pulse);
      }
    }

    // Vibração contínua do guizo em pé + preparação e chicotada com o rabo na aproximação
    const t = this._time;
    const rattleFreq = 40 + tense * 22;
    const rattleVibX = Math.sin(t * rattleFreq) * (0.075 + tense * 0.145);
    const rattleVibZ = Math.cos(t * (rattleFreq * 1.15)) * (0.055 + tense * 0.105);

    // Fase do ataque com o rabo entre z=8.5m e 0m (prepara atrás 0..0.34, chicoteia forte para frente 0.34..1.0)
    const whipProgress = z > 0 && z < 8.5 ? Math.min(1, Math.max(0, (8.5 - z) / 8.5)) : 0;
    let whipEnv = 0;
    if (whipProgress > 0 && whipProgress < 0.34) {
      whipEnv = -Math.sin((whipProgress / 0.34) * Math.PI * 0.5) * 0.42;
    } else if (whipProgress >= 0.34) {
      whipEnv = Math.sin(((whipProgress - 0.34) / 0.66) * Math.PI) * 1.0;
      if (!obs.tailWhipSounded && z < 6.0) {
        obs.tailWhipSounded = true;
        sfx?.playRattlesnake(true);
      }
    }

    const idleTailSway = Math.sin(obs.tailPhase * 0.62) * (0.08 + tense * 0.09);
    const strikeZ = whipProgress >= 0.25
      ? -Math.sin(((whipProgress - 0.25) / 0.75) * Math.PI) * 0.34
      : 0;

    if (obs.glb) {
      const { motionPivot, bones } = obs.glb;
      const bodyTurn = Math.sin(obs.tailPhase * 0.42) * 0.07 + whipEnv * 0.14;
      motionPivot.position.set(0, 0, strikeZ);
      motionPivot.rotation.set(0, bodyTurn, 0);

      if (bones) {
        const aimDir = Math.max(-0.35, Math.min(0.35, (playerX - obs.node.position.x) * 0.18));
        this._applyGlbBoneOffset(
          bones.head,
          Math.sin(obs.tailPhase * 0.5) * 0.09 + aimDir * (0.4 + tense * 0.6),
          0,
          Math.max(-0.12, -whipEnv * 0.18 + Math.sin(obs.tailPhase * 0.8) * 0.06)
        );
        // Em cascavel.glb (rotY=-0.58): +rx/-rz chicoteia o rabo erguido para frente na direção do Pedrinho
        this._applyGlbBoneOffset(
          bones.tail,
          whipEnv * 0.36 + idleTailSway * 0.45,
          0,
          -whipEnv * 0.52 + idleTailSway * 0.35
        );
        this._applyGlbBoneOffset(
          bones.rattle,
          rattleVibX + whipEnv * 0.22,
          0,
          rattleVibZ - whipEnv * 0.24
        );
      } else {
        const rattleJitter = Math.sin(t * 58) * (0.015 + tense * 0.032);
        motionPivot.position.set(rattleJitter, 0, strikeZ);
      }
    } else if (obs.bodyPivot) {
      const rattleJitter = Math.sin(t * 58) * (0.015 + tense * 0.032);
      const rattleRoll = Math.sin(t * 46) * (0.04 + tense * 0.08);
      obs.bodyPivot.position.set(rattleJitter, 0.14, strikeZ);
      obs.bodyPivot.rotation.set(0, 0, rattleRoll);
    }
  }

  _sweptDistanceToZero(prevZ, currZ) {
    if ((prevZ >= 0 && currZ <= 0) || (prevZ <= 0 && currZ >= 0)) return 0;
    return Math.min(Math.abs(prevZ), Math.abs(currZ));
  }

  _updateSpeciesBehavior(obs, deltaTime, sfx, playerX = 0, aggression = 0) {
    obs.animPhase += deltaTime * 8;

    if (obs.type === 'cow') {
      this._updateCowBehavior(obs, deltaTime, sfx, playerX);
      return;
    }

    if (obs.type === 'donkey' || obs.type === 'jumento_branco') {
      this._updateDonkeyBehavior(obs, deltaTime, sfx, playerX);
      return;
    }

    if (obs.type === 'goat') {
      this._updateGoatBehavior(obs, deltaTime, sfx, playerX);
      return;
    }

    if (obs.type === 'carcara_swoop') {
      this._updateCarcaraBehavior(obs, deltaTime, sfx, playerX);
      return;
    }

    if (obs.type === 'jararaca') {
      this._updateJararacaBehavior(obs, deltaTime, sfx, playerX);
      return;
    }

    if (obs.type === 'escorpiao') {
      this._updateScorpionBehavior(obs, deltaTime, sfx, aggression);
      return;
    }

    if (obs.type === 'cascavel') {
      this._updateCascavelBehavior(obs, deltaTime, sfx, playerX, aggression);
      return;
    }

    if (obs.type === 'branch' && obs.foliagePivot) {
      obs.foliagePivot.rotation.z = Math.sin(this._time * 2.2 + obs.animPhase * 0.15) * 0.04;
    }

    if (obs.type === 'hole' && obs.tatu && obs.tatu.enabled) {
      const tu = obs.tatu;
      const z = obs.node.position.z;
      if (tu.state === 'idle') {
        tu.root.position.y = 0.02 + Math.abs(Math.sin(this._time * 3.5 + obs.animPhase)) * 0.025;
        tu.orient.rotation.y = Math.sin(this._time * 2.2 + obs.animPhase) * 0.16;
        if (z < 13.5 && z > 1.0) {
          tu.state = 'running';
          tu.t = 0;
        }
      } else if (tu.state === 'running') {
        tu.t = Math.min(1, tu.t + deltaTime * 2.1);
        const k = tu.t * tu.t * (3 - 2 * tu.t);
        const curX = tu.startX * (1 - k);
        const curZ = tu.startZ * (1 - k);
        tu.root.position.set(curX, 0.02 + Math.abs(Math.sin(this._time * 22)) * 0.09, curZ);
        // No tatu.glb no Babylon o focinho aponta para -X local: rotY = atan2(-curZ, curX) alinha -X direto ao buraco (0,0,0)
        const dirYaw = Math.atan2(-curZ, curX);
        tu.root.rotation.y = dirYaw;
        tu.orient.rotation.x = Math.sin(this._time * 24) * 0.10;
        if (tu.t >= 1) {
          tu.state = 'diving';
          tu.t = 0;
        }
      } else if (tu.state === 'diving') {
        tu.t = Math.min(1, tu.t + deltaTime * 3.2);
        const k = tu.t * tu.t;
        tu.root.position.set(0, 0.02 - k * 0.88, 0);
        // Rotação +Z inclina o focinho (-X) para baixo mergulhando de cabeça no buraco
        tu.orient.rotation.z = k * 0.85;
        tu.orient.scaling.setAll(Math.max(0.12, 0.95 * (1 - k * 0.78)));
        if (tu.t >= 1) {
          tu.state = 'hidden';
          tu.root.setEnabled(false);
        }
      }
    }

    if ((obs.type === 'porteira' || obs.type === 'branch') && obs.asaBranca && obs.asaBranca.enabled) {
      const ab = obs.asaBranca;
      const z = obs.node.position.z;
      if (ab.state === 'perched') {
        if (!ab.calledPerched && z < 35 && z > 22) {
          ab.calledPerched = true;
          if (Math.random() < 0.55) {
            sfx?.playAsaBrancaCall(false);
          }
        }
        // Quando o Pedrinho se aproxima, a Asa-Branca solta seu canto forte e voa para o céu!
        if (z <= 21.5 && z > 0.5) {
          ab.state = 'flying';
          ab.t = 0;
          ab.perchAnim?.stop();
          ab.flyAnim?.start(true, 1.48);
          sfx?.playAsaBrancaTakeoff();
        }
      } else if (ab.state === 'flying') {
        ab.t += deltaTime;
        const t = ab.t;
        const turnK = Math.min(1, t / 0.34);
        const smoothTurn = turnK * turnK * (3 - 2 * turnK);
        const targetYaw = Math.PI / 2 + ab.flySide * 0.54;
        const deltaYaw = Math.atan2(Math.sin(targetYaw - ab.startRotY), Math.cos(targetYaw - ab.startRotY));
        ab.root.rotation.y = ab.startRotY + deltaYaw * smoothTurn;
        ab.root.position.set(
          ab.startX + ab.flySide * (2.8 * t + 1.35 * t * t),
          ab.startY + 3.5 * t + 2.2 * t * t,
          4.2 * t + 2.5 * t * t
        );
        ab.motionPivot.rotation.z = -ab.flySide * 0.24 * Math.min(1, t * 3.0);
        if (t > 2.4 || ab.root.position.y > 14) {
          ab.state = 'done';
          ab.flyAnim?.stop();
          ab.root.setEnabled(false);
        }
      }
    }
  }

  reset() {
    this._distSinceLastWave = 0;
    this._sertaoRecentQueue = [];
    this._nextWaveGap = 16;
    this._distSincePowerup = 0;
    this._nextPowerupGap = 185 + Math.random() * 85;
    this._distSinceFruit = 0;
    this._nextFruitGap = 165 + Math.random() * 210;
    this._dendeSpawnedInRun = false;
    this._cartSpawnedInRun = false;
    this._waterSpawnedInRun = false;
    this._allowWaterInRun = Math.random() < 0.58;
    this._autoRocketTimer = 0;
    this._lastPowerupType = '';
    this._lastWaveSig = '';
    this._sertaoRecentQueue = [];
    this._tutorialIndex = 0;
    for (const obs of this.obstacles) {
      obs.active = false;
      obs.smashed = false;
      obs.smashLife = 0;
      obs.nearMissed = false;
      obs.animalReactedNear = false;
      obs.soundPlayed = false;
      obs.tailWhipSounded = false;
      obs.reacted = false;
      obs.kickTimer = 0;
      obs.pawTimer = 0;
      obs.hopPhase = 0;
      obs.startleTimer = 0;
      obs.landBounceTimer = 0;
      obs.brayTimer = 0;
      obs.pawDustDone = false;
      obs.snakeState = 'repouso';
      obs.snakeStateTimer = 0;
      obs.snakeAttackCooldown = 0;
      obs.activeAnimKey = null;
      obs.node.rotation.setAll(0);
      this._stopGlbAnim(obs);
      this._resetGlbBones(obs);
      obs.node.setEnabled(false);
    }
    this._cascadeSeq = 0;
    for (const coin of this.coins) {
      coin.active = false;
      coin.flyingToBag = false;
      coin.bagFlightT = 0;
      coin.bagTrailTimer = 0;
      coin.node.rotation.setAll(0);
      coin.node.scaling.setAll(coin.baseScale || 1);
      coin.node.setEnabled(false);
    }
    for (const pu of this.powerups) {
      pu.active = false;
      pu.flyingToBag = false;
      pu.bagFlightT = 0;
      pu.node.scaling.setAll(1);
      pu.node.setEnabled(false);
    }
    for (const sp of this.coinSparks) {
      sp.active = false;
      sp.mesh.setEnabled(false);
    }
    for (const d of this.dustPuffs) {
      d.active = false;
      d.mesh.setEnabled(false);
    }
  }

  _launchSmashedObstacle(obs, playerX, isCartSmash = false) {
    obs.smashed = true;
    obs.smashLife = 0;
    const awayDir = Math.sign(obs.node.position.x - playerX) || (Math.random() < 0.5 ? -1 : 1);
    const boost = isCartSmash ? 1.38 : 1.0;
    obs.smashVel.set(awayDir * (7.5 + Math.random() * 4.0) * boost, (9.5 + Math.random() * 3.5) * boost, (16 + Math.random() * 8) * boost);
    obs.smashSpin.set((Math.random() - 0.5) * 14, awayDir * (10 + Math.random() * 6), -awayDir * (9 + Math.random() * 6));
    if (obs.dangerRing) obs.dangerRing.setEnabled(false);
    if (obs.asaBranca?.root) {
      obs.asaBranca.perchAnim?.stop();
      obs.asaBranca.flyAnim?.stop();
      obs.asaBranca.root.setEnabled(false);
    }
    if (isCartSmash) {
      this.emitCartSmashBurst(obs.node.position);
    } else {
      this.emitShieldBurst(obs.node.position);
    }
  }

  update(
    deltaTime,
    speed,
    distanceMeters,
    lulinha,
    sfx,
    onCoinCollected,
    onCollision,
    onNearMiss,
    powerupState = null,
    onPowerupCollected = null,
    onShieldAbsorb = null,
    onObstacleSmashed = null,
    onAutoJumpNeeded = null,
    onSnakeChaseStart = null,
    onSnakeChaseEnd = null,
    onAnimalScared = null
  ) {
    this._time += deltaTime;
    this._currentPhaseIndex = Number(powerupState?.phaseIndex) || 0;
    const aggression = Math.max(0, Math.min(1, Number(powerupState?.aggressionLevel) || 0));
    const tier = Math.max(1, Math.floor(distanceMeters / 500) + 1 + Math.round(aggression * 2));
    const hasShield = Boolean(powerupState?.hasShield);
    const hasMagnet = Boolean(powerupState?.hasMagnet);
    const hasTurbo = Boolean(powerupState?.hasTurbo);
    const canSmash = Boolean(powerupState?.canSmash);
    const hasCart = Boolean(powerupState?.hasCart);
    const isMounted = Boolean(powerupState?.isMounted);
    const hasDog = Boolean(powerupState?.hasDog);
    const hasDoubleJump = Boolean(powerupState?.hasDoubleJump);
    const invulnerable = Boolean(powerupState?.invulnerable);
    const getGroundInfo = typeof powerupState?.getGroundInfo === 'function' ? powerupState.getGroundInfo : null;
    const getSegmentInfo = typeof powerupState?.getSegmentInfo === 'function' ? powerupState.getSegmentInfo : null;
    this._lastGetSegmentInfo = getSegmentInfo;
    const playerGroundY = Number(powerupState?.playerGroundY) || 0;
    const playerGroundInfo = powerupState?.playerGroundInfo || null;
    this._autoRocketTimer = Math.max(0, this._autoRocketTimer - deltaTime);

    const isTutorial = Boolean(powerupState?.isTutorial);
    const tutorialScript = powerupState?.tutorialScript;
    const tutorialHorizon = Number(powerupState?.tutorialHorizon) || 88;

    if (isTutorial && Array.isArray(tutorialScript)) {
      while (
        this._tutorialIndex < tutorialScript.length &&
        distanceMeters >= tutorialScript[this._tutorialIndex].reachDist - tutorialHorizon
      ) {
        this._spawnTutorialEvent(tutorialScript[this._tutorialIndex], distanceMeters);
        this._tutorialIndex += 1;
      }
    } else {
      this._distSinceLastWave += speed * deltaTime;
      this._distSincePowerup += speed * deltaTime;
      this._distSinceFruit += speed * deltaTime;
      if (this._distSinceLastWave >= this._nextWaveGap) {
        this._distSinceLastWave = 0;
        // Espaçamento baseado em tempo de voo/reação (garante pouso + visibilidade em todas as fases)
        const targetWaveTimeSec = Math.max(1.42, 2.05 - aggression * 0.48 - Math.max(0, tier - 1) * 0.08);
        const baseGap = Math.max(27.0, speed * targetWaveTimeSec);
        const spawnSegInfo = getSegmentInfo ? getSegmentInfo(104) : null;
        const earlySertaoBreather =
          spawnSegInfo?.biome === 'sertao_brabo' && spawnSegInfo?.regionId === 'caatinga_aberta' ? 4.5 : 0;
        const extraGap = this._spawnWave(tier, distanceMeters, spawnSegInfo) || 0;
        this._nextWaveGap = baseGap + earlySertaoBreather + extraGap + Math.random() * 5.0;
      }
    }

    const moveZ = speed * deltaTime;
    const playerX = lulinha.root.position.x;
    const targetLaneX = typeof powerupState?.targetLaneX === 'number' ? powerupState.targetLaneX : playerX;
    const playerY = lulinha.root.position.y;
    const playerAboveGround = Math.max(0, playerY - playerGroundY);
    const isSliding = lulinha.state === 'slide';
    const bagPos = lulinha.getBackpackWorldPosition
      ? lulinha.getBackpackWorldPosition()
      : new Vector3(playerX, playerY + (isSliding ? 0.56 : 0.90), -0.21);

    if (isSliding && Math.random() < deltaTime * 22) {
      this.emitSlideDust(playerX);
    }
    if ((hasTurbo || canSmash) && Math.random() < deltaTime * (canSmash ? 20 : 16)) {
      const spark = this._acquireSpark();
      if (spark) {
        spark.active = true;
        spark.life = 0.08;
        spark.mesh.position.set(playerX + (Math.random() - 0.5) * 0.55, playerY + 0.35, -0.35);
        spark.mesh.scaling.setAll(canSmash ? 0.9 : 0.72);
        spark.mesh.setEnabled(true);
        spark.vel.set((Math.random() - 0.5) * 1.6, 0.9 + Math.random() * 0.9, -5.8);
      }
    }
    if (isMounted && playerY < 0.1) {
      sfx?.playHorseHoof();
      if (Math.random() < deltaTime * 15) {
        this.emitSlideDust(playerX, -0.5);
      }
    }

    // Power-ups 3D flutuantes e coleta em cascata alta (arco Bézier cúbico subindo até o céu e mergulhando na mochila!)
    for (const pu of this.powerups) {
      if (!pu.active) continue;

      if (pu.flyingToBag) {
        pu.bagFlightT += deltaTime / 0.86;
        const t = Math.min(1, pu.bagFlightT);
        const inv = 1 - t;
        const inv2 = inv * inv;
        const t2 = t * t;
        const baseSweep = bagPos.x > 1.0 ? 0.72 : bagPos.x < -1.0 ? 1.85 : 1.45;
        const peakH = 4.45;
        const p0 = pu.bagStartPos;
        const p1x = bagPos.x - 0.12;
        const p1y = bagPos.y + peakH * 1.24;
        const p1z = bagPos.z + 0.35;
        const p2x = bagPos.x + baseSweep;
        const p2y = bagPos.y + peakH * 1.14;
        const p2z = bagPos.z - 0.05;
        pu.node.position.set(
          inv2 * inv * p0.x + 3 * inv2 * t * p1x + 3 * inv * t2 * p2x + t2 * t * bagPos.x,
          inv2 * inv * p0.y + 3 * inv2 * t * p1y + 3 * inv * t2 * p2y + t2 * t * bagPos.y,
          inv2 * inv * p0.z + 3 * inv2 * t * p1z + 3 * inv * t2 * p2z + t2 * t * bagPos.z
        );
        if (pu.spinRoot) {
          pu.spinRoot.rotation.y += deltaTime * 14;
        }
        const sCurve = t < 0.68
          ? 1.0 + Math.sin((t / 0.68) * Math.PI) * 0.16
          : Math.max(0.24, 1.0 - ((t - 0.68) / 0.32) * 0.76);
        pu.node.scaling.setAll(sCurve);
        if (t >= 1) {
          this.emitCoinBurst(bagPos, 'gold');
          lulinha.triggerBackpackPop?.(1.35);
          pu.active = false;
          pu.flyingToBag = false;
          pu.bagFlightT = 0;
          pu.node.scaling.setAll(1);
          pu.node.setEnabled(false);
        }
        continue;
      }

      const prevPuZ = pu.node.position.z;
      pu.node.position.z -= moveZ;
      pu.phase += deltaTime * 3.6;
      if (pu.spinRoot) {
        pu.spinRoot.rotation.y = pu.phase;
      }
      const puGroundY = getGroundInfo ? getGroundInfo(pu.node.position.z, pu.node.position.x).y : 0;
      pu.node.position.y = puGroundY + pu.baseY + Math.sin(pu.phase * 1.1) * 0.14;

      const hitY = Math.abs(pu.node.position.y - (playerY + (isSliding ? 0.55 : 0.95))) < 1.05;
      const dzPu = this._sweptDistanceToZero(prevPuZ, pu.node.position.z);
      if (dzPu < 1.05 && Math.abs(pu.node.position.x - playerX) < 0.95 && hitY) {
        pu.flyingToBag = true;
        pu.bagFlightT = 0;
        pu.bagStartPos.copyFrom(pu.node.position);
        onPowerupCollected?.(pu.type, pu.fruitInfo || null);
      } else if (hasMagnet && pu.node.position.z > -1.0 && pu.node.position.z < 16) {
        // Ímã da mochila puxa frutas e itens diretamente para cima/costas do Lulinha!
        const dxP = bagPos.x - pu.node.position.x;
        const dyP = bagPos.y + 0.35 - pu.node.position.y;
        const dzP = bagPos.z - pu.node.position.z;
        const pullP = 1 - Math.exp(-deltaTime * 9.5);
        pu.node.position.x += dxP * pullP;
        pu.node.position.y += dyP * pullP;
        pu.node.position.z += dzP * Math.min(0.42, pullP * 0.65);
      } else if (pu.node.position.z < -10) {
        pu.active = false;
        pu.node.scaling.setAll(1);
        pu.node.setEnabled(false);
      }
    }

    // Coleta de moedas em EFEITO CASCATA ALTA (sobe até o céu, curva pela direita e mergulha na mochila!)
    const targetCoinY = playerY + (isSliding ? 0.5 : 0.9);
    for (const coin of this.coins) {
      if (!coin.active) continue;

      if (coin.flyingToBag) {
        coin.bagFlightT += deltaTime / 0.84;
        const t = Math.min(1, coin.bagFlightT);
        const inv = 1 - t;
        const inv2 = inv * inv;
        const t2 = t * t;
        const baseSweep = bagPos.x > 1.0 ? 0.68 : bagPos.x < -1.0 ? 1.85 : 1.45;
        const sideSweep = baseSweep + coin.bagSideOffset;
        const p0 = coin.bagStartPos;
        const p1x = bagPos.x - 0.10;
        const p1y = bagPos.y + coin.bagPeakH * 1.24;
        const p1z = bagPos.z + 0.35;
        const p2x = bagPos.x + sideSweep;
        const p2y = bagPos.y + coin.bagPeakH * 1.14;
        const p2z = bagPos.z - 0.05;
        coin.node.position.set(
          inv2 * inv * p0.x + 3 * inv2 * t * p1x + 3 * inv * t2 * p2x + t2 * t * bagPos.x,
          inv2 * inv * p0.y + 3 * inv2 * t * p1y + 3 * inv * t2 * p2y + t2 * t * bagPos.y,
          inv2 * inv * p0.z + 3 * inv2 * t * p1z + 3 * inv * t2 * p2z + t2 * t * bagPos.z
        );
        coin.node.rotation.y += deltaTime * 14;
        coin.node.rotation.x = Math.sin(t * Math.PI) * 0.25;
        const bScale = coin.baseScale || 1;
        const sCurve = t < 0.68
          ? bScale * (1.02 + Math.sin((t / 0.68) * Math.PI) * 0.16)
          : bScale * Math.max(0.24, 1.02 - ((t - 0.68) / 0.32) * 0.78);
        coin.node.scaling.setAll(sCurve);

        // Rastro brilhante desenhando o arco da cascata no céu azul!
        coin.bagTrailTimer -= deltaTime;
        if (coin.bagTrailTimer <= 0 && t < 0.94) {
          coin.bagTrailTimer = 0.052;
          this.emitBagPullSparks(coin.node.position, bagPos, 1, coin.tier);
        }

        if (t >= 1) {
          if (coin.tier !== 'gold') {
            this.emitCoinBurst(bagPos, coin.tier);
          } else {
            this.emitBagPullSparks(bagPos, bagPos, 3, 'gold');
          }
          lulinha.triggerBackpackPop?.(coin.tier === 'gold' ? 0.95 : 1.25);
          coin.active = false;
          coin.flyingToBag = false;
          coin.bagFlightT = 0;
          coin.bagTrailTimer = 0;
          coin.node.rotation.setAll(0);
          coin.node.scaling.setAll(coin.baseScale || 1);
          coin.node.setEnabled(false);
        }
        continue;
      }

      const prevCoinZ = coin.node.position.z;
      coin.node.position.z -= moveZ;
      coin.phase += deltaTime * 3.8;
      coin.node.rotation.y = coin.phase;
      coin.node.rotation.x = 0;
      const bScale = coin.baseScale || 1;

      if (hasMagnet && coin.node.position.z > -2.5 && coin.node.position.z < 22) {
        const dxC = bagPos.x - coin.node.position.x;
        const dyC = bagPos.y + 0.45 - coin.node.position.y;
        const dzC = bagPos.z - coin.node.position.z;
        const pull = 1 - Math.exp(-deltaTime * 13);
        coin.node.position.x += dxC * pull;
        coin.node.position.y += dyC * pull;
        coin.node.position.z += dzC * Math.min(0.55, pull * 0.72);
        const distBag = Math.hypot(dxC, dyC, dzC);
        coin.node.scaling.setAll(bScale * Math.max(0.68, Math.min(1.0, distBag / 1.8)));
      } else {
        coin.node.scaling.setAll(bScale);
        const coinGroundY = getGroundInfo ? getGroundInfo(coin.node.position.z, coin.node.position.x).y : 0;
        coin.node.position.y = coinGroundY + coin.baseY + Math.sin(coin.phase * 0.8) * 0.08;
      }

      const hitY = Math.abs(coin.node.position.y - targetCoinY) < 1.35;
      const collectRadiusX = hasMagnet ? 1.55 : 1.0;
      const collectRadiusZ = hasMagnet ? 1.65 : 0.95;
      const dzCoin = this._sweptDistanceToZero(prevCoinZ, coin.node.position.z);
      if (dzCoin < collectRadiusZ && Math.abs(coin.node.position.x - playerX) < collectRadiusX && hitY) {
        const seq = this._cascadeSeq++;
        coin.flyingToBag = true;
        coin.bagFlightT = 0;
        coin.bagStartPos.copyFrom(coin.node.position);
        // Fita coesa de cascata alta pela direita (sobe mais alto no céu antes de cair na mochila!)
        coin.bagSideOffset = ((seq % 3) - 1) * 0.14;
        coin.bagPeakH = 4.25 + (seq % 3) * 0.28;
        coin.bagTrailTimer = 0.03;
        onCoinCollected?.(coin.value || 1, coin.tier || 'gold');
      } else if (coin.node.position.z < -10) {
        coin.active = false;
        coin.node.scaling.setAll(bScale);
        coin.node.setEnabled(false);
      }
    }

    let imminentDanger = 0;
    let shouldAutoJump = false;
    let shouldAutoDoubleBoost = false;

    // Verificação direta da passagem em córrego sem pinguela (caminhos sem ponte exigem salto!)
    if (playerGroundInfo?.inWaterHazard) {
      if (playerAboveGround < 0.36 && !invulnerable) {
        if (isMounted || canSmash || hasDoubleJump) {
          shouldAutoJump = true;
          shouldAutoDoubleBoost = hasDoubleJump && !isMounted && playerAboveGround >= 0.15;
        } else if (hasShield) {
          this.emitShieldBurst(lulinha.root.position);
          lulinha.setDangerLevel?.(0);
          onShieldAbsorb?.('rio_fundo');
        } else {
          lulinha.setDangerLevel?.(0);
          onCollision?.('rio_fundo');
          return;
        }
      }
    } else if (getGroundInfo && (isMounted || hasDoubleJump || canSmash || hasCart)) {
      const lookAheadFar = getGroundInfo(5.5, targetLaneX);
      const lookAheadNear = getGroundInfo(3.0, targetLaneX);
      if ((lookAheadFar?.inWaterHazard || lookAheadNear?.inWaterHazard) && playerAboveGround < 0.25) {
        shouldAutoJump = true;
      }
    }

    for (const obs of this.obstacles) {
      if (!obs.active) continue;

      if (obs.smashed) {
        obs.smashLife += deltaTime;
        obs.node.position.x += obs.smashVel.x * deltaTime;
        obs.node.position.y += obs.smashVel.y * deltaTime;
        obs.node.position.z += obs.smashVel.z * deltaTime;
        obs.smashVel.y -= 28 * deltaTime;
        obs.node.rotation.x += obs.smashSpin.x * deltaTime;
        obs.node.rotation.y += obs.smashSpin.y * deltaTime;
        obs.node.rotation.z += obs.smashSpin.z * deltaTime;
        if (obs.smashLife >= 0.72 || obs.node.position.y < -3) {
          obs.active = false;
          obs.smashed = false;
          obs.node.rotation.setAll(0);
          this._stopGlbAnim(obs);
          obs.node.setEnabled(false);
        }
        continue;
      }

      const prevObsZ = obs.node.position.z;
      obs.node.position.z -= (speed + obs.moveSpeed) * deltaTime;
      const obsGroundInfo = getGroundInfo ? getGroundInfo(obs.node.position.z, obs.node.position.x) : null;
      const obsGroundY = obsGroundInfo ? obsGroundInfo.y : 0;
      if (obs.type === 'hole' || obs.type === 'erosao_buraco' || obs.type === 'lama_atolada') {
        obs.node.position.y = obsGroundY + 0.04;
        obs.node.rotation.x = -(obsGroundInfo?.slope || 0);
      } else {
        obs.node.position.y = obsGroundY;
      }
      this._updateSpeciesBehavior(obs, deltaTime, sfx, playerX, aggression);

      const zObs = obs.node.position.z;

      // Cachorro amigo Boca-preta-sertanejo espanta animais do caminho antes de Lulinha chegar!
      if (hasDog && zObs > 1.5 && zObs < 24) {
        if (
          obs.type === 'cow' ||
          obs.type === 'donkey' ||
          obs.type === 'jumento_branco' ||
          obs.type === 'goat' ||
          obs.type === 'carcara_swoop' ||
          obs.type === 'jararaca' ||
          obs.type === 'escorpiao' ||
          obs.type === 'cascavel'
        ) {
          sfx?.playDogBark();
          sfx?.playAnimalStartled(obs.type);
          this.emitSlideDust(obs.node.position.x, zObs);
          this._launchSmashedObstacle(obs, playerX);
          onAnimalScared?.(obs.type);
          continue;
        }
      }

      const dz = this._sweptDistanceToZero(prevObsZ, zObs);
      const dx = Math.abs(obs.node.position.x - playerX);
      const dxTarget = Math.abs(obs.node.position.x - targetLaneX);

      // Sensor antecipado calibrado pela velocidade: montaria ou Foguete Pulo Duplo saltam automaticamente sobre obstáculos!
      const mountLookahead = Math.max(10.0, (speed + obs.moveSpeed) * 0.48);
      const isTallGround =
        obs.type === 'cow' ||
        obs.type === 'donkey' ||
        obs.type === 'jumento_branco' ||
        obs.type === 'mandacaru' ||
        obs.type === 'rocha_sertao' ||
        obs.type === 'carroca_velha';
      const isOverheadObs =
        obs.type === 'porteira' ||
        obs.type === 'branch' ||
        obs.type === 'carcara_swoop' ||
        obs.type === 'passagem_rochosa';
      const onPath = dx < 1.25 || dxTarget < 1.05;
      const playerAboveObs = playerY - obsGroundY;

      if (isMounted && zObs > 1.2 && zObs < mountLookahead && onPath) {
        shouldAutoJump = true;
      } else if (hasDoubleJump && !isMounted && !canSmash && onPath) {
        if (!isOverheadObs) {
          if (playerAboveObs < 0.25 && zObs > 1.2 && zObs < mountLookahead) {
            shouldAutoJump = true;
          } else if (
            this._autoRocketTimer <= 0 &&
            playerAboveObs >= 0.35 &&
            zObs > 0.2 &&
            zObs < 7.8 &&
            playerAboveObs < (isTallGround ? 2.55 : 1.45)
          ) {
            shouldAutoJump = true;
            shouldAutoDoubleBoost = true;
          }
        } else if (!isSliding) {
          if (playerAboveObs < 0.25 && zObs > 0.9 && zObs < 6.2) {
            shouldAutoJump = true;
          } else if (this._autoRocketTimer <= 0 && playerAboveObs >= 0.38 && zObs > 0.2 && zObs < 6.8 && playerAboveObs < 2.25) {
            shouldAutoJump = true;
            shouldAutoDoubleBoost = true;
          }
        }
      } else if (
        canSmash &&
        (obs.type === 'hole' || obs.type === 'lama_atolada' || obs.type === 'erosao_buraco') &&
        zObs > 1.2 &&
        zObs < 9.5 &&
        dx < 1.05
      ) {
        shouldAutoJump = true;
      }

      // Antecipação de perigo imediato na mesma faixa (alimenta expressão facial coerente do Lulinha)
      if (zObs > 1.0 && zObs < 11.5 && dx < 0.85) {
        const threat = 1 - (zObs - 1.0) / 10.5;
        if (threat > imminentDanger) {
          imminentDanger = threat;
        }
      }

      const isGroundHazard = obs.type === 'hole' || obs.type === 'lama_atolada' || obs.type === 'erosao_buraco';
      const isSnakeObs = obs.type === 'jararaca' || obs.type === 'cascavel';
      const zHitWindow = isGroundHazard ? 0.78 : isSnakeObs ? 0.74 : 0.85;
      const xHitWindow = isSnakeObs ? 0.72 : 0.88;
      if (dz < zHitWindow && dx < xHitWindow) {
        let hit = false;
        if (obs.type === 'rock' || obs.type === 'raiz_retorcida' || obs.type === 'tronco_caido') {
          hit = playerAboveObs < 0.78;
        } else if (obs.type === 'jararaca') {
          hit = playerAboveObs < 0.64;
        } else if (obs.type === 'escorpiao') {
          hit = playerAboveObs < 0.84;
        } else if (obs.type === 'cascavel') {
          hit = playerAboveObs < 0.62;
        } else if (obs.type === 'cactus_low') {
          hit = playerAboveObs < 0.80;
        } else if (isGroundHazard) {
          hit = playerAboveObs < 0.43;
        } else if (obs.type === 'goat') {
          const bodyTop = Math.min(1.12, (obs.bodyPivot?.position?.y || 0.56) + 0.38);
          hit = playerAboveObs < bodyTop;
        } else if (
          obs.type === 'cow' ||
          obs.type === 'donkey' ||
          obs.type === 'jumento_branco' ||
          obs.type === 'rocha_sertao' ||
          obs.type === 'carroca_velha'
        ) {
          hit = playerAboveObs < 1.92;
        } else if (obs.type === 'mandacaru') {
          hit = playerAboveObs < 1.95;
        } else if (obs.type === 'porteira' || obs.type === 'branch' || obs.type === 'carcara_swoop' || obs.type === 'passagem_rochosa') {
          hit = !isSliding && playerAboveObs < 1.98;
        }

        if (hit) {
          if (hasCart) {
            if (isGroundHazard) {
              shouldAutoJump = true;
            } else if (
              obs.type === 'rock' ||
              obs.type === 'rocha_sertao' ||
              obs.type === 'tronco_caido' ||
              obs.type === 'raiz_retorcida' ||
              obs.type === 'carroca_velha' ||
              obs.type === 'cactus_low' ||
              obs.type === 'mandacaru' ||
              obs.type === 'porteira' ||
              obs.type === 'branch' ||
              obs.type === 'passagem_rochosa'
            ) {
              this._launchSmashedObstacle(obs, playerX, true);
              onObstacleSmashed?.(obs.type, true);
            } else {
              // Animais da pista são espantados com segurança para o lado sem ferir nem derrubar o Pedrinho
              const awayDir = Math.sign(obs.node.position.x - playerX) || (Math.random() < 0.5 ? -1 : 1);
              obs.startleTimer = 0.85;
              obs.startleDir = awayDir;
              obs.node.position.x += awayDir * 2.2;
              onAnimalScared?.(obs.type);
            }
            continue;
          }
          if (canSmash) {
            if (isGroundHazard) {
              shouldAutoJump = true;
            } else {
              this._launchSmashedObstacle(obs, playerX);
              onObstacleSmashed?.(obs.type);
            }
            continue;
          }
          if (isMounted) {
            // Se o cavalinho já estiver alto no salto equestre, passa limpo por cima do obstáculo
            if (playerAboveObs >= 1.55) {
              continue;
            }
            // Proteção extra caso encontre dois obstáculos seguidos no pouso: salta novamente e repele com segurança
            shouldAutoJump = true;
            if (!isGroundHazard) {
              this._launchSmashedObstacle(obs, playerX);
              onObstacleSmashed?.(obs.type);
            }
            continue;
          }
          if (invulnerable) {
            continue;
          }
          if (hasShield) {
            this.emitShieldBurst(lulinha.root.position);
            obs.active = false;
            obs.nearMissed = false;
            obs.animalReactedNear = false;
            this._stopGlbAnim(obs);
            obs.node.setEnabled(false);
            lulinha.setDangerLevel?.(0);
            onShieldAbsorb?.(obs.type);
            continue;
          }
          lulinha.setDangerLevel?.(0);
          onCollision?.(obs.type);
          return;
        }
      } else {
        const nearDir = Math.sign(obs.node.position.x - playerX) || 1;
        // Reação viva dos animais quando o Lulinha passa na pista vizinha
        if (!obs.animalReactedNear && dz < 1.35 && dx >= 0.88 && dx < 2.45) {
          obs.animalReactedNear = true;
          if (obs.type === 'donkey' || obs.type === 'jumento_branco') {
            obs.kickTimer = 0.45;
            obs.startleTimer = 0.64;
            obs.startleDir = nearDir;
            sfx?.playDonkeyBray(true);
          } else if (obs.type === 'cow') {
            obs.pawTimer = 0.5;
            obs.startleTimer = 0.62;
            obs.startleDir = nearDir;
            sfx?.playCowMoo(true);
          } else if (obs.type === 'goat') {
            obs.startleTimer = 0.68;
            obs.startleDir = nearDir;
            sfx?.playGoatBleat(true);
          } else if (obs.type === 'carcara_swoop') {
            obs.startleTimer = 0.55;
            obs.startleDir = nearDir;
            sfx?.playWingWhoosh();
            sfx?.playBirdCall('carcara');
          } else if (obs.type === 'escorpiao') {
            sfx?.playScorpionClick(true);
          } else if (obs.type === 'cascavel') {
            sfx?.playRattlesnake(true);
          }
        }
        // Raspada (near-miss) real: exige proximidade efetiva (dx < 1.62) em vez de disparar em toda pista vizinha (2.20)
        if (!obs.nearMissed && dz < 1.15 && dx >= 0.88 && dx < 1.62) {
          obs.nearMissed = true;
          this.emitNearMissBurst(playerX, obs.node.position.x);
          onNearMiss?.(nearDir);
        }
      }

      if (obs.node.position.z < -12) {
        obs.active = false;
        obs.nearMissed = false;
        obs.animalReactedNear = false;
        obs.soundPlayed = false;
        obs.tailWhipSounded = false;
        obs.reacted = false;
        this._stopGlbAnim(obs);
        obs.node.setEnabled(false);
      }
    }

    if (shouldAutoJump) {
      if (hasDoubleJump && !isMounted) {
        if (shouldAutoDoubleBoost) {
          this._autoRocketTimer = 0.24;
          this.emitCoinBurst(new Vector3(playerX, playerY + 0.15, -0.15), 'blue');
        } else if (playerY < 0.25) {
          this._autoRocketTimer = 0.19;
        }
      }
      onAutoJumpNeeded?.(shouldAutoDoubleBoost);
    }

    lulinha.setDangerLevel?.(imminentDanger);

    for (const sp of this.coinSparks) {
      if (!sp.active) continue;
      sp.life += deltaTime;
      if (sp.life >= sp.maxLife) {
        sp.active = false;
        sp.mesh.setEnabled(false);
        continue;
      }
      const k = 1 - sp.life / sp.maxLife;
      sp.mesh.position.x += sp.vel.x * deltaTime;
      sp.mesh.position.y += sp.vel.y * deltaTime;
      sp.mesh.position.z += sp.vel.z * deltaTime;
      sp.vel.y -= 7.5 * deltaTime;
      sp.mesh.scaling.setAll(k * 1.1);
      sp.mesh.rotation.y += deltaTime * 8;
    }

    for (const d of this.dustPuffs) {
      if (!d.active) continue;
      d.life += deltaTime;
      if (d.life >= d.maxLife) {
        d.active = false;
        d.mesh.setEnabled(false);
        continue;
      }
      const k = 1 - d.life / d.maxLife;
      d.mesh.position.x += d.vel.x * deltaTime;
      d.mesh.position.y += d.vel.y * deltaTime;
      d.mesh.position.z += d.vel.z * deltaTime;
      d.mesh.scaling.setAll(k * 0.9);
    }
  }
}
