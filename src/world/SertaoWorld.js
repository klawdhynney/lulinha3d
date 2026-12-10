import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.pure.js';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder.pure.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.pure.js';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder.pure.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.pure.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.pure.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.pure.js';

const MeshBuilder = {
  CreateBox,
  CreateCapsule,
  CreateCylinder,
  CreateDisc,
  CreateSphere,
};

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
    this._roadsideFlocks = [];
    this._flyingBirds = [];
    this._clouds = [];
    this._time = 0;

    this._materials = this._createMaterials();
    this._createPool();
    this._createAmbientBirds();
    this._createSkyClouds();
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

    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 6800; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1.3 + rand() * 3.8;
      const pick = rand();
      ctx.fillStyle =
        pick < 0.35
          ? 'rgba(122, 68, 34, 0.28)'
          : pick < 0.72
          ? 'rgba(178, 120, 72, 0.24)'
          : 'rgba(210, 165, 114, 0.18)';
      ctx.fillRect(x, y, r, r * (1.2 + rand() * 2.5));
    }

    ctx.strokeStyle = 'rgba(72, 34, 14, 0.24)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 96; i++) {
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
    tex.vScale = 2.6;
    tex.anisotropicFilteringLevel = 8;
    tex.update();
    return tex;
  }

  _createCaatingaGroundTexture() {
    const size = 512;
    const tex = new DynamicTexture('sertaoCaatingaTex', { width: size, height: size }, this.scene, true);
    const ctx = tex.getContext();

    ctx.fillStyle = '#bd854d';
    ctx.fillRect(0, 0, size, size);

    let seed = 4242;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 3600; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1.6 + rand() * 5.6;
      const pick = rand();
      ctx.fillStyle =
        pick < 0.35
          ? 'rgba(148, 96, 52, 0.28)'
          : pick < 0.7
          ? 'rgba(210, 162, 102, 0.28)'
          : 'rgba(132, 128, 64, 0.16)';
      ctx.fillRect(x, y, r, r);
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

    return {
      road: roadMat,
      sand: groundMat,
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
      roof: makeMat('sertaoRoof', 0.70, 0.27, 0.14),
      door: makeMat('sertaoDoor', 0.35, 0.20, 0.10),
      shutterBlue: makeMat('houseShutter', 0.24, 0.48, 0.74),
      clayPot: makeMat('poteBarro', 0.72, 0.36, 0.19),
      birdBody: makeMat('birdBody', 0.88, 0.86, 0.82),
      birdWing: makeMat('birdWingTip', 0.96, 0.96, 0.94),
      birdHawk: makeMat('carcaraBody', 0.30, 0.22, 0.16),
      cloud: makeMat('sertaoCloud', 0.98, 0.97, 0.95),
      houseColors: [
        makeMat('houseClay', 0.92, 0.78, 0.46),
        makeMat('houseBlue', 0.36, 0.62, 0.84),
        makeMat('houseWhite', 0.95, 0.92, 0.85),
      ],
    };
  }

  _createPool() {
    for (let i = 0; i < this.segmentCount; i++) {
      const seg = this._buildSegment(i);
      seg.position.z = this.startOffsetZ + i * this.segmentLength;
      this.segments.push(seg);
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
          this._addPerchingBird(root, `perch_${index}_${sideIdx}_${z}`, xPos, 1.02, z);
        }
      }
    });

    // Flora regional diversificada e árvores galhadas sobre o solo da caatinga
    const mainSide = index % 2 === 0 ? -1 : 1;
    this._addMandacaru(root, `mandacaru_${index}`, mainSide * 6.8, 6.2);
    this._addPalmaCluster(root, `palma_${index}`, -mainSide * 6.0, 8.0);
    this._addXiqueXique(root, `xique_${index}`, mainSide * 6.2, 12.2);
    this._addCoroaAndMacambira(root, `coroa_${index}`, -mainSide * 5.8, 16.5);
    this._addJuremaShrub(root, `jurema_${index}`, mainSide * 7.8, 18.6);

    if (index % 3 === 0) {
      this._addFloweringTree(root, `ipe_${index}`, -mainSide * 8.8, 20.0, this._materials.ipeGold);
    } else if (index % 3 === 1) {
      this._addJuazeiro(root, `juazeiro_${index}`, -mainSide * 8.6, 20.0);
    } else {
      this._addFloweringTree(root, `mulungu_${index}`, -mainSide * 8.8, 20.0, this._materials.mulunguCoral);
    }

    this._addDryGrassAndRocks(root, index, mainSide);
    this._addRoadsideBirdFlock(root, index, mainSide * 3.75, 13.5, mainSide);

    if (index % 2 === 0) {
      this._addVillageHouse(root, index, 12.2, 12.5);
      this._addSerroteHill(root, index, -19.5, 13.0);
    } else {
      this._addVillageHouse(root, index, -12.2, 11.0);
      this._addSerroteHill(root, index, 20.0, 14.0);
    }

    return root;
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
      { diameterTop: 0.46, diameterBottom: 0.56, height: 3.1, tessellation: 8 },
      this.scene
    );
    trunk.material = this._materials.mandacaru;
    trunk.parent = parent;
    trunk.position = new Vector3(x, 1.45, z);

    const tip = MeshBuilder.CreateSphere(`${name}_tip`, { diameter: 0.46, segments: 6 }, this.scene);
    tip.material = this._materials.mandacaruLight;
    tip.parent = trunk;
    tip.position = new Vector3(0, 1.54, 0);

    [
      { dx: -0.45, dy: 0.35, rot: 0.38 },
      { dx: 0.44, dy: -0.05, rot: -0.42 },
      { dx: -0.35, dy: -0.45, rot: 0.32 },
    ].forEach((cfg, idx) => {
      const arm = MeshBuilder.CreateCapsule(
        `${name}_arm_${idx}`,
        { radius: 0.18, height: 1.05, tessellation: 7 },
        this.scene
      );
      arm.material = idx === 1 ? this._materials.mandacaruLight : this._materials.mandacaru;
      arm.parent = trunk;
      arm.position = new Vector3(cfg.dx, cfg.dy, 0);
      arm.rotation.z = cfg.rot;

      const bud = MeshBuilder.CreateSphere(`${name}_bud_${idx}`, { diameter: 0.18, segments: 5 }, this.scene);
      bud.material = idx % 2 === 0 ? this._materials.flowerWhite : this._materials.flowerRed;
      bud.parent = arm;
      bud.position = new Vector3(0, 0.52, 0);
    });

    this._addGroundShadow(parent, `${name}_sh`, x, z, 1.15);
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
      { diameterTop: 0.36, diameterBottom: 0.56, height: 1.85, tessellation: 7 },
      this.scene
    );
    trunk.material = this._materials.wood;
    trunk.parent = root;
    trunk.position = new Vector3(0, 0.85, 0);
    trunk.rotation.z = 0.06;

    [
      { rotZ: 0.48, rotX: 0.15, dx: -0.35, dz: 0.12 },
      { rotZ: -0.45, rotX: -0.18, dx: 0.36, dz: -0.15 },
      { rotZ: -0.12, rotX: 0.42, dx: 0.08, dz: 0.35 },
    ].forEach((cfg, i) => {
      const limb = MeshBuilder.CreateCylinder(
        `${name}_limb_${i}`,
        { diameterTop: 0.14, diameterBottom: 0.28, height: 1.45, tessellation: 6 },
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
      { pos: [0.0, 2.95, 0.0], d: 3.1, sc: [1.25, 0.52, 1.15], mat: this._materials.canopyDeep },
      { pos: [-1.05, 2.65, 0.35], d: 2.3, sc: [1.15, 0.50, 1.0], mat: this._materials.canopyMid },
      { pos: [1.02, 2.72, -0.25], d: 2.2, sc: [1.1, 0.48, 1.05], mat: this._materials.canopyMid },
      { pos: [0.15, 3.25, 0.4], d: 2.0, sc: [1.2, 0.46, 1.1], mat: this._materials.canopyBright },
      { pos: [-0.25, 3.15, -0.55], d: 1.9, sc: [1.1, 0.48, 1.0], mat: this._materials.canopyBright },
    ];
    puffs.forEach((p, idx) => {
      const c = MeshBuilder.CreateSphere(`${name}_c_${idx}`, { diameter: p.d, segments: 6 }, this.scene);
      c.material = p.mat;
      c.parent = root;
      c.position = new Vector3(...p.pos);
      c.scaling = new Vector3(...p.sc);
    });

    this._addGroundShadow(parent, `${name}_sh`, x, z, 2.6);
  }

  _addFloweringTree(parent, name, x, z, flowerMat) {
    const root = this._buildBranchedTrunk(parent, name, x, z);

    const clusters = [
      { pos: [0.0, 2.95, 0.0], d: 2.7, mat: flowerMat },
      { pos: [-1.0, 2.65, 0.3], d: 2.0, mat: flowerMat },
      { pos: [0.95, 2.75, -0.2], d: 2.0, mat: this._materials.canopyMid },
      { pos: [0.15, 3.30, 0.35], d: 1.8, mat: flowerMat },
    ];
    clusters.forEach((p, idx) => {
      const c = MeshBuilder.CreateSphere(`${name}_fl_${idx}`, { diameter: p.d, segments: 6 }, this.scene);
      c.material = p.mat;
      c.parent = root;
      c.position = new Vector3(...p.pos);
      c.scaling = new Vector3(1.18, 0.56, 1.12);
    });

    this._addGroundShadow(parent, `${name}_sh`, x, z, 2.4);
  }

  _addDryGrassAndRocks(parent, index, sideSign) {
    const cx = -sideSign * 5.8;
    const cz = 5.2 + (index % 2) * 3.0;
    const mound = MeshBuilder.CreateCapsule(
      `cupim_${index}`,
      { radius: 0.36, height: 0.92, tessellation: 7 },
      this.scene
    );
    mound.material = this._materials.termite;
    mound.parent = parent;
    mound.position = new Vector3(cx, 0.28, cz);

    for (let i = 0; i < 3; i++) {
      const z = 4.2 + i * 7.0;
      const sx = sideSign * (5.8 + (i % 2) * 1.4);
      const tuft = MeshBuilder.CreateCylinder(
        `capim_${index}_${i}`,
        { diameterTop: 0.72, diameterBottom: 0.22, height: 0.48, tessellation: 6 },
        this.scene
      );
      tuft.material = this._materials.dryGrass;
      tuft.parent = parent;
      tuft.position = new Vector3(sx, 0.16, z);

      const stoneA = MeshBuilder.CreateSphere(
        `lajedoA_${index}_${i}`,
        { diameter: 0.95, segments: 5 },
        this.scene
      );
      stoneA.material = this._materials.rockA;
      stoneA.parent = parent;
      stoneA.scaling = new Vector3(1.35, 0.44, 1.1);
      stoneA.position = new Vector3(-sx, 0.08, z + 1.5);

      const stoneB = MeshBuilder.CreateSphere(
        `lajedoB_${index}_${i}`,
        { diameter: 0.62, segments: 5 },
        this.scene
      );
      stoneB.material = this._materials.rockB;
      stoneB.parent = parent;
      stoneB.scaling = new Vector3(1.15, 0.52, 0.9);
      stoneB.position = new Vector3(-sx + 0.35, 0.16, z + 1.35);
    }
  }

  _addVillageHouse(parent, index, x, z) {
    const houseColor = this._materials.houseColors[index % this._materials.houseColors.length];
    const walls = MeshBuilder.CreateBox(
      `houseWalls_${index}`,
      { width: 4.2, height: 2.6, depth: 4.4 },
      this.scene
    );
    walls.material = houseColor;
    walls.parent = parent;
    walls.position = new Vector3(x, 1.24, z);

    const roof = MeshBuilder.CreateCylinder(
      `houseRoof_${index}`,
      { diameter: 5.7, height: 1.55, tessellation: 4 },
      this.scene
    );
    roof.material = this._materials.roof;
    roof.parent = walls;
    roof.position = new Vector3(0, 1.98, 0);
    roof.rotation.y = Math.PI / 4;

    const faceSide = x > 0 ? -2.14 : 2.14;
    const door = MeshBuilder.CreateBox(
      `houseDoor_${index}`,
      { width: 0.9, height: 1.55, depth: 0.1 },
      this.scene
    );
    door.material = this._materials.door;
    door.parent = walls;
    door.position = new Vector3(faceSide, -0.52, -0.55);
    door.rotation.y = Math.PI / 2;

    const win = MeshBuilder.CreateBox(
      `houseWin_${index}`,
      { width: 0.85, height: 0.85, depth: 0.1 },
      this.scene
    );
    win.material = this._materials.shutterBlue;
    win.parent = walls;
    win.position = new Vector3(faceSide, 0.15, 0.95);
    win.rotation.y = Math.PI / 2;

    const pot = MeshBuilder.CreateSphere(`housePot_${index}`, { diameter: 0.50, segments: 6 }, this.scene);
    pot.material = this._materials.clayPot;
    pot.parent = walls;
    pot.scaling = new Vector3(1, 1.25, 1);
    pot.position = new Vector3(faceSide + (x > 0 ? -0.35 : 0.35), -0.95, 0.45);
  }

  _addSerroteHill(parent, index, x, z) {
    const hill = MeshBuilder.CreateCylinder(
      `serrote_${index}`,
      { diameterTop: 6.8, diameterBottom: 13.5, height: 5.2, tessellation: 7 },
      this.scene
    );
    hill.material = this._materials.hill;
    hill.parent = parent;
    hill.position = new Vector3(x, 2.2, z);
    hill.scaling = new Vector3(1.0, 1.0, 1.5);
  }

  _addPerchingBird(parent, name, x, y, z) {
    const bird = MeshBuilder.CreateCapsule(name, { radius: 0.085, height: 0.26, tessellation: 6 }, this.scene);
    bird.material = this._materials.birdBody;
    bird.parent = parent;
    bird.position = new Vector3(x, y, z);
    bird.rotation.x = 0.6;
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

      const wingL = MeshBuilder.CreateBox(`fbWL_${segIdx}_${i}`, { width: 0.28, height: 0.025, depth: 0.12 }, this.scene);
      wingL.material = this._materials.birdWing;
      wingL.parent = bRoot;
      wingL.position.x = -0.14;

      const wingR = MeshBuilder.CreateBox(`fbWR_${segIdx}_${i}`, { width: 0.28, height: 0.025, depth: 0.12 }, this.scene);
      wingR.material = this._materials.birdWing;
      wingR.parent = bRoot;
      wingR.position.x = 0.14;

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

      const leftWing = MeshBuilder.CreateBox(`skyBirdWL_${i}`, { width: 0.68, height: 0.04, depth: 0.22 }, this.scene);
      leftWing.material = mat;
      leftWing.parent = root;
      leftWing.position.x = -0.34;

      const rightWing = MeshBuilder.CreateBox(`skyBirdWR_${i}`, { width: 0.68, height: 0.04, depth: 0.22 }, this.scene);
      rightWing.material = mat;
      rightWing.parent = root;
      rightWing.position.x = 0.34;

      root.position = new Vector3((i - 1.5) * 4.5, 6.2 + (i % 2) * 1.1, 36 + i * 18);
      this._flyingBirds.push({
        root,
        leftWing,
        rightWing,
        phase: i * 1.7,
        baseX: (i - 1.5) * 4.2,
        baseY: 6.2 + (i % 2) * 1.1,
        speedZ: isHawk ? 5.5 : 8.5,
      });
    }
  }

  _createSkyClouds() {
    for (let i = 0; i < 5; i++) {
      const root = new TransformNode(`sertaoCloud_${i}`, this.scene);
      [-1.8, 0, 1.9].forEach((cx, pIdx) => {
        const puff = MeshBuilder.CreateSphere(
          `cloudPuff_${i}_${pIdx}`,
          { diameter: pIdx === 1 ? 4.4 : 3.2, segments: 5 },
          this.scene
        );
        puff.material = this._materials.cloud;
        puff.parent = root;
        puff.scaling = new Vector3(1.3, 0.55, 0.9);
        puff.position = new Vector3(cx, pIdx === 1 ? 0.5 : 0, (pIdx - 1) * 0.4);
      });
      root.position = new Vector3((i - 2) * 11, 16.5 + (i % 2) * 2.5, 25 + i * 24);
      this._clouds.push({ root, speedZ: 1.8 + (i % 3) * 0.6 });
    }
  }

  update(deltaTime, sfx = null) {
    this._time += deltaTime;
    const moveZ = this.speed * deltaTime;
    let maxZ = -Infinity;

    for (const seg of this.segments) {
      seg.position.z -= moveZ;
      if (seg.position.z > maxZ) {
        maxZ = seg.position.z;
      }
    }

    for (const seg of this.segments) {
      if (seg.position.z < this.startOffsetZ - this.segmentLength) {
        maxZ += this.segmentLength;
        seg.position.z = maxZ;

        for (const fl of this._roadsideFlocks) {
          if (fl.seg === seg) {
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

    for (const fl of this._roadsideFlocks) {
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

    for (const b of this._flyingBirds) {
      b.phase += deltaTime * 8.5;
      const flap = Math.sin(b.phase) * 0.45;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;

      b.root.position.z -= (this.speed * 0.32 + b.speedZ) * deltaTime;
      const z = b.root.position.z;
      // Ao se aproximar, o pássaro ganha altitude e abre para as laterais evitando passar sobre a interface (HUD)
      const approachFactor = z < 38 ? Math.max(0, (38 - z) / 22) : 0;
      const lateralSign = b.baseX >= 0 ? 1 : -1;
      b.root.position.x = b.baseX + Math.sin(this._time * 0.9 + b.phase * 0.1) * 3.2 + lateralSign * approachFactor * 6.5;
      b.root.position.y = b.baseY + Math.cos(this._time * 1.2 + b.phase * 0.15) * 0.35 + approachFactor * 5.2;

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
