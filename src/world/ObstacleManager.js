import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.pure.js';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder.pure.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.pure.js';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder.pure.js';
import { CreatePolyhedron } from '@babylonjs/core/Meshes/Builders/polyhedronBuilder.pure.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.pure.js';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.pure.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.pure.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.pure.js';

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
];

/**
 * Gerencia obstáculos típicos do Sertão nordestino, animais articulados com reações de cada espécie,
 * trilhas de moedas douradas e partículas pooled (faíscas de moedas + poeira no chão).
 */
export class ObstacleManager {
  constructor(scene) {
    this.scene = scene;
    this.lanes = [-2.2, 0, 2.2];
    this.obstacles = [];
    this.coins = [];
    this.coinSparks = [];
    this.dustPuffs = [];

    this._distSinceLastWave = 14;
    this._nextWaveGap = 21;
    this._time = 0;

    this._materials = this._createMaterials();
    this._createPools();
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

  _buildCowHideTexture() {
    const tex = new DynamicTexture('cowHideTex', { width: 512, height: 512 }, this.scene, true);
    const ctx = tex.getContext();
    ctx.scale(2, 2);
    ctx.fillStyle = '#efe5d2';
    ctx.fillRect(0, 0, 256, 256);

    ctx.fillStyle = '#6c3419';
    const spots = [
      [42, 65, 48, 36, 0.3],
      [155, 48, 52, 32, -0.4],
      [212, 155, 46, 40, 0.2],
      [96, 178, 55, 38, -0.25],
      [18, 210, 34, 28, 0.5],
      [165, 118, 24, 20, 0.1],
    ];
    for (const [x, y, rx, ry, rot] of spots) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Sombra suave ventral e textura fina de pelo curto
    const vGrad = ctx.createLinearGradient(0, 0, 0, 256);
    vGrad.addColorStop(0, 'rgba(255, 250, 240, 0.08)');
    vGrad.addColorStop(0.75, 'rgba(0, 0, 0, 0)');
    vGrad.addColorStop(1, 'rgba(65, 38, 18, 0.22)');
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
    ctx.fillStyle = '#8b8178';
    ctx.fillRect(0, 0, 256, 256);

    // Barriga mais clara típica de jegue nordestino
    const belly = ctx.createLinearGradient(0, 128, 0, 256);
    belly.addColorStop(0, 'rgba(218, 208, 194, 0)');
    belly.addColorStop(1, 'rgba(218, 208, 194, 0.65)');
    ctx.fillStyle = belly;
    ctx.fillRect(0, 128, 256, 128);

    // Faixa dorsal e cruzeta nos ombros
    ctx.fillStyle = 'rgba(42, 36, 33, 0.85)';
    ctx.fillRect(0, 18, 256, 16);
    ctx.fillRect(108, 0, 18, 145);
    tex.anisotropicFilteringLevel = 4;
    tex.update();
    return tex;
  }

  _buildGoatHideTexture() {
    const tex = new DynamicTexture('goatHideTex', { width: 512, height: 512 }, this.scene, true);
    const ctx = tex.getContext();
    ctx.scale(2, 2);
    ctx.fillStyle = '#f2eadc';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#8f4d24';
    ctx.fillRect(0, 0, 118, 256);
    ctx.beginPath();
    ctx.ellipse(175, 110, 48, 38, 0.3, 0, Math.PI * 2);
    ctx.fill();
    tex.anisotropicFilteringLevel = 4;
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
    cowMat.specularColor = new Color3(0.06, 0.05, 0.04);

    const donkeyMat = new StandardMaterial('obsDonkeyHideMat', this.scene);
    donkeyMat.diffuseTexture = this._buildDonkeyHideTexture();
    donkeyMat.specularColor = Color3.Black();

    const goatMat = new StandardMaterial('obsGoatHideMat', this.scene);
    goatMat.diffuseTexture = this._buildGoatHideTexture();
    goatMat.specularColor = Color3.Black();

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
      holeDark: makeMat('obsHoleDark', 0.14, 0.08, 0.05),
      holeRim: makeMat('obsHoleRim', 0.58, 0.36, 0.20),
      cactus: makeMat('obsCactusGreen', 0.23, 0.52, 0.21),
      flower: makeMat('obsCactusFlower', 0.98, 0.85, 0.75, 0.1),
      wood: makeMat('obsWood', 0.44, 0.28, 0.15),
      woodDark: makeMat('obsWoodDark', 0.30, 0.18, 0.10),
      leaf: makeMat('obsLeaf', 0.29, 0.50, 0.18),
      cowHide: cowMat,
      cowPatch: makeMat('obsCowPatch', 0.44, 0.21, 0.10),
      cowCream: makeMat('obsCowCream', 0.92, 0.86, 0.76),
      cowMuzzle: makeMat('obsCowMuzzle', 0.82, 0.58, 0.52),
      horn: makeMat('obsHorn', 0.86, 0.79, 0.64),
      hoofDark: makeMat('obsHoofDark', 0.16, 0.13, 0.11),
      eyeDark: makeMat('obsEyeDark', 0.08, 0.06, 0.05, 0, 0.4),
      bellGold: makeMat('obsBellGold', 0.92, 0.74, 0.16, 0.12, 0.3),
      strapRed: makeMat('obsStrapRed', 0.78, 0.16, 0.12),
      donkeyHide: donkeyMat,
      donkeyPale: makeMat('obsDonkeyPale', 0.82, 0.77, 0.70),
      donkeyDark: makeMat('obsDonkeyDark', 0.24, 0.20, 0.18),
      donkeyBlanket: makeMat('obsDonkeyBlanket', 0.72, 0.22, 0.16),
      donkeySaddle: makeMat('obsDonkeySaddle', 0.62, 0.42, 0.20),
      goatHide: goatMat,
      goatCaramel: makeMat('obsGoatCaramel', 0.56, 0.30, 0.14),
      carcaraBrown: makeMat('obsCarcaraBrown', 0.24, 0.17, 0.13),
      carcaraCap: makeMat('obsCarcaraCap', 0.12, 0.10, 0.09),
      carcaraFace: makeMat('obsCarcaraFace', 0.90, 0.32, 0.14),
      carcaraWhite: makeMat('obsCarcaraWhite', 0.94, 0.90, 0.82),
      carcaraBeak: makeMat('obsCarcaraBeak', 0.92, 0.78, 0.36),
      coin: coinMat,
      coinRim: makeMat('collectCoinRim', 0.82, 0.56, 0.06, 0.15),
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
      for (let copy = 0; copy < 2; copy++) {
        const built = this._buildObstacleByType(type, idCounter++);
        built.node.setEnabled(false);
        this.obstacles.push({
          ...built,
          type,
          active: false,
          nearMissed: false,
          soundPlayed: false,
          reacted: false,
          kickTimer: 0,
          pawTimer: 0,
          hopPhase: 0,
          moveSpeed: 0,
          lateralTargetX: 0,
          lateralSpeed: 0,
          animPhase: Math.random() * Math.PI * 2,
        });
      }
    }

    for (let i = 0; i < 32; i++) {
      const root = new TransformNode(`coinRoot_${i}`, this.scene);
      const body = MeshBuilder.CreateCylinder(
        `coinBody_${i}`,
        { diameter: 0.78, height: 0.13, tessellation: 14 },
        this.scene
      );
      body.material = this._materials.coin;
      body.parent = root;
      body.rotation.x = Math.PI / 2;

      const rim = MeshBuilder.CreateTorus(
        `coinRim_${i}`,
        { diameter: 0.76, thickness: 0.08, tessellation: 14 },
        this.scene
      );
      rim.material = this._materials.coinRim;
      rim.parent = root;
      rim.rotation.x = Math.PI / 2;

      root.setEnabled(false);
      this.coins.push({ node: root, active: false, baseY: 0.85, phase: i * 0.45 });
    }

    for (let i = 0; i < 24; i++) {
      const spark = MeshBuilder.CreatePolyhedron(
        `coinSpark_${i}`,
        { type: 1, size: 0.11 },
        this.scene
      );
      spark.material = this._materials.spark;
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
      dust.setEnabled(false);
      this.dustPuffs.push({
        mesh: dust,
        active: false,
        life: 0,
        maxLife: 0.42,
        vel: new Vector3(),
      });
    }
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
      default:
        return this._buildRock(idx);
    }
  }

  _buildRock(idx) {
    const root = new TransformNode(`rockObs_${idx}`, this.scene);
    this._addShadow(root, `rockSh_${idx}`, 0.96, 0.84);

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

    return { node: root };
  }

  _buildHole(idx) {
    const root = new TransformNode(`holeObs_${idx}`, this.scene);

    const rim = MeshBuilder.CreateTorus(
      `holeRim_${idx}`,
      { diameter: 1.72, thickness: 0.24, tessellation: 14 },
      this.scene
    );
    rim.material = this._materials.holeRim;
    rim.parent = root;
    rim.position = new Vector3(0, 0.04, 0);
    rim.scaling = new Vector3(1, 0.45, 0.85);

    const pit = MeshBuilder.CreateCylinder(
      `holePit_${idx}`,
      { diameter: 1.56, height: 0.05, tessellation: 14 },
      this.scene
    );
    pit.material = this._materials.holeDark;
    pit.parent = root;
    pit.position = new Vector3(0, 0.02, 0);
    pit.scaling = new Vector3(1, 1, 0.85);

    const clod = MeshBuilder.CreateSphere(`holeClod_${idx}`, { diameter: 0.28, segments: 4 }, this.scene);
    clod.material = this._materials.rockB;
    clod.parent = root;
    clod.position = new Vector3(-0.72, 0.09, -0.4);

    return { node: root };
  }

  _buildCactusLow(idx) {
    const root = new TransformNode(`cactusLow_${idx}`, this.scene);
    this._addShadow(root, `clSh_${idx}`, 0.68, 0.55);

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

    return { node: root };
  }

  _buildMandacaru(idx) {
    const root = new TransformNode(`mandacaruObs_${idx}`, this.scene);
    this._addShadow(root, `mdSh_${idx}`, 0.75, 0.75);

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
    });

    const flower = MeshBuilder.CreateSphere(`mandacaruFl_${idx}`, { diameter: 0.25, segments: 5 }, this.scene);
    flower.material = this._materials.flower;
    flower.parent = root;
    flower.position = new Vector3(0, 2.55, 0);

    return { node: root };
  }

  _buildArticulatedLeg(parent, name, pos, upperMat, hoofMat, upperH, lowerH, rTop, rMid, rHoof) {
    const hipPivot = new TransformNode(`${name}_hip`, this.scene);
    hipPivot.parent = parent;
    hipPivot.position = pos;

    const upper = MeshBuilder.CreateCylinder(
      `${name}_up`,
      { diameterTop: rTop * 2, diameterBottom: rMid * 2, height: upperH, tessellation: 7 },
      this.scene
    );
    upper.material = upperMat;
    upper.parent = hipPivot;
    upper.position = new Vector3(0, -upperH * 0.48, 0);

    const kneePivot = new TransformNode(`${name}_knee`, this.scene);
    kneePivot.parent = hipPivot;
    kneePivot.position = new Vector3(0, -upperH * 0.94, 0);

    const lower = MeshBuilder.CreateCylinder(
      `${name}_lo`,
      { diameterTop: rMid * 1.85, diameterBottom: rHoof * 1.65, height: lowerH, tessellation: 7 },
      this.scene
    );
    lower.material = upperMat;
    lower.parent = kneePivot;
    lower.position = new Vector3(0, -lowerH * 0.46, 0);

    const hoof = MeshBuilder.CreateCylinder(
      `${name}_hoof`,
      { diameterTop: rHoof * 1.7, diameterBottom: rHoof * 2.1, height: 0.09, tessellation: 7 },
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

    const dewlap = MeshBuilder.CreateBox(`cowDewlap_${idx}`, { width: 0.14, height: 0.36, depth: 0.42 }, this.scene);
    dewlap.material = this._materials.cowCream;
    dewlap.parent = bodyPivot;
    dewlap.rotation.x = 0.45;
    dewlap.position = new Vector3(0, -0.26, -0.68);

    const udder = MeshBuilder.CreateSphere(`cowUdder_${idx}`, { diameter: 0.28, segments: 6 }, this.scene);
    udder.material = this._materials.cowMuzzle;
    udder.parent = bodyPivot;
    udder.position = new Vector3(0, -0.40, 0.34);

    // 4 pernas articuladas
    const legs = {
      fl: this._buildArticulatedLeg(bodyPivot, `cowLegFL_${idx}`, new Vector3(0.24, -0.22, -0.48), this._materials.cowCream, this._materials.hoofDark, 0.38, 0.36, 0.11, 0.075, 0.065),
      fr: this._buildArticulatedLeg(bodyPivot, `cowLegFR_${idx}`, new Vector3(-0.24, -0.22, -0.48), this._materials.cowCream, this._materials.hoofDark, 0.38, 0.36, 0.11, 0.075, 0.065),
      bl: this._buildArticulatedLeg(bodyPivot, `cowLegBL_${idx}`, new Vector3(0.24, -0.20, 0.50), this._materials.cowCream, this._materials.hoofDark, 0.40, 0.36, 0.125, 0.078, 0.065),
      br: this._buildArticulatedLeg(bodyPivot, `cowLegBR_${idx}`, new Vector3(-0.24, -0.20, 0.50), this._materials.cowCream, this._materials.hoofDark, 0.40, 0.36, 0.125, 0.078, 0.065),
    };

    // Pescoço e cabeça esculpida com focinho rosado, orelhas caídas e chifres em lira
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

    const muzzle = MeshBuilder.CreateBox(`cowMuzzle_${idx}`, { width: 0.28, height: 0.22, depth: 0.24 }, this.scene);
    muzzle.material = this._materials.cowMuzzle;
    muzzle.parent = headPivot;
    muzzle.position = new Vector3(0, -0.02, -0.38);

    [-1, 1].forEach((dir, i) => {
      const eye = MeshBuilder.CreateSphere(`cowEye_${idx}_${i}`, { diameter: 0.07, segments: 5 }, this.scene);
      eye.material = this._materials.eyeDark;
      eye.parent = headPivot;
      eye.position = new Vector3(dir * 0.18, 0.14, -0.24);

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

    const earL = MeshBuilder.CreateSphere(`cowEarL_${idx}`, { diameter: 0.24, segments: 6 }, this.scene);
    earL.material = this._materials.cowPatch;
    earL.parent = headPivot;
    earL.scaling = new Vector3(1.15, 0.35, 0.65);
    earL.position = new Vector3(0.28, 0.06, -0.06);
    earL.rotation.z = -0.55;

    const earR = earL.clone(`cowEarR_${idx}`);
    earR.parent = headPivot;
    earR.position.x = -0.28;
    earR.rotation.z = 0.55;

    // Coleira vermelha + chocalho oscilante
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

    return { node: root, bodyPivot, headPivot, bellPivot, tailPivot, earL, earR, legs };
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

    // Manta vermelha + Cangalha tradicional nordestina
    const blanket = MeshBuilder.CreateBox(`donkeyBlanket_${idx}`, { width: 0.66, height: 0.24, depth: 0.58 }, this.scene);
    blanket.material = this._materials.donkeyBlanket;
    blanket.parent = bodyPivot;
    blanket.position = new Vector3(0, 0.19, 0.02);

    [-0.36, 0.36].forEach((sx, i) => {
      const pack = MeshBuilder.CreateCylinder(`donkeyPack_${idx}_${i}`, { diameter: 0.28, height: 0.54, tessellation: 7 }, this.scene);
      pack.material = this._materials.donkeySaddle;
      pack.parent = bodyPivot;
      pack.rotation.x = Math.PI / 2;
      pack.position = new Vector3(sx, 0.08, 0.02);
    });

    const legs = {
      fl: this._buildArticulatedLeg(bodyPivot, `dnkLegFL_${idx}`, new Vector3(0.18, -0.18, -0.40), this._materials.donkeyHide, this._materials.hoofDark, 0.34, 0.34, 0.085, 0.058, 0.052),
      fr: this._buildArticulatedLeg(bodyPivot, `dnkLegFR_${idx}`, new Vector3(-0.18, -0.18, -0.40), this._materials.donkeyHide, this._materials.hoofDark, 0.34, 0.34, 0.085, 0.058, 0.052),
      bl: this._buildArticulatedLeg(bodyPivot, `dnkLegBL_${idx}`, new Vector3(0.18, -0.18, 0.42), this._materials.donkeyHide, this._materials.hoofDark, 0.35, 0.33, 0.098, 0.06, 0.052),
      br: this._buildArticulatedLeg(bodyPivot, `dnkLegBR_${idx}`, new Vector3(-0.18, -0.18, 0.42), this._materials.donkeyHide, this._materials.hoofDark, 0.35, 0.33, 0.098, 0.06, 0.052),
    };

    // Pescoço arqueado + crina arrepiada + focinho claro + orelhas articuladas
    const headPivot = new TransformNode(`donkeyHead_${idx}`, this.scene);
    headPivot.parent = bodyPivot;
    headPivot.position = new Vector3(0, 0.14, -0.56);

    const neck = MeshBuilder.CreateCylinder(`donkeyNeck_${idx}`, { diameterTop: 0.24, diameterBottom: 0.34, height: 0.52, tessellation: 7 }, this.scene);
    neck.material = this._materials.donkeyHide;
    neck.parent = headPivot;
    neck.rotation.x = 0.52;
    neck.position = new Vector3(0, 0.18, -0.06);

    const mane = MeshBuilder.CreateBox(`donkeyMane_${idx}`, { width: 0.06, height: 0.44, depth: 0.12 }, this.scene);
    mane.material = this._materials.donkeyDark;
    mane.parent = headPivot;
    mane.position = new Vector3(0, 0.24, 0.06);
    mane.rotation.x = 0.52;

    const head = MeshBuilder.CreateBox(`donkeySkull_${idx}`, { width: 0.24, height: 0.25, depth: 0.34 }, this.scene);
    head.material = this._materials.donkeyHide;
    head.parent = headPivot;
    head.rotation.x = -0.32;
    head.position = new Vector3(0, 0.38, -0.24);

    const muzzle = MeshBuilder.CreateSphere(`donkeyMuzzle_${idx}`, { diameter: 0.22, segments: 6 }, this.scene);
    muzzle.material = this._materials.donkeyPale;
    muzzle.parent = headPivot;
    muzzle.scaling = new Vector3(0.95, 0.85, 1.35);
    muzzle.position = new Vector3(0, 0.28, -0.44);

    [-1, 1].forEach((dir, i) => {
      const eye = MeshBuilder.CreateSphere(`dnkEye_${idx}_${i}`, { diameter: 0.055, segments: 5 }, this.scene);
      eye.material = this._materials.eyeDark;
      eye.parent = headPivot;
      eye.position = new Vector3(dir * 0.12, 0.42, -0.26);
    });

    const earL = MeshBuilder.CreateCapsule(`dnkEarL_${idx}`, { radius: 0.048, height: 0.36, tessellation: 6 }, this.scene);
    earL.material = this._materials.donkeyDark;
    earL.parent = headPivot;
    earL.position = new Vector3(0.11, 0.62, -0.14);
    earL.rotation.z = -0.24;

    const earR = earL.clone(`dnkEarR_${idx}`);
    earR.parent = headPivot;
    earR.position.x = -0.11;
    earR.rotation.z = 0.24;

    const tailPivot = new TransformNode(`dnkTailPiv_${idx}`, this.scene);
    tailPivot.parent = bodyPivot;
    tailPivot.position = new Vector3(0, 0.16, 0.66);

    const tail = MeshBuilder.CreateCylinder(`dnkTail_${idx}`, { diameterTop: 0.05, diameterBottom: 0.028, height: 0.52, tessellation: 5 }, this.scene);
    tail.material = this._materials.donkeyDark;
    tail.parent = tailPivot;
    tail.position = new Vector3(0, -0.24, 0.06);
    tail.rotation.x = 0.2;

    return { node: root, bodyPivot, headPivot, earL, earR, tailPivot, legs };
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
      fl: this._buildArticulatedLeg(bodyPivot, `gtLegFL_${idx}`, new Vector3(0.12, -0.12, -0.26), this._materials.goatHide, this._materials.hoofDark, 0.22, 0.22, 0.06, 0.042, 0.04),
      fr: this._buildArticulatedLeg(bodyPivot, `gtLegFR_${idx}`, new Vector3(-0.12, -0.12, -0.26), this._materials.goatHide, this._materials.hoofDark, 0.22, 0.22, 0.06, 0.042, 0.04),
      bl: this._buildArticulatedLeg(bodyPivot, `gtLegBL_${idx}`, new Vector3(0.12, -0.12, 0.26), this._materials.goatCaramel, this._materials.hoofDark, 0.23, 0.22, 0.068, 0.044, 0.04),
      br: this._buildArticulatedLeg(bodyPivot, `gtLegBR_${idx}`, new Vector3(-0.12, -0.12, 0.26), this._materials.goatCaramel, this._materials.hoofDark, 0.23, 0.22, 0.068, 0.044, 0.04),
    };

    const headPivot = new TransformNode(`goatHead_${idx}`, this.scene);
    headPivot.parent = bodyPivot;
    headPivot.position = new Vector3(0, 0.12, -0.38);

    const neck = MeshBuilder.CreateCylinder(`goatNeck_${idx}`, { diameterTop: 0.17, diameterBottom: 0.22, height: 0.34, tessellation: 7 }, this.scene);
    neck.material = this._materials.goatCaramel;
    neck.parent = headPivot;
    neck.rotation.x = 0.45;
    neck.position = new Vector3(0, 0.12, -0.04);

    const head = MeshBuilder.CreateBox(`goatSkull_${idx}`, { width: 0.18, height: 0.18, depth: 0.28 }, this.scene);
    head.material = this._materials.goatHide;
    head.parent = headPivot;
    head.rotation.x = -0.2;
    head.position = new Vector3(0, 0.26, -0.16);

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

      const eye = MeshBuilder.CreateSphere(`gtEye_${idx}_${i}`, { diameter: 0.045, segments: 4 }, this.scene);
      eye.material = this._materials.eyeDark;
      eye.parent = headPivot;
      eye.position = new Vector3(dir * 0.09, 0.29, -0.18);
    });

    const tail = MeshBuilder.CreateCapsule(`goatTail_${idx}`, { radius: 0.035, height: 0.16, tessellation: 5 }, this.scene);
    tail.material = this._materials.goatCaramel;
    tail.parent = bodyPivot;
    tail.position = new Vector3(0, 0.18, 0.44);
    tail.rotation.x = -0.65;

    return { node: root, bodyPivot, headPivot, legs };
  }

  _buildPorteira(idx) {
    const root = new TransformNode(`porteiraObs_${idx}`, this.scene);

    [-0.92, 0.92].forEach((x, i) => {
      const post = MeshBuilder.CreateCylinder(
        `portPost_${idx}_${i}`,
        { diameterTop: 0.18, diameterBottom: 0.22, height: 2.34, tessellation: 6 },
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

    return { node: root };
  }

  _buildBranch(idx) {
    const root = new TransformNode(`branchObs_${idx}`, this.scene);

    [-0.95, 0.95].forEach((x, i) => {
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

    [-0.45, 0.15, 0.55].forEach((lx, i) => {
      const bush = MeshBuilder.CreateSphere(
        `brLeaf_${idx}_${i}`,
        { diameter: 0.92 - i * 0.08, segments: 5 },
        this.scene
      );
      bush.material = this._materials.leaf;
      bush.parent = root;
      bush.scaling = new Vector3(1.1, 0.55, 0.95);
      bush.position = new Vector3(lx, 1.86 + (i % 2) * 0.14, (i - 1) * 0.12);
    });

    return { node: root };
  }

  _buildCarcaraSwoop(idx) {
    const root = new TransformNode(`carcaraObs_${idx}`, this.scene);
    const groundShadow = this._addShadow(root, `ccSh_${idx}`, 0.85, 0.55);

    const birdPivot = new TransformNode(`carcaraPivot_${idx}`, this.scene);
    birdPivot.parent = root;
    birdPivot.position = new Vector3(0, 2.35, 0);

    // Corpo estilizado de rapina + peito barrado claro + cauda em leque
    const body = MeshBuilder.CreateCapsule(`ccBody_${idx}`, { radius: 0.17, height: 0.78, tessellation: 8 }, this.scene);
    body.material = this._materials.carcaraBrown;
    body.parent = birdPivot;
    body.rotation.x = Math.PI / 2;

    const chest = MeshBuilder.CreateSphere(`ccChest_${idx}`, { diameter: 0.34, segments: 7 }, this.scene);
    chest.material = this._materials.carcaraWhite;
    chest.parent = birdPivot;
    chest.position = new Vector3(0, -0.04, -0.22);

    const head = MeshBuilder.CreateSphere(`ccHead_${idx}`, { diameter: 0.22, segments: 6 }, this.scene);
    head.material = this._materials.carcaraWhite;
    head.parent = birdPivot;
    head.position = new Vector3(0, 0.08, -0.40);

    // Topete escuro + cera vermelha no rosto + bico adunco
    const crest = MeshBuilder.CreateBox(`ccCrest_${idx}`, { width: 0.14, height: 0.09, depth: 0.22 }, this.scene);
    crest.material = this._materials.carcaraCap;
    crest.parent = birdPivot;
    crest.position = new Vector3(0, 0.16, -0.38);
    crest.rotation.x = 0.25;

    const face = MeshBuilder.CreateBox(`ccFace_${idx}`, { width: 0.16, height: 0.11, depth: 0.12 }, this.scene);
    face.material = this._materials.carcaraFace;
    face.parent = birdPivot;
    face.position = new Vector3(0, 0.07, -0.49);

    const beak = MeshBuilder.CreateCylinder(`ccBeak_${idx}`, { diameterTop: 0.015, diameterBottom: 0.09, height: 0.18, tessellation: 5 }, this.scene);
    beak.material = this._materials.carcaraBeak;
    beak.parent = birdPivot;
    beak.rotation.x = -Math.PI / 2 - 0.35;
    beak.position = new Vector3(0, 0.03, -0.58);

    const tail = MeshBuilder.CreateCylinder(`ccTail_${idx}`, { diameterTop: 0.12, diameterBottom: 0.44, height: 0.42, tessellation: 6 }, this.scene);
    tail.material = this._materials.carcaraWhite;
    tail.parent = birdPivot;
    tail.rotation.x = -Math.PI / 2 + 0.15;
    tail.position = new Vector3(0, 0.04, 0.48);

    // Asas bi-articuladas (ombro -> ponta primária) para bater realista de ave de rapina
    const innerWingL = new TransformNode(`ccInWL_${idx}`, this.scene);
    innerWingL.parent = birdPivot;
    innerWingL.position = new Vector3(-0.14, 0.06, -0.05);
    const inMeshL = MeshBuilder.CreateBox(`ccInML_${idx}`, { width: 0.56, height: 0.055, depth: 0.38 }, this.scene);
    inMeshL.material = this._materials.carcaraBrown;
    inMeshL.parent = innerWingL;
    inMeshL.position = new Vector3(-0.28, 0, 0.04);

    const outerWingL = new TransformNode(`ccOutWL_${idx}`, this.scene);
    outerWingL.parent = innerWingL;
    outerWingL.position = new Vector3(-0.54, 0, 0.04);
    const outMeshL = MeshBuilder.CreateBox(`ccOutML_${idx}`, { width: 0.52, height: 0.04, depth: 0.28 }, this.scene);
    outMeshL.material = this._materials.carcaraCap;
    outMeshL.parent = outerWingL;
    outMeshL.position = new Vector3(-0.25, 0, 0.08);
    outMeshL.rotation.y = 0.22;

    const innerWingR = new TransformNode(`ccInWR_${idx}`, this.scene);
    innerWingR.parent = birdPivot;
    innerWingR.position = new Vector3(0.14, 0.06, -0.05);
    const inMeshR = MeshBuilder.CreateBox(`ccInMR_${idx}`, { width: 0.56, height: 0.055, depth: 0.38 }, this.scene);
    inMeshR.material = this._materials.carcaraBrown;
    inMeshR.parent = innerWingR;
    inMeshR.position = new Vector3(0.28, 0, 0.04);

    const outerWingR = new TransformNode(`ccOutWR_${idx}`, this.scene);
    outerWingR.parent = innerWingR;
    outerWingR.position = new Vector3(0.54, 0, 0.04);
    const outMeshR = MeshBuilder.CreateBox(`ccOutMR_${idx}`, { width: 0.52, height: 0.04, depth: 0.28 }, this.scene);
    outMeshR.material = this._materials.carcaraCap;
    outMeshR.parent = outerWingR;
    outMeshR.position = new Vector3(0.25, 0, 0.08);
    outMeshR.rotation.y = -0.22;

    return { node: root, birdPivot, groundShadow, innerWingL, outerWingL, innerWingR, outerWingR };
  }

  _spawnCoinTrail(laneIdx, startZ, arcHeight = 0.85, count = 3, gapZ = 2.6) {
    for (let i = 0; i < count; i++) {
      const freeCoin = this.coins.find((c) => !c.active);
      if (!freeCoin) break;
      freeCoin.active = true;
      const yPos = Array.isArray(arcHeight) ? arcHeight[i] || 0.85 : arcHeight;
      freeCoin.baseY = yPos;
      freeCoin.node.position = new Vector3(this.lanes[laneIdx], yPos, startZ + i * gapZ);
      freeCoin.node.setEnabled(true);
    }
  }

  emitCoinBurst(pos) {
    for (let i = 0; i < 6; i++) {
      const spark = this.coinSparks.find((s) => !s.active);
      if (!spark) break;
      const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
      spark.active = true;
      spark.life = 0;
      spark.mesh.position.copyFrom(pos);
      spark.mesh.scaling.setAll(1);
      spark.mesh.setEnabled(true);
      spark.vel.set(
        Math.cos(ang) * (2.2 + Math.random() * 1.4),
        2.2 + Math.random() * 2.0,
        Math.sin(ang) * (1.8 + Math.random() * 1.2)
      );
    }
  }

  emitSlideDust(x, z = -0.15) {
    const dust = this.dustPuffs.find((d) => !d.active);
    if (!dust) return;
    dust.active = true;
    dust.life = 0;
    dust.mesh.position.set(x + (Math.random() - 0.5) * 0.45, 0.14, z);
    dust.mesh.scaling.setAll(0.7 + Math.random() * 0.4);
    dust.mesh.setEnabled(true);
    dust.vel.set((Math.random() - 0.5) * 1.6, 0.9 + Math.random() * 0.8, -3.5 - Math.random() * 2.0);
  }

  _activateObstacle(type, laneIdx, zPos, tier) {
    const freeObs = this.obstacles.find((o) => !o.active && o.type === type);
    if (!freeObs) return null;

    freeObs.active = true;
    freeObs.nearMissed = false;
    freeObs.soundPlayed = false;
    freeObs.reacted = false;
    freeObs.kickTimer = 0;
    freeObs.pawTimer = 0;
    freeObs.hopPhase = 0;
    freeObs.node.position = new Vector3(this.lanes[laneIdx], 0, zPos);
    freeObs.lateralTargetX = this.lanes[laneIdx];
    freeObs.lateralSpeed = 0;

    if (freeObs.bodyPivot) {
      freeObs.bodyPivot.rotation.setAll(0);
    }

    if (type === 'carcara_swoop') {
      freeObs.moveSpeed = 6.5 + Math.min(6, (tier - 1) * 1.2);
      if (freeObs.birdPivot) {
        freeObs.birdPivot.position.y = 2.45;
      }
    } else if (type === 'donkey' && tier >= 2 && Math.random() < 0.65) {
      freeObs.moveSpeed = 3.4 + Math.min(3.2, (tier - 2) * 0.8);
    } else if (type === 'cow' && tier >= 2 && Math.random() < 0.50) {
      const altLane = Math.max(0, Math.min(2, laneIdx + (laneIdx === 0 ? 1 : laneIdx === 2 ? -1 : Math.random() < 0.5 ? -1 : 1)));
      freeObs.lateralTargetX = this.lanes[altLane];
      freeObs.lateralSpeed = 2.4 + Math.min(1.4, (tier - 2) * 0.35);
      freeObs.moveSpeed = 1.0;
    } else if (type === 'goat' && Math.random() < 0.55) {
      const altLane = Math.max(0, Math.min(2, laneIdx + (laneIdx === 0 ? 1 : laneIdx === 2 ? -1 : Math.random() < 0.5 ? -1 : 1)));
      freeObs.lateralTargetX = this.lanes[altLane];
      freeObs.lateralSpeed = 3.2;
      freeObs.moveSpeed = 1.4;
    } else {
      freeObs.moveSpeed = 0;
    }

    freeObs.node.setEnabled(true);
    return freeObs;
  }

  _pickFrom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  _spawnWave(tier) {
    const zBase = 98;
    const lanesOrder = [0, 1, 2].sort(() => Math.random() - 0.5);

    const lowTypes = ['rock', 'hole', 'cactus_low', 'goat'];
    const slideTypes = ['porteira', 'branch', 'carcara_swoop'];
    const dodgeTypes = ['cow', 'donkey', 'mandacaru'];
    const allTypes = [...lowTypes, ...slideTypes, ...dodgeTypes];

    const r = Math.random();
    let laneCount = 1;
    if (tier === 1) {
      laneCount = r < 0.50 ? 1 : 2;
    } else if (tier === 2) {
      laneCount = r < 0.22 ? 1 : r < 0.78 ? 2 : 3;
    } else if (tier === 3) {
      laneCount = r < 0.08 ? 1 : r < 0.58 ? 2 : 3;
    } else {
      laneCount = r < 0.38 ? 2 : 3;
    }

    if (laneCount === 1) {
      const obsType = this._pickFrom(allTypes);
      const lane = lanesOrder[0];
      this._activateObstacle(obsType, lane, zBase, tier);

      if (slideTypes.includes(obsType)) {
        this._spawnCoinTrail(lane, zBase - 2.2, [0.42, 0.42, 0.42], 3, 2.2);
      } else if (lowTypes.includes(obsType)) {
        this._spawnCoinTrail(lane, zBase - 2.0, [1.1, 1.85, 1.1], 3, 2.0);
      } else {
        this._spawnCoinTrail(lanesOrder[1], zBase - 1.5, 0.85, 3, 2.8);
      }
      return;
    }

    if (laneCount === 2) {
      const obsA = this._pickFrom(allTypes);
      const obsB = this._pickFrom(allTypes);
      this._activateObstacle(obsA, lanesOrder[0], zBase, tier);
      this._activateObstacle(obsB, lanesOrder[1], zBase + (Math.random() < 0.4 ? 4.5 : 0), tier);

      const freeLane = lanesOrder[2];
      this._spawnCoinTrail(freeLane, zBase - 1.5, 0.85, 3, 2.7);
      return;
    }

    const passablePool = [...lowTypes, ...slideTypes];
    const passableLane = lanesOrder[0];
    const passType = this._pickFrom(passablePool);
    this._activateObstacle(passType, passableLane, zBase, tier);

    const otherA = this._pickFrom(allTypes);
    const otherB = this._pickFrom(allTypes);
    this._activateObstacle(otherA, lanesOrder[1], zBase, tier);
    this._activateObstacle(otherB, lanesOrder[2], zBase, tier);

    if (slideTypes.includes(passType)) {
      this._spawnCoinTrail(passableLane, zBase - 1.8, [0.42, 0.42, 0.42], 3, 1.8);
    } else {
      this._spawnCoinTrail(passableLane, zBase - 1.8, [1.15, 1.9, 1.15], 3, 1.8);
    }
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

  _updateSpeciesBehavior(obs, deltaTime, sfx) {
    const z = obs.node.position.z;
    obs.animPhase += deltaTime * 8;

    if (obs.type === 'cow') {
      const alerted = z < 32;
      // Som e reação de alerta quando Lulinha se aproxima
      if (!obs.soundPlayed && z < 44 && z > 10) {
        obs.soundPlayed = true;
        sfx?.playCowMoo(obs.lateralSpeed > 0);
      }
      if (!obs.reacted && z < 26) {
        obs.reacted = true;
        obs.pawTimer = 0.65;
      }
      if (obs.pawTimer > 0) {
        obs.pawTimer = Math.max(0, obs.pawTimer - deltaTime);
      }

      if (obs.lateralSpeed > 0 && z < 48 && z > 12) {
        const diff = obs.lateralTargetX - obs.node.position.x;
        const step = Math.sign(diff) * Math.min(Math.abs(diff), obs.lateralSpeed * deltaTime);
        obs.node.position.x += step;
        obs.bodyPivot.rotation.y = Math.sign(diff) * -0.35;
        this._animateQuadrupedWalk(obs.legs, obs.animPhase * 1.1, 0.34);
      } else {
        obs.bodyPivot.rotation.y *= 0.88;
        this._animateQuadrupedWalk(obs.legs, 0, 0);
        // Pata dianteira direita raspando o chão em reação bovina de alerta!
        if (obs.pawTimer > 0 && obs.legs?.fr) {
          const pawSwing = Math.sin(obs.pawTimer * 18);
          obs.legs.fr.hipPivot.rotation.x = -0.38 + pawSwing * 0.35;
          obs.legs.fr.kneePivot.rotation.x = 0.55;
        }
      }

      if (obs.headPivot) {
        // Pastando devagar longe -> ergue a cabeça encarando com os chifres baixos perto
        const targetHead = alerted ? 0.14 : -0.42 + Math.sin(obs.animPhase * 0.4) * 0.12;
        obs.headPivot.rotation.x += (targetHead - obs.headPivot.rotation.x) * Math.min(1, deltaTime * 7);
      }
      if (obs.bellPivot) {
        obs.bellPivot.rotation.z = Math.sin(obs.animPhase * 1.3) * (alerted ? 0.28 : 0.08);
      }
      if (obs.tailPivot) {
        obs.tailPivot.rotation.z = Math.sin(obs.animPhase * (alerted ? 1.8 : 0.7)) * 0.42;
      }
      if (obs.earL && obs.earR) {
        const earFlap = Math.sin(obs.animPhase * 1.4) * (alerted ? 0.22 : 0.06);
        obs.earL.rotation.z = -0.55 + earFlap;
        obs.earR.rotation.z = 0.55 - earFlap;
      }
      return;
    }

    if (obs.type === 'donkey') {
      const alerted = z < 30;
      if (!obs.soundPlayed && z < 48 && z > 10) {
        obs.soundPlayed = true;
        sfx?.playDonkeyBray();
      }
      if (!obs.reacted && z < 22) {
        obs.reacted = true;
        obs.kickTimer = 0.48;
        this.emitSlideDust(obs.node.position.x, obs.node.position.z + 0.6);
      }
      if (obs.kickTimer > 0) {
        obs.kickTimer = Math.max(0, obs.kickTimer - deltaTime);
      }

      if (obs.moveSpeed > 0) {
        this._animateQuadrupedWalk(obs.legs, obs.animPhase * 1.4, 0.48);
        obs.bodyPivot.position.y = 0.84 + Math.abs(Math.sin(obs.animPhase * 1.4)) * 0.06;
      } else {
        this._animateQuadrupedWalk(obs.legs, 0, 0);
        obs.bodyPivot.position.y = 0.84;
      }

      // Coice defensivo com as patas traseiras ao empacar!
      if (obs.kickTimer > 0 && obs.legs?.bl && obs.legs?.br) {
        const kick = Math.sin((obs.kickTimer / 0.48) * Math.PI);
        obs.legs.bl.hipPivot.rotation.x = kick * 0.85;
        obs.legs.br.hipPivot.rotation.x = kick * 0.75;
        obs.legs.bl.kneePivot.rotation.x = -kick * 0.65;
        obs.legs.br.kneePivot.rotation.x = -kick * 0.65;
      }

      // Orelhas icônicas: atentas para frente -> murcham para trás quando empaca/zurra
      if (obs.earL && obs.earR) {
        const pinBack = alerted ? 0.55 : -0.15 + Math.sin(obs.animPhase * 0.6) * 0.14;
        obs.earL.rotation.x += (pinBack - obs.earL.rotation.x) * Math.min(1, deltaTime * 8);
        obs.earR.rotation.x = obs.earL.rotation.x;
      }
      if (obs.headPivot) {
        obs.headPivot.rotation.x = alerted ? -0.18 + Math.sin(obs.animPhase * 1.5) * 0.12 : 0.05 * Math.sin(obs.animPhase * 0.5);
      }
      if (obs.tailPivot) {
        obs.tailPivot.rotation.z = Math.sin(obs.animPhase * 1.2) * 0.35;
      }
      return;
    }

    if (obs.type === 'goat') {
      if (!obs.soundPlayed && z < 42 && z > 10) {
        obs.soundPlayed = true;
        sfx?.playGoatBleat();
      }
      if (!obs.reacted && z < 34) {
        obs.reacted = true;
        obs.hopPhase = 0.001;
      }

      // Cabriola típica: pulinho ágil + troca de faixa antecipada
      if (obs.hopPhase > 0 && obs.hopPhase < 1) {
        obs.hopPhase = Math.min(1, obs.hopPhase + deltaTime * 1.85);
        const hopY = Math.sin(obs.hopPhase * Math.PI) * 0.62;
        obs.bodyPivot.position.y = 0.56 + hopY;
        obs.bodyPivot.rotation.x = Math.cos(obs.hopPhase * Math.PI) * -0.25;
        this._animateQuadrupedWalk(obs.legs, obs.hopPhase * Math.PI * 2, 0.55);

        if (obs.lateralSpeed > 0) {
          const diff = obs.lateralTargetX - obs.node.position.x;
          const step = Math.sign(diff) * Math.min(Math.abs(diff), obs.lateralSpeed * deltaTime);
          obs.node.position.x += step;
          obs.bodyPivot.rotation.y = Math.sign(diff) * -0.45;
        }
      } else {
        obs.bodyPivot.position.y = 0.56;
        obs.bodyPivot.rotation.x = 0;
        obs.bodyPivot.rotation.y *= 0.85;
        this._animateQuadrupedWalk(obs.legs, obs.moveSpeed > 0 ? obs.animPhase * 1.5 : 0, 0.38);
      }
      if (obs.headPivot) {
        obs.headPivot.rotation.x = z < 26 ? 0.22 : Math.sin(obs.animPhase * 0.8) * 0.1;
      }
      return;
    }

    if (obs.type === 'carcara_swoop' && obs.birdPivot) {
      if (!obs.soundPlayed && z < 44 && z > 12) {
        obs.soundPlayed = true;
        sfx?.playBirdCall('carcara');
      }

      // Voo alto -> mergulho rasante em z = 36..4m -> arremetida pós-passagem!
      let targetY = 2.45;
      let divePitch = 0;
      let wingSpread = 1.0;

      if (z < 36 && z > 0.5) {
        targetY = 1.56;
        divePitch = z > 10 ? 0.24 : -0.05;
        wingSpread = 1.15;
      } else if (z <= 0.5) {
        targetY = 2.6;
        divePitch = -0.35;
      }

      obs.birdPivot.position.y += (targetY - obs.birdPivot.position.y) * Math.min(1, deltaTime * 5.2);
      obs.birdPivot.rotation.x += (divePitch - obs.birdPivot.rotation.x) * Math.min(1, deltaTime * 7);

      const flap = Math.sin(obs.animPhase * 1.7) * 0.44 * wingSpread;
      const outerLag = Math.sin(obs.animPhase * 1.7 - 0.55) * 0.36;
      if (obs.innerWingL && obs.outerWingL) {
        obs.innerWingL.rotation.z = flap;
        obs.outerWingL.rotation.z = outerLag;
      }
      if (obs.innerWingR && obs.outerWingR) {
        obs.innerWingR.rotation.z = -flap;
        obs.outerWingR.rotation.z = -outerLag;
      }
      if (obs.groundShadow) {
        const sScale = Math.max(0.55, 1.15 - obs.birdPivot.position.y * 0.18);
        obs.groundShadow.scaling.set(0.85 * sScale, 0.55 * sScale, 1);
      }
    }
  }

  reset() {
    this._distSinceLastWave = 14;
    this._nextWaveGap = 21;
    for (const obs of this.obstacles) {
      obs.active = false;
      obs.nearMissed = false;
      obs.soundPlayed = false;
      obs.reacted = false;
      obs.kickTimer = 0;
      obs.pawTimer = 0;
      obs.hopPhase = 0;
      obs.node.setEnabled(false);
    }
    for (const coin of this.coins) {
      coin.active = false;
      coin.node.setEnabled(false);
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

  update(deltaTime, speed, distanceMeters, lulinha, sfx, onCoinCollected, onCollision, onNearMiss) {
    this._time += deltaTime;
    const tier = Math.floor(distanceMeters / 500) + 1;

    this._distSinceLastWave += speed * deltaTime;
    if (this._distSinceLastWave >= this._nextWaveGap) {
      this._distSinceLastWave = 0;
      const baseGap = Math.max(12.2, 22.0 - (tier - 1) * 1.65);
      this._nextWaveGap = baseGap + Math.random() * 3.5;
      this._spawnWave(tier);
    }

    const moveZ = speed * deltaTime;
    const playerX = lulinha.root.position.x;
    const playerY = lulinha.root.position.y;
    const isSliding = lulinha.state === 'slide';

    if (isSliding && Math.random() < deltaTime * 22) {
      this.emitSlideDust(playerX);
    }

    // Coleta de moedas antes da checagem de obstáculos para manter contagem sincronizada no fim de corrida
    for (const coin of this.coins) {
      if (!coin.active) continue;
      coin.node.position.z -= moveZ;
      coin.phase += deltaTime * 4.2;
      coin.node.rotation.y = coin.phase;
      coin.node.position.y = coin.baseY + Math.sin(coin.phase * 0.8) * 0.08;

      const hitY = Math.abs(coin.node.position.y - (playerY + (isSliding ? 0.5 : 0.85))) < 1.05;
      if (Math.abs(coin.node.position.z) < 0.95 && Math.abs(coin.node.position.x - playerX) < 1.0 && hitY) {
        this.emitCoinBurst(coin.node.position);
        coin.active = false;
        coin.node.setEnabled(false);
        onCoinCollected?.();
      } else if (coin.node.position.z < -10) {
        coin.active = false;
        coin.node.setEnabled(false);
      }
    }

    for (const obs of this.obstacles) {
      if (!obs.active) continue;

      obs.node.position.z -= (speed + obs.moveSpeed) * deltaTime;
      this._updateSpeciesBehavior(obs, deltaTime, sfx);

      const dz = Math.abs(obs.node.position.z);
      const dx = Math.abs(obs.node.position.x - playerX);

      if (dz < 0.85 && dx < 0.88) {
        let hit = false;
        if (obs.type === 'rock') {
          hit = playerY < 0.72;
        } else if (obs.type === 'cactus_low') {
          hit = playerY < 0.80;
        } else if (obs.type === 'hole') {
          hit = playerY < 0.42;
        } else if (obs.type === 'goat') {
          const bodyTop = (obs.bodyPivot?.position?.y || 0.56) + 0.38;
          hit = playerY < bodyTop;
        } else if (obs.type === 'cow' || obs.type === 'donkey') {
          hit = playerY < 1.48;
        } else if (obs.type === 'mandacaru') {
          hit = playerY < 1.95;
        } else if (obs.type === 'porteira' || obs.type === 'branch' || obs.type === 'carcara_swoop') {
          hit = !isSliding && playerY < 1.98;
        }

        if (hit) {
          onCollision?.(obs.type);
          return;
        }
      } else if (!obs.nearMissed && dz < 1.15 && dx >= 0.88 && dx < 2.25) {
        obs.nearMissed = true;
        if (obs.type === 'donkey') {
          obs.kickTimer = 0.45;
          sfx?.playDonkeyBray();
        } else if (obs.type === 'cow') {
          obs.pawTimer = 0.5;
          sfx?.playCowBell();
        } else if (obs.type === 'goat') {
          sfx?.playGoatBleat();
        }
        onNearMiss?.();
      }

      if (obs.node.position.z < -12) {
        obs.active = false;
        obs.nearMissed = false;
        obs.soundPlayed = false;
        obs.reacted = false;
        obs.node.setEnabled(false);
      }
    }

    for (const sp of this.coinSparks) {
      if (!sp.active) continue;
      sp.life += deltaTime;
      if (sp.life >= sp.maxLife) {
        sp.active = false;
        sp.mesh.setEnabled(false);
        continue;
      }
      const k = 1 - sp.life / sp.maxLife;
      sp.mesh.position.addInPlace(sp.vel.scale(deltaTime));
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
      d.mesh.position.addInPlace(d.vel.scale(deltaTime));
      d.mesh.scaling.setAll(k * 0.9);
    }
  }
}
