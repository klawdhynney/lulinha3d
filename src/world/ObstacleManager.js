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
    this._lastWaveSig = '';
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
    // Base creme clara da cabra nordestina
    ctx.fillStyle = '#f2eadc';
    ctx.fillRect(0, 0, 256, 256);

    // Manchas caramelo orgânicas (sem recorte retangular reto)
    ctx.fillStyle = '#8f4d24';
    const patches = [
      [58, 72, 68, 52, -0.25],
      [44, 184, 62, 48, 0.35],
      [112, 134, 44, 34, 0.15],
      [182, 108, 48, 36, 0.32],
      [212, 206, 36, 26, -0.4],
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

    // Sombra ventral suave para dar volume cartoon
    const vGrad = ctx.createLinearGradient(0, 0, 0, 256);
    vGrad.addColorStop(0, 'rgba(255, 250, 240, 0.08)');
    vGrad.addColorStop(0.72, 'rgba(0, 0, 0, 0)');
    vGrad.addColorStop(1, 'rgba(72, 40, 18, 0.22)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 256, 256);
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
      leafLight: makeMat('obsLeafLight', 0.38, 0.58, 0.22),
      dirtBase: makeMat('obsDirtBase', 0.60, 0.37, 0.20),
      cowHide: cowMat,
      cowPatch: makeMat('obsCowPatch', 0.44, 0.21, 0.10),
      cowCream: makeMat('obsCowCream', 0.92, 0.86, 0.76),
      cowMuzzle: makeMat('obsCowMuzzle', 0.82, 0.58, 0.52),
      horn: makeMat('obsHorn', 0.86, 0.79, 0.64),
      hoofDark: makeMat('obsHoofDark', 0.16, 0.13, 0.11),
      eyeDark: makeMat('obsEyeDark', 0.08, 0.06, 0.05, 0, 0.4),
      eyeWhite: makeMat('obsEyeWhite', 0.98, 0.98, 0.97, 0.04, 0.15),
      bellGold: makeMat('obsBellGold', 0.92, 0.74, 0.16, 0.12, 0.3),
      strapRed: makeMat('obsStrapRed', 0.78, 0.16, 0.12),
      donkeyHide: donkeyMat,
      donkeyPale: makeMat('obsDonkeyPale', 0.82, 0.77, 0.70),
      donkeyDark: makeMat('obsDonkeyDark', 0.24, 0.20, 0.18),
      donkeyBlanket: makeMat('obsDonkeyBlanket', 0.72, 0.22, 0.16),
      donkeySaddle: makeMat('obsDonkeySaddle', 0.62, 0.42, 0.20),
      goatHide: goatMat,
      goatCaramel: makeMat('obsGoatCaramel', 0.56, 0.30, 0.14),
      goatMuzzle: makeMat('obsGoatMuzzle', 0.88, 0.80, 0.70),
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
      for (let copy = 0; copy < 4; copy++) {
        const built = this._buildObstacleByType(type, idCounter++);
        built.node.setEnabled(false);
        this.obstacles.push({
          ...built,
          type,
          active: false,
          nearMissed: false,
          animalReactedNear: false,
          soundPlayed: false,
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

      body.isPickable = false;
      body.doNotSyncBoundingInfo = true;
      rim.isPickable = false;
      rim.doNotSyncBoundingInfo = true;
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

    // 4 pernas articuladas
    const legs = {
      fl: this._buildArticulatedLeg(bodyPivot, `cowLegFL_${idx}`, new Vector3(0.24, -0.22, -0.48), this._materials.cowCream, this._materials.hoofDark, 0.38, 0.36, 0.11, 0.075, 0.065),
      fr: this._buildArticulatedLeg(bodyPivot, `cowLegFR_${idx}`, new Vector3(-0.24, -0.22, -0.48), this._materials.cowCream, this._materials.hoofDark, 0.38, 0.36, 0.11, 0.075, 0.065),
      bl: this._buildArticulatedLeg(bodyPivot, `cowLegBL_${idx}`, new Vector3(0.24, -0.20, 0.50), this._materials.cowCream, this._materials.hoofDark, 0.40, 0.36, 0.125, 0.078, 0.065),
      br: this._buildArticulatedLeg(bodyPivot, `cowLegBR_${idx}`, new Vector3(-0.24, -0.20, 0.50), this._materials.cowCream, this._materials.hoofDark, 0.40, 0.36, 0.125, 0.078, 0.065),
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

    // Orelhas com pivô na raiz da cabeça
    const earPivotL = new TransformNode(`cowEarPivL_${idx}`, this.scene);
    earPivotL.parent = headPivot;
    earPivotL.position = new Vector3(0.18, 0.10, -0.07);
    const earL = MeshBuilder.CreateSphere(`cowEarL_${idx}`, { diameter: 0.24, segments: 6 }, this.scene);
    earL.material = this._materials.cowPatch;
    earL.parent = earPivotL;
    earL.scaling = new Vector3(1.15, 0.35, 0.65);
    earL.position = new Vector3(0.11, -0.04, 0);
    earL.rotation.z = -0.35;

    const earPivotR = new TransformNode(`cowEarPivR_${idx}`, this.scene);
    earPivotR.parent = headPivot;
    earPivotR.position = new Vector3(-0.18, 0.10, -0.07);
    const earR = MeshBuilder.CreateSphere(`cowEarR_${idx}`, { diameter: 0.24, segments: 6 }, this.scene);
    earR.material = this._materials.cowPatch;
    earR.parent = earPivotR;
    earR.scaling = new Vector3(1.15, 0.35, 0.65);
    earR.position = new Vector3(-0.11, -0.04, 0);
    earR.rotation.z = 0.35;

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
      fl: this._buildArticulatedLeg(bodyPivot, `dnkLegFL_${idx}`, new Vector3(0.18, -0.18, -0.40), this._materials.donkeyHide, this._materials.hoofDark, 0.34, 0.34, 0.085, 0.058, 0.052),
      fr: this._buildArticulatedLeg(bodyPivot, `dnkLegFR_${idx}`, new Vector3(-0.18, -0.18, -0.40), this._materials.donkeyHide, this._materials.hoofDark, 0.34, 0.34, 0.085, 0.058, 0.052),
      bl: this._buildArticulatedLeg(bodyPivot, `dnkLegBL_${idx}`, new Vector3(0.18, -0.18, 0.42), this._materials.donkeyHide, this._materials.hoofDark, 0.35, 0.33, 0.098, 0.06, 0.052),
      br: this._buildArticulatedLeg(bodyPivot, `dnkLegBR_${idx}`, new Vector3(-0.18, -0.18, 0.42), this._materials.donkeyHide, this._materials.hoofDark, 0.35, 0.33, 0.098, 0.06, 0.052),
    };

    // Pescoço arqueado + crina arrepiada + cabeça esculpida + focinho claro + olhos + orelhas articuladas na raiz
    const headPivot = new TransformNode(`donkeyHead_${idx}`, this.scene);
    headPivot.parent = bodyPivot;
    headPivot.position = new Vector3(0, 0.14, -0.56);

    const neck = MeshBuilder.CreateCylinder(`donkeyNeck_${idx}`, { diameterTop: 0.24, diameterBottom: 0.34, height: 0.52, tessellation: 7 }, this.scene);
    neck.material = this._materials.donkeyHide;
    neck.parent = headPivot;
    neck.rotation.x = 0.52;
    neck.position = new Vector3(0, 0.18, -0.06);

    const mane = MeshBuilder.CreateCapsule(`donkeyMane_${idx}`, { radius: 0.048, height: 0.46, tessellation: 6 }, this.scene);
    mane.material = this._materials.donkeyDark;
    mane.parent = headPivot;
    mane.scaling = new Vector3(0.75, 1.0, 1.35);
    mane.position = new Vector3(0, 0.24, 0.06);
    mane.rotation.x = 0.52;

    const head = MeshBuilder.CreateSphere(`donkeySkull_${idx}`, { diameter: 0.30, segments: 7 }, this.scene);
    head.material = this._materials.donkeyHide;
    head.parent = headPivot;
    head.scaling = new Vector3(0.84, 0.88, 1.32);
    head.rotation.x = -0.32;
    head.position = new Vector3(0, 0.38, -0.22);

    const muzzle = MeshBuilder.CreateSphere(`donkeyMuzzle_${idx}`, { diameter: 0.23, segments: 7 }, this.scene);
    muzzle.material = this._materials.donkeyPale;
    muzzle.parent = headPivot;
    muzzle.scaling = new Vector3(0.92, 0.84, 1.35);
    muzzle.position = new Vector3(0, 0.28, -0.44);

    [-1, 1].forEach((dir, i) => {
      const nostril = MeshBuilder.CreateSphere(`dnkNostril_${idx}_${i}`, { diameter: 0.028, segments: 4 }, this.scene);
      nostril.material = this._materials.eyeDark;
      nostril.parent = headPivot;
      nostril.position = new Vector3(dir * 0.048, 0.295, -0.575);
    });

    const eyeL = this._buildExpressiveEye(headPivot, `dnkEyeL_${idx}`, new Vector3(0.115, 0.42, -0.265), 0.036, 1);
    const eyeR = this._buildExpressiveEye(headPivot, `dnkEyeR_${idx}`, new Vector3(-0.115, 0.42, -0.265), 0.036, -1);

    // Orelhas icônicas do jumento com pivô na base do crânio (sem atravessar a cabeça ao murchar!)
    const earPivotL = new TransformNode(`dnkEarPivL_${idx}`, this.scene);
    earPivotL.parent = headPivot;
    earPivotL.position = new Vector3(0.088, 0.49, -0.14);
    const earL = MeshBuilder.CreateCapsule(`dnkEarL_${idx}`, { radius: 0.046, height: 0.36, tessellation: 6 }, this.scene);
    earL.material = this._materials.donkeyDark;
    earL.parent = earPivotL;
    earL.scaling = new Vector3(0.92, 1.0, 0.65);
    earL.position = new Vector3(0.025, 0.155, 0);
    earL.rotation.z = -0.18;

    const earPivotR = new TransformNode(`dnkEarPivR_${idx}`, this.scene);
    earPivotR.parent = headPivot;
    earPivotR.position = new Vector3(-0.088, 0.49, -0.14);
    const earR = MeshBuilder.CreateCapsule(`dnkEarR_${idx}`, { radius: 0.046, height: 0.36, tessellation: 6 }, this.scene);
    earR.material = this._materials.donkeyDark;
    earR.parent = earPivotR;
    earR.scaling = new Vector3(0.92, 1.0, 0.65);
    earR.position = new Vector3(-0.025, 0.155, 0);
    earR.rotation.z = 0.18;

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
      mesh.doNotSyncBoundingInfo = true;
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

    const beak = MeshBuilder.CreateCylinder(`ccBeak_${idx}`, { diameterTop: 0.015, diameterBottom: 0.09, height: 0.18, tessellation: 5 }, this.scene);
    beak.material = this._materials.carcaraBeak;
    beak.parent = headPivot;
    beak.rotation.x = -Math.PI / 2 - 0.35;
    beak.position = new Vector3(0, -0.045, -0.20);

    // Cauda articulada em leque (abre/abaixa no mergulho e arremetida)
    const tailPivot = new TransformNode(`ccTailPiv_${idx}`, this.scene);
    tailPivot.parent = birdPivot;
    tailPivot.position = new Vector3(0, 0.03, 0.34);

    const tail = MeshBuilder.CreateCylinder(`ccTail_${idx}`, { diameterTop: 0.12, diameterBottom: 0.44, height: 0.42, tessellation: 6 }, this.scene);
    tail.material = this._materials.carcaraWhite;
    tail.parent = tailPivot;
    tail.rotation.x = -Math.PI / 2 + 0.12;
    tail.position = new Vector3(0, 0.01, 0.16);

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
    const outMeshL = MeshBuilder.CreateSphere(`ccOutML_${idx}`, { diameter: 0.54, segments: 6 }, this.scene);
    outMeshL.material = this._materials.carcaraCap;
    outMeshL.parent = outerWingL;
    outMeshL.scaling = new Vector3(1.06, 0.09, 0.50);
    outMeshL.position = new Vector3(-0.25, 0, 0.08);
    outMeshL.rotation.y = 0.22;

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
    const outMeshR = MeshBuilder.CreateSphere(`ccOutMR_${idx}`, { diameter: 0.54, segments: 6 }, this.scene);
    outMeshR.material = this._materials.carcaraCap;
    outMeshR.parent = outerWingR;
    outMeshR.scaling = new Vector3(1.06, 0.09, 0.50);
    outMeshR.position = new Vector3(0.25, 0, 0.08);
    outMeshR.rotation.y = -0.22;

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

  _spawnCoinTrail(laneIdx, startZ, arcHeight = 0.85, count = 3, gapZ = 2.6) {
    for (let i = 0; i < count; i++) {
      const freeCoin = this.coins.find((c) => !c.active);
      if (!freeCoin) break;
      freeCoin.active = true;
      const yPos = Array.isArray(arcHeight) ? arcHeight[i] || 0.85 : arcHeight;
      freeCoin.baseY = yPos;
      freeCoin.node.position.set(this.lanes[laneIdx], yPos, startZ + i * gapZ);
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

  emitNearMissBurst(playerX, obsX) {
    const midX = (playerX + obsX) * 0.5;
    const awayDir = Math.sign(playerX - obsX) || 1;
    // Efeito sutil de vento/poeira e 2 faíscas rápidas marcando a raspada sem poluir a visão
    for (let i = 0; i < 2; i++) {
      const dust = this.dustPuffs.find((d) => !d.active);
      if (!dust) break;
      dust.active = true;
      dust.life = 0.08;
      dust.mesh.position.set(midX + (Math.random() - 0.5) * 0.25, 0.48 + i * 0.32, 0.2);
      dust.mesh.scaling.setAll(0.58);
      dust.mesh.setEnabled(true);
      dust.vel.set(awayDir * (1.8 + Math.random() * 0.9), 0.7 + Math.random() * 0.5, -5.2 - i * 1.2);
    }
    for (let i = 0; i < 2; i++) {
      const spark = this.coinSparks.find((s) => !s.active);
      if (!spark) break;
      spark.active = true;
      spark.life = 0.10;
      spark.mesh.position.set(midX, 0.85 + i * 0.22, 0.15);
      spark.mesh.scaling.setAll(0.72);
      spark.mesh.setEnabled(true);
      spark.vel.set(awayDir * (2.4 + i * 0.8), 1.6 + Math.random() * 0.8, -3.8);
    }
  }

  _activateObstacle(type, laneIdx, zPos, tier, blockedLanes = null, allowLateral = true) {
    const freeObs = this.obstacles.find((o) => !o.active && o.type === type);
    if (!freeObs) return null;

    freeObs.active = true;
    freeObs.nearMissed = false;
    freeObs.animalReactedNear = false;
    freeObs.soundPlayed = false;
    freeObs.reacted = false;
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
    freeObs.node.position.set(this.lanes[laneIdx], 0, zPos);
    freeObs.lateralTargetX = this.lanes[laneIdx];
    freeObs.lateralSpeed = 0;

    if (freeObs.bodyPivot) {
      freeObs.bodyPivot.rotation.setAll(0);
      if (type === 'goat') {
        freeObs.bodyPivot.position.y = 0.56;
      } else if (type === 'cow') {
        freeObs.bodyPivot.position.y = 0.96;
      } else if (type === 'donkey') {
        freeObs.bodyPivot.position.y = 0.84;
      }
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
      freeObs.moveSpeed = 6.5 + Math.min(6, (tier - 1) * 1.2);
      if (freeObs.birdPivot) {
        freeObs.birdPivot.position.y = freeObs.cruiseY;
      }
    } else if (type === 'donkey' && tier >= 2 && Math.random() < 0.65 && !this._hasUnsafeFastOverlap(laneIdx, zPos, 28)) {
      freeObs.moveSpeed = 3.4 + Math.min(3.2, (tier - 2) * 0.8);
    } else if (type === 'cow' && allowLateral && tier >= 2 && Math.random() < 0.50) {
      const altLane = pickFreeAdjLane();
      if (altLane >= 0) {
        freeObs.lateralTargetX = this.lanes[altLane];
        freeObs.lateralSpeed = 2.4 + Math.min(1.4, (tier - 2) * 0.35);
        freeObs.moveSpeed = 1.0;
        blockedLanes?.add(altLane);
      } else {
        freeObs.moveSpeed = 0;
      }
    } else if (type === 'goat' && allowLateral && Math.random() < 0.55) {
      const altLane = pickFreeAdjLane();
      if (altLane >= 0) {
        freeObs.lateralTargetX = this.lanes[altLane];
        freeObs.lateralSpeed = 3.2;
        freeObs.moveSpeed = 1.4;
        blockedLanes?.add(altLane);
      } else {
        freeObs.moveSpeed = 0;
      }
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

  _hasUnsafeFastOverlap(laneIdx, zSpawn, minGap = 40) {
    // Evita que animais velozes (Carcará/Jegue correndo) alcancem outro obstáculo na mesma faixa antes de z = 0
    const laneX = this.lanes[laneIdx];
    for (const obs of this.obstacles) {
      if (!obs.active) continue;
      if (Math.abs(obs.node.position.x - laneX) < 1.0 && obs.node.position.z > zSpawn - minGap) {
        return true;
      }
    }
    return false;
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

    const pickSafeType = (pool, laneIdx, prevType = null) => {
      let chosen = this._pickFrom(pool, prevType);
      if (chosen === 'carcara_swoop' && this._hasUnsafeFastOverlap(laneIdx, zBase)) {
        chosen = this._pickFrom(pool.filter((t) => t !== 'carcara_swoop'), prevType);
      }
      return chosen;
    };

    if (laneCount === 1) {
      const lane = lanesOrder[0];
      const obsType = pickSafeType(allTypes, lane, this._lastWaveSig);
      this._lastWaveSig = obsType;
      const blocked = new Set([lane]);
      this._activateObstacle(obsType, lane, zBase, tier, blocked, true);

      if (slideTypes.includes(obsType)) {
        this._spawnCoinTrail(lane, zBase - 2.2, [0.42, 0.42, 0.42], 3, 2.2);
      } else if (lowTypes.includes(obsType)) {
        this._spawnCoinTrail(lane, zBase - 2.0, [1.1, 1.85, 1.1], 3, 2.0);
      } else {
        const coinLane = blocked.has(lanesOrder[1]) ? lanesOrder[2] : lanesOrder[1];
        this._spawnCoinTrail(coinLane, zBase - 1.5, 0.85, 3, 2.8);
      }
      return;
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

      this._activateObstacle(obsA, laneA, zBase, tier, blocked, !bothTallDodge);
      this._activateObstacle(obsB, laneB, zBase + (Math.random() < 0.4 ? 4.5 : 0), tier, blocked, !bothTallDodge);

      this._spawnCoinTrail(freeLane, zBase - 1.5, 0.85, 3, 2.7);
      return;
    }

    const passablePool = [...lowTypes, ...slideTypes];
    const passableLane = lanesOrder[0];
    const passType = pickSafeType(passablePool, passableLane, this._lastWaveSig);
    this._lastWaveSig = passType;

    // Em onda de 3 pistas, desabilita cruzamento lateral para nunca sobrepor obstáculos ou fechar a rota superável
    const blockedAll = new Set([0, 1, 2]);
    this._activateObstacle(passType, passableLane, zBase, tier, blockedAll, false);

    const otherA = pickSafeType(allTypes, lanesOrder[1], passType);
    const otherB = pickSafeType(allTypes, lanesOrder[2], otherA);
    this._activateObstacle(otherA, lanesOrder[1], zBase, tier, blockedAll, false);
    this._activateObstacle(otherB, lanesOrder[2], zBase, tier, blockedAll, false);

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
  }

  _updateDonkeyBehavior(obs, deltaTime, sfx, playerX) {
    const z = obs.node.position.z;
    const dxPlayer = playerX - obs.node.position.x;
    const noticing = z < 42 && z > 26;
    const alerted = z < 30 && z > -1.0;

    if (!obs.soundPlayed && z < 48 && z > 10) {
      obs.soundPlayed = true;
      obs.brayTimer = 0.72;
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
  }

  _updateSpeciesBehavior(obs, deltaTime, sfx, playerX = 0) {
    obs.animPhase += deltaTime * 8;

    if (obs.type === 'cow') {
      this._updateCowBehavior(obs, deltaTime, sfx, playerX);
      return;
    }

    if (obs.type === 'donkey') {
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

    if (obs.type === 'branch' && obs.foliagePivot) {
      obs.foliagePivot.rotation.z = Math.sin(this._time * 2.2 + obs.animPhase * 0.15) * 0.04;
    }
  }

  reset() {
    this._distSinceLastWave = 14;
    this._nextWaveGap = 21;
    this._lastWaveSig = '';
    for (const obs of this.obstacles) {
      obs.active = false;
      obs.nearMissed = false;
      obs.animalReactedNear = false;
      obs.soundPlayed = false;
      obs.reacted = false;
      obs.kickTimer = 0;
      obs.pawTimer = 0;
      obs.hopPhase = 0;
      obs.startleTimer = 0;
      obs.landBounceTimer = 0;
      obs.brayTimer = 0;
      obs.pawDustDone = false;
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

    let imminentDanger = 0;

    for (const obs of this.obstacles) {
      if (!obs.active) continue;

      obs.node.position.z -= (speed + obs.moveSpeed) * deltaTime;
      this._updateSpeciesBehavior(obs, deltaTime, sfx, playerX);

      const zObs = obs.node.position.z;
      const dz = Math.abs(zObs);
      const dx = Math.abs(obs.node.position.x - playerX);

      // Antecipação de perigo imediato na mesma faixa (alimenta expressão facial coerente do Lulinha)
      if (zObs > 1.0 && zObs < 11.5 && dx < 0.85) {
        const threat = 1 - (zObs - 1.0) / 10.5;
        if (threat > imminentDanger) {
          imminentDanger = threat;
        }
      }

      const zHitWindow = obs.type === 'hole' ? 0.78 : 0.85;
      if (dz < zHitWindow && dx < 0.88) {
        let hit = false;
        if (obs.type === 'rock') {
          hit = playerY < 0.72;
        } else if (obs.type === 'cactus_low') {
          hit = playerY < 0.80;
        } else if (obs.type === 'hole') {
          hit = playerY < 0.42;
        } else if (obs.type === 'goat') {
          const bodyTop = Math.min(1.12, (obs.bodyPivot?.position?.y || 0.56) + 0.38);
          hit = playerY < bodyTop;
        } else if (obs.type === 'cow' || obs.type === 'donkey') {
          hit = playerY < 1.92;
        } else if (obs.type === 'mandacaru') {
          hit = playerY < 1.95;
        } else if (obs.type === 'porteira' || obs.type === 'branch' || obs.type === 'carcara_swoop') {
          hit = !isSliding && playerY < 1.98;
        }

        if (hit) {
          lulinha.setDangerLevel?.(0);
          onCollision?.(obs.type);
          return;
        }
      } else {
        const nearDir = Math.sign(obs.node.position.x - playerX) || 1;
        // Reação viva dos animais quando o Lulinha passa na pista vizinha
        if (!obs.animalReactedNear && dz < 1.35 && dx >= 0.88 && dx < 2.45) {
          obs.animalReactedNear = true;
          if (obs.type === 'donkey') {
            obs.kickTimer = 0.45;
            obs.startleTimer = 0.64;
            obs.startleDir = nearDir;
            sfx?.playDonkeyBray();
          } else if (obs.type === 'cow') {
            obs.pawTimer = 0.5;
            obs.startleTimer = 0.62;
            obs.startleDir = nearDir;
            sfx?.playCowBell();
          } else if (obs.type === 'goat') {
            obs.startleTimer = 0.68;
            obs.startleDir = nearDir;
            sfx?.playGoatBleat();
          } else if (obs.type === 'carcara_swoop') {
            obs.startleTimer = 0.55;
            obs.startleDir = nearDir;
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
        obs.reacted = false;
        obs.node.setEnabled(false);
      }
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
