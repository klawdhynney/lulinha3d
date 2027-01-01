import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.pure.js';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder.pure.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.pure.js';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder.pure.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.pure.js';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.pure.js';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder.pure.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.pure.js';
import { Vector3, Quaternion, Matrix } from '@babylonjs/core/Maths/math.vector.pure.js';
import { AnimationPropertiesOverride } from '@babylonjs/core/Animations/animationPropertiesOverride.js';
import '@babylonjs/loaders/glTF/2.0/glTFLoader.js';
import { Lulinha } from './Lulinha.js';

/**
 * Carregador do modelo 3D oficial do Lulinha (/models/lulinha.glb).
 * - Normaliza altura (~1.82m) com os pés em Y = 0.
 * - Controla animações naturais (Idle, Run, Jump, Slide, Fall) com blending suave e velocidade dinâmica.
 * - Mantém piscar natural infantil e expressão facial sutil (sem falas nem gritos).
 */
export class LulinhaGLB {
  constructor(scene, variant = 'v2') {
    this.scene = scene;
    this.variant = variant === 'classic' ? 'classic' : 'v2';
    this.modelFile = this.variant === 'classic' ? 'lulinha.glb' : 'lulinha_v2.glb';
    this.glbUrl = `./models/${this.modelFile}`;

    this.root = new TransformNode('lulinhaRoot', scene);
    this.root.position = new Vector3(0, 0, 0);

    // Pivô intermediário (sem rotationQuaternion) para aplicar inclinação, pitch, giro e squash/stretch
    // sem conflitar com o rotationQuaternion de conversão de eixos do nó __root__ do GLTFLoader.
    this._motionPivot = new TransformNode('lulinhaMotionPivot', scene);
    this._motionPivot.parent = this.root;

    this.state = 'idle';
    this._loopPreview = false;
    this._leanZ = 0;
    this._nearMissTimer = 0;
    this._nearMissDir = 1;
    this._celebrateTimer = 0;
    this._celebrateIntensity = 0;
    this._dangerLevel = 0;
    this._verticalVel = 0;
    this._squashY = 1;
    this._squashXZ = 1;
    this._knockbackX = 0;
    this._knockbackZ = 0;
    this._knockbackPitch = 0;
    this._hitStopFrozen = false;
    this._pitchX = 0;
    this._turnY = 0;
    this._headTime = 0;
    this._landAbsorbTimer = 0;
    this._runSpeed = 16;
    this._loaded = false;
    this._isPaused = false;
    this._animations = new Map();
    this._currentAnim = null;
    this._morphMap = new Map();
    this._morphValues = new Map();
    this._visualRoot = null;
    this._visualBasePos = null;
    this._baseScaleX = 1;
    this._baseScaleY = 1;
    this._baseScaleZ = 1;
    this._headNode = null;
    this._bones = new Map();
    this._headAdditiveQuat = Quaternion.Identity();
    this._riderPose = {
      hips: new Quaternion(0, 0, 0, 1),
      spine: Quaternion.FromEulerAngles(0.10, 0, 0),
      chest: Quaternion.FromEulerAngles(0.06, 0, 0),
      thighL: new Quaternion(-0.8003, -0.4864, -0.1858, -0.2974),
      shinL: new Quaternion(0.2817, -0.1166, 0.3568, 0.8830),
      thighR: new Quaternion(-0.8003, 0.4864, 0.1858, -0.2974),
      shinR: new Quaternion(0.2817, 0.1166, -0.3568, 0.8830),
      upperArmL: new Quaternion(-0.08, -0.34, -0.02, 0.936).normalize(),
      forearmL: new Quaternion(-0.48, -0.32, 0.02, 0.816).normalize(),
      upperArmR: new Quaternion(-0.08, 0.34, 0.02, 0.936).normalize(),
      forearmR: new Quaternion(-0.48, 0.32, -0.02, 0.816).normalize(),
      footL: new Quaternion(-0.344, 0.158, -0.223, 0.898).normalize(),
      footR: new Quaternion(-0.344, -0.158, 0.223, 0.898).normalize(),
      toeL: new Quaternion(-0.072, 0.438, -0.208, 0.871).normalize(),
      toeR: new Quaternion(-0.072, -0.438, 0.208, 0.871).normalize(),
    };
    // Pose sentada no banco da carroça (pernas juntas à frente, tronco ereto segurando as rédeas)
    this._cartDriverPose = {
      spine: Quaternion.FromEulerAngles(0.03, 0, 0),
      chest: Quaternion.FromEulerAngles(0.02, 0, 0),
      thighL: new Quaternion(-0.68, -0.08, -0.04, -0.72).normalize(),
      shinL: new Quaternion(0.58, 0.02, 0.04, 0.81).normalize(),
      thighR: new Quaternion(-0.68, 0.08, 0.04, -0.72).normalize(),
      shinR: new Quaternion(0.58, -0.02, -0.04, 0.81).normalize(),
      upperArmL: new Quaternion(-0.18, -0.26, -0.04, 0.95).normalize(),
      forearmL: new Quaternion(-0.46, -0.20, 0.02, 0.86).normalize(),
      upperArmR: new Quaternion(-0.18, 0.26, 0.04, 0.95).normalize(),
      forearmR: new Quaternion(-0.46, 0.20, -0.02, 0.86).normalize(),
      footL: new Quaternion(-0.16, 0.04, -0.04, 0.98).normalize(),
      footR: new Quaternion(-0.16, -0.04, 0.04, 0.98).normalize(),
      toeL: new Quaternion(0, 0, 0, 1),
      toeR: new Quaternion(0, 0, 0, 1),
    };
    this._idleArmPose = {
      upperArmL: new Quaternion(-0.3038, -0.5206, 0.3292, 0.7269).normalize(),
      forearmL: new Quaternion(-0.0701, -0.0213, 0.0108, 0.9973).normalize(),
      handL: new Quaternion(0.0107, 0.0030, 0.0106, 0.9999).normalize(),
      upperArmR: new Quaternion(-0.3038, 0.5206, -0.3292, 0.7269).normalize(),
      forearmR: new Quaternion(-0.0701, 0.0213, -0.0108, 0.9973).normalize(),
      handR: new Quaternion(0.0107, -0.0030, -0.0106, 0.9999).normalize(),
    };
    this._idleBreathQuatL = Quaternion.Identity();
    this._idleBreathQuatR = Quaternion.Identity();
    this._riderHipsAnimQuat = Quaternion.Identity();
    this._fallback = null;
    this._mountGlb = null;
    this._mountGallopPhase = 0;
    this._dogGlb = null;
    this._heightAboveGround = 0;
    this._groundY = 0;
    this._slopePitch = 0;
    this._dogGroundY = 0;
    this._isRiverCrossing = false;
    this._backpack = null;
    this._backpackAnchor = null;
    this._backpackPop = 0;
    this._backpackWorldPos = new Vector3(0, 0.9, -0.22);
    this._invMotionMat = Matrix.Identity();
    this._tmpLocalVec = new Vector3();

    // Piscada natural infantil
    this._blinkCooldown = 2.2;
    this._blinkProgress = 0;
    this._isBlinking = false;
    this._doubleBlinkQueued = false;

    if (!this.scene.animationPropertiesOverride) {
      this.scene.animationPropertiesOverride = new AnimationPropertiesOverride();
      this.scene.animationPropertiesOverride.enableBlending = true;
      this.scene.animationPropertiesOverride.blendingSpeed = 0.25;
    }

    // Aplica pose de cavaleiro sentado (na carroça ou na montaria), slide agachado em v2, trava root-motion horizontal em v2 e aplica micro-movimentos de cabeça
    this._afterAnimObserver = this.scene.onAfterAnimationsObservable.add(() => {
      if (this._isPaused) return;
      const isCart = (this._powerupVisuals?.cartTimer || 0) > 0 && this.state !== 'fall';
      const isMounted = (this._powerupVisuals?.mountTimer || 0) > 0 && this.state !== 'fall';
      if (isCart && this._bones.size > 0) {
        this._applyCartDriverPose();
      } else if (isMounted && this._bones.size > 0) {
        this._applyMountedRiderPose();
      } else if (this.variant === 'v2' && this.state === 'slide' && this._v2RestPose) {
        this._applyV2SlidePose();
      } else if (this.variant === 'v2' && this.state === 'jump' && this._v2RestPose) {
        this._applyV2JumpPose();
      } else if (this.variant !== 'v2' && this.state === 'idle' && this._bones.size > 0) {
        this._applyIdleNaturalArms();
      }
      if (this.variant === 'v2' && this._visualRoot && this._motionPivot) {
        const hip = this._bones.get('hip');
        if (hip) {
          if (this._visualBasePos) {
            this._visualRoot.position.x = this._visualBasePos.x;
            this._visualRoot.position.z = this._visualBasePos.z;
          }
          this._motionPivot.computeWorldMatrix(true);
          this._visualRoot.computeWorldMatrix(true);
          hip.computeWorldMatrix(true);
          this._motionPivot.getWorldMatrix().invertToRef(this._invMotionMat);
          Vector3.TransformCoordinatesToRef(hip.getAbsolutePosition(), this._invMotionMat, this._tmpLocalVec);
          const compX = Math.max(-0.6, Math.min(0.6, this._tmpLocalVec.x));
          const compZ = Math.max(-0.6, Math.min(0.6, this._tmpLocalVec.z));
          this._visualRoot.position.x -= compX;
          this._visualRoot.position.z -= compZ;
        }
      }
      if (!this._headNode || !this._headNode.rotationQuaternion) return;
      if (!isMounted && (!this._currentAnim || !this._currentAnim.isPlaying)) return;
      this._headNode.rotationQuaternion.multiplyInPlace(this._headAdditiveQuat);
    });

    this.ready = this._loadModel();
    this._createContactShadow();
    this._createPowerupAuras();
    this._createMountRig();
    this.mountReady = this._loadMountModel();
    this.cartReady = this._loadCartModel();
    this.dogReady = this._loadDogModel();
    this.backpackReady = this._loadBackpackModel();
    this._cartWheelAngle = 0;
  }

  _buildHorseCoatTexture() {
    const tex = new DynamicTexture('mountHorseCoatTex', { width: 512, height: 512 }, this.scene, true);
    const ctx = tex.getContext();

    // Pelagem branca / tordilha clara luminosa com sombreamento suave de volume
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, '#ffffff');
    grad.addColorStop(0.45, '#f6f2ea');
    grad.addColorStop(0.78, '#e8e2d6');
    grad.addColorStop(1.0, '#cfc7ba');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Micro-fios delicados de pelagem branca/prata
    let seed = 7319;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 3200; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const len = 5 + rand() * 11;
      const bright = rand() > 0.5;
      ctx.fillStyle = bright ? 'rgba(255, 255, 255, 0.25)' : 'rgba(170, 162, 150, 0.14)';
      ctx.fillRect(x, y, len, 1.3);
    }

    tex.anisotropicFilteringLevel = 4;
    tex.update();
    return tex;
  }

  _buildSaddleBlanketTexture() {
    const tex = new DynamicTexture('mountBlanketTex', { width: 256, height: 256 }, this.scene, true);
    const ctx = tex.getContext();
    ctx.fillStyle = '#c81c24';
    ctx.fillRect(0, 0, 256, 256);

    // Detalhes listrados de manta nordestina artesanal (ouro + creme + bordô)
    ctx.fillStyle = '#f4d35e';
    ctx.fillRect(0, 26, 256, 14);
    ctx.fillRect(0, 216, 256, 14);
    ctx.fillStyle = '#fbf3de';
    ctx.fillRect(0, 46, 256, 8);
    ctx.fillRect(0, 202, 256, 8);
    ctx.fillStyle = 'rgba(110, 10, 18, 0.35)';
    for (let x = 0; x < 256; x += 24) {
      ctx.fillRect(x, 0, 6, 256);
    }
    tex.update();
    return tex;
  }

  _createMountRig() {
    // Cavalinho alazão amigo articulado do Sertão com anatomia orgânica e pelagem texturizada
    const makeMat = (name, r, g, b, emissive = 0, spec = 0.04) => {
      const mat = new StandardMaterial(name, this.scene);
      mat.diffuseColor = new Color3(r, g, b);
      mat.specularColor = new Color3(spec, spec, spec);
      if (emissive > 0) {
        mat.emissiveColor = new Color3(r * emissive, g * emissive, b * emissive);
      }
      return mat;
    };

    const coatMat = new StandardMaterial('mountCoat', this.scene);
    coatMat.diffuseTexture = this._buildHorseCoatTexture();
    coatMat.specularColor = new Color3(0.16, 0.16, 0.16);
    coatMat.specularPower = 28;

    const lowerLegMat = makeMat('mountLowerLeg', 0.84, 0.81, 0.77, 0, 0.08);
    const sockWhiteMat = makeMat('mountSockWhite', 0.96, 0.95, 0.92, 0, 0.08);
    const muzzleMat = makeMat('mountMuzzleMat', 0.56, 0.50, 0.48, 0, 0.22);
    const innerEarMat = makeMat('mountInnerEar', 0.88, 0.66, 0.62, 0, 0.04);
    const maneMat = makeMat('mountMane', 0.86, 0.82, 0.74, 0, 0.12);
    const leatherMat = makeMat('mountLeather', 0.46, 0.24, 0.11, 0, 0.18);
    const hoofMat = makeMat('mountHoof', 0.30, 0.28, 0.26, 0, 0.24);
    const eyeDarkMat = makeMat('mountEyeDark', 0.05, 0.04, 0.04, 0, 0.65);
    const eyeWhiteMat = makeMat('mountEyeWhite', 0.96, 0.95, 0.92, 0.04, 0.15);
    const blanketMat = new StandardMaterial('mountBlanketMat', this.scene);
    blanketMat.diffuseTexture = this._buildSaddleBlanketTexture();
    blanketMat.specularColor = new Color3(0.05, 0.05, 0.05);
    const goldMat = makeMat('mountGold', 0.96, 0.78, 0.22, 0.18, 0.45);

    const mountRoot = new TransformNode('lulinhaMountRoot', this.scene);
    mountRoot.parent = this.root;

    const bodyPivot = new TransformNode('mountBodyPivot', this.scene);
    bodyPivot.parent = mountRoot;
    bodyPivot.position = new Vector3(0, 0.86, 0.05);

    // Silhueta equina esbelta e fofa de cavalinho branco sertanejo
    const torso = CreateCapsule('mountTorso', { radius: 0.23, height: 1.38, tessellation: 12 }, this.scene);
    torso.material = coatMat;
    torso.parent = bodyPivot;
    torso.rotation.x = Math.PI / 2;
    torso.scaling = new Vector3(0.94, 1.0, 1.02);

    const chest = CreateSphere('mountChest', { diameter: 0.49, segments: 10 }, this.scene);
    chest.material = coatMat;
    chest.parent = bodyPivot;
    chest.scaling = new Vector3(0.94, 1.0, 1.06);
    chest.position = new Vector3(0, 0.01, 0.44);

    const withers = CreateSphere('mountWithers', { diameter: 0.36, segments: 8 }, this.scene);
    withers.material = coatMat;
    withers.parent = bodyPivot;
    withers.scaling = new Vector3(0.84, 0.90, 1.12);
    withers.position = new Vector3(0, 0.14, 0.34);

    const croup = CreateSphere('mountCroup', { diameter: 0.50, segments: 10 }, this.scene);
    croup.material = coatMat;
    croup.parent = bodyPivot;
    croup.scaling = new Vector3(0.94, 1.0, 1.08);
    croup.position = new Vector3(0, 0.03, -0.43);

    // Manta nordestina artesanal + sela de couro caramelo moldada
    const blanket = CreateCapsule('mountBlanketMesh', { radius: 0.252, height: 0.68, tessellation: 10 }, this.scene);
    blanket.material = blanketMat;
    blanket.parent = bodyPivot;
    blanket.rotation.x = Math.PI / 2;
    blanket.scaling = new Vector3(1.01, 1.0, 0.78);
    blanket.position = new Vector3(0, 0.055, -0.02);

    const saddleSeat = CreateCapsule('mountSaddleSeat', { radius: 0.22, height: 0.44, tessellation: 10 }, this.scene);
    saddleSeat.material = leatherMat;
    saddleSeat.parent = bodyPivot;
    saddleSeat.rotation.x = Math.PI / 2;
    saddleSeat.scaling = new Vector3(1.02, 1.0, 0.56);
    saddleSeat.position = new Vector3(0, 0.15, -0.03);

    const pommel = CreateSphere('mountPommel', { diameter: 0.21, segments: 8 }, this.scene);
    pommel.material = leatherMat;
    pommel.parent = bodyPivot;
    pommel.scaling = new Vector3(1.25, 0.72, 0.58);
    pommel.position = new Vector3(0, 0.25, 0.16);

    const cantle = CreateSphere('mountCantle', { diameter: 0.23, segments: 8 }, this.scene);
    cantle.material = leatherMat;
    cantle.parent = bodyPivot;
    cantle.scaling = new Vector3(1.32, 0.80, 0.52);
    cantle.position = new Vector3(0, 0.24, -0.22);

    const girth = CreateTorus('mountGirth', { diameter: 0.50, thickness: 0.04, tessellation: 14 }, this.scene);
    girth.material = leatherMat;
    girth.parent = bodyPivot;
    girth.rotation.x = Math.PI / 2;
    girth.position = new Vector3(0, 0.01, 0.10);

    // Estribos laterais alinhados aos pés do Lulinha montado
    [-0.27, 0.27].forEach((sx, i) => {
      const strap = CreateBox(`mountStirrupStrap_${i}`, { width: 0.03, height: 0.26, depth: 0.032 }, this.scene);
      strap.material = leatherMat;
      strap.parent = bodyPivot;
      strap.position = new Vector3(sx, -0.01, 0.06);

      const stirrup = CreateTorus(`mountStirrup_${i}`, { diameter: 0.13, thickness: 0.02, tessellation: 10 }, this.scene);
      stirrup.material = goldMat;
      stirrup.parent = bodyPivot;
      stirrup.position = new Vector3(sx, -0.14, 0.08);
      stirrup.rotation.y = Math.PI / 2;
    });

    // Pescoço elegante, crina creme-prata em mechas e cabeça expressiva (+Z)
    const headPivot = new TransformNode('mountHeadPivot', this.scene);
    headPivot.parent = bodyPivot;
    headPivot.position = new Vector3(0, 0.14, 0.54);

    const neckLower = CreateCylinder('mountNeckLower', { diameterTop: 0.23, diameterBottom: 0.34, height: 0.42, tessellation: 9 }, this.scene);
    neckLower.material = coatMat;
    neckLower.parent = headPivot;
    neckLower.rotation.x = 0.52;
    neckLower.position = new Vector3(0, 0.14, 0.07);

    const neckUpper = CreateCylinder('mountNeckUpper', { diameterTop: 0.18, diameterBottom: 0.25, height: 0.34, tessellation: 9 }, this.scene);
    neckUpper.material = coatMat;
    neckUpper.parent = headPivot;
    neckUpper.rotation.x = 0.36;
    neckUpper.position = new Vector3(0, 0.33, 0.18);

    // Crina sedosa em 4 mechas ao longo da nuca
    [0, 1, 2, 3].forEach((mIdx) => {
      const tuft = CreateCapsule(`mountManeTuft_${mIdx}`, { radius: 0.048 - mIdx * 0.004, height: 0.22, tessellation: 6 }, this.scene);
      tuft.material = maneMat;
      tuft.parent = headPivot;
      tuft.position = new Vector3(0.02, 0.14 + mIdx * 0.11, -0.04 + mIdx * 0.055);
      tuft.rotation.set(0.42, 0, -0.22);
    });

    // Crânio + chanfro + focinho delicado
    const skull = CreateSphere('mountSkull', { diameter: 0.28, segments: 9 }, this.scene);
    skull.material = coatMat;
    skull.parent = headPivot;
    skull.scaling = new Vector3(0.84, 0.88, 1.16);
    skull.rotation.x = 0.24;
    skull.position = new Vector3(0, 0.47, 0.25);

    const bridge = CreateCylinder('mountBridge', { diameterTop: 0.14, diameterBottom: 0.20, height: 0.26, tessellation: 8 }, this.scene);
    bridge.material = coatMat;
    bridge.parent = headPivot;
    bridge.rotation.x = Math.PI / 2 + 0.34;
    bridge.position = new Vector3(0, 0.39, 0.38);

    const muzzle = CreateSphere('mountMuzzle', { diameter: 0.185, segments: 8 }, this.scene);
    muzzle.material = muzzleMat;
    muzzle.parent = headPivot;
    muzzle.scaling = new Vector3(0.88, 0.80, 1.04);
    muzzle.position = new Vector3(0, 0.33, 0.49);

    const starBlaze = CreateSphere('mountBlaze', { diameter: 0.075, segments: 6 }, this.scene);
    starBlaze.material = sockWhiteMat;
    starBlaze.parent = headPivot;
    starBlaze.scaling = new Vector3(0.75, 1.35, 0.32);
    starBlaze.rotation.x = -0.5;
    starBlaze.position = new Vector3(0, 0.49, 0.365);

    // Olhos expressivos com brilho + orelhas com interior rosado + cabeçada de couro
    [-1, 1].forEach((dir, i) => {
      const eyeW = CreateSphere(`mountEyeW_${i}`, { diameter: 0.062, segments: 6 }, this.scene);
      eyeW.material = eyeWhiteMat;
      eyeW.parent = headPivot;
      eyeW.position = new Vector3(dir * 0.108, 0.49, 0.29);

      const pupil = CreateSphere(`mountPupil_${i}`, { diameter: 0.042, segments: 6 }, this.scene);
      pupil.material = eyeDarkMat;
      pupil.parent = eyeW;
      pupil.position = new Vector3(dir * 0.015, 0, 0.014);

      const earOuter = CreateCapsule(`mountEar_${i}`, { radius: 0.036, height: 0.23, tessellation: 6 }, this.scene);
      earOuter.material = coatMat;
      earOuter.parent = headPivot;
      earOuter.scaling = new Vector3(0.84, 1.0, 0.62);
      earOuter.position = new Vector3(dir * 0.082, 0.62, 0.19);
      earOuter.rotation.set(0.18, dir * 0.18, -dir * 0.16);

      const earInner = CreateCapsule(`mountEarIn_${i}`, { radius: 0.022, height: 0.15, tessellation: 5 }, this.scene);
      earInner.material = innerEarMat;
      earInner.parent = earOuter;
      earInner.position = new Vector3(0, 0.01, 0.017);
    });

    const noseband = CreateTorus('mountBridle', { diameter: 0.195, thickness: 0.02, tessellation: 12 }, this.scene);
    noseband.material = leatherMat;
    noseband.parent = headPivot;
    noseband.rotation.x = 0.34;
    noseband.position = new Vector3(0, 0.36, 0.44);

    // Rédeas ligando a cabeçada até a altura das mãos do Lulinha
    [-0.14, 0.14].forEach((rx, i) => {
      const rein = CreateBox(`mountRein_${i}`, { width: 0.02, height: 0.02, depth: 0.62 }, this.scene);
      rein.material = leatherMat;
      rein.parent = bodyPivot;
      rein.position = new Vector3(rx, 0.40, 0.44);
      rein.rotation.x = -0.14;
      rein.rotation.y = rx > 0 ? -0.13 : 0.13;
    });

    // Cauda sedosa esvoaçando PARA TRÁS (-Z, rotação X positiva em left-handed!)
    const tailPivot = new TransformNode('mountTailPivot', this.scene);
    tailPivot.parent = bodyPivot;
    tailPivot.position = new Vector3(0, 0.14, -0.66);

    const tailBase = CreateCapsule('mountTailBase', { radius: 0.062, height: 0.30, tessellation: 7 }, this.scene);
    tailBase.material = maneMat;
    tailBase.parent = tailPivot;
    tailBase.rotation.x = 0.38;
    tailBase.position = new Vector3(0, -0.12, -0.07);

    const tailMid = CreateCapsule('mountTailMid', { radius: 0.078, height: 0.38, tessellation: 7 }, this.scene);
    tailMid.material = maneMat;
    tailMid.parent = tailPivot;
    tailMid.scaling = new Vector3(0.92, 1.0, 1.12);
    tailMid.rotation.x = 0.22;
    tailMid.position = new Vector3(0, -0.32, -0.15);

    const tailTip = CreateCylinder('mountTailTip', { diameterTop: 0.115, diameterBottom: 0.028, height: 0.22, tessellation: 7 }, this.scene);
    tailTip.material = maneMat;
    tailTip.parent = tailPivot;
    tailTip.rotation.x = 0.12;
    tailTip.position = new Vector3(0, -0.52, -0.20);

    // 4 pernas esbeltas e elegantes (ombro/coxa delicados, joelho, boleto e casco)
    const makeLeg = (name, x, z, isBack) => {
      const hip = new TransformNode(`${name}_hip`, this.scene);
      hip.parent = bodyPivot;
      hip.position = new Vector3(x, -0.10, z);

      const muscle = CreateSphere(`${name}_muscle`, { diameter: isBack ? 0.23 : 0.19, segments: 7 }, this.scene);
      muscle.material = coatMat;
      muscle.parent = hip;
      muscle.scaling = new Vector3(0.74, 1.12, isBack ? 1.08 : 0.92);
      muscle.position = new Vector3(0, -0.06, isBack ? -0.02 : 0.01);

      const upper = CreateCylinder(`${name}_up`, { diameterTop: isBack ? 0.15 : 0.135, diameterBottom: 0.092, height: 0.38, tessellation: 8 }, this.scene);
      upper.material = coatMat;
      upper.parent = hip;
      upper.position = new Vector3(0, -0.24, 0);

      const knee = new TransformNode(`${name}_knee`, this.scene);
      knee.parent = hip;
      knee.position = new Vector3(0, -0.41, 0);

      const joint = CreateSphere(`${name}_joint`, { diameter: 0.10, segments: 6 }, this.scene);
      joint.material = lowerLegMat;
      joint.parent = knee;

      const lower = CreateCylinder(`${name}_lo`, { diameterTop: 0.088, diameterBottom: 0.075, height: 0.32, tessellation: 8 }, this.scene);
      lower.material = lowerLegMat;
      lower.parent = knee;
      lower.position = new Vector3(0, -0.16, 0);

      const fetlock = CreateSphere(`${name}_fetlock`, { diameter: 0.088, segments: 6 }, this.scene);
      fetlock.material = sockWhiteMat;
      fetlock.parent = knee;
      fetlock.position = new Vector3(0, -0.30, -0.01);

      const hoof = CreateCylinder(`${name}_hoof`, { diameterTop: 0.082, diameterBottom: 0.108, height: 0.09, tessellation: 8 }, this.scene);
      hoof.material = hoofMat;
      hoof.parent = knee;
      hoof.position = new Vector3(0, -0.36, 0.015);

      return { hip, knee };
    };

    const legs = {
      fl: makeLeg('mountFL', -0.155, 0.42, false),
      fr: makeLeg('mountFR', 0.155, 0.42, false),
      bl: makeLeg('mountBL', -0.165, -0.42, true),
      br: makeLeg('mountBR', 0.165, -0.42, true),
    };

    for (const m of mountRoot.getChildMeshes()) {
      m.isPickable = false;
      m.computeWorldMatrix(true);
      m.refreshBoundingInfo?.(false, true);
    }
    mountRoot.setEnabled(false);

    this._mount = {
      root: mountRoot,
      bodyPivot,
      headPivot,
      tailPivot,
      legs,
      gallopPhase: 0,
    };
  }

  _createPowerupAuras() {
    // Esfera translúcida leve de proteção (sem iluminação para não escurecer/sujar o Pedrinho)
    const shieldMat = new StandardMaterial('lulinhaShieldAuraMat', this.scene);
    shieldMat.diffuseColor = new Color3(1.0, 0.88, 0.35);
    shieldMat.emissiveColor = new Color3(1.0, 0.62, 0.16);
    shieldMat.specularColor = Color3.Black();
    shieldMat.disableLighting = true;
    shieldMat.alpha = 0.10;
    shieldMat.backFaceCulling = true;

    const shieldSphere = CreateSphere('lulinhaShieldAura', { diameter: 2.15, segments: 12 }, this.scene);
    shieldSphere.material = shieldMat;
    shieldSphere.parent = this.root;
    shieldSphere.position = new Vector3(0, 0.96, 0);
    shieldSphere.isPickable = false;
    shieldSphere.setEnabled(false);
    this._shieldAura = shieldSphere;
    this._shieldAuraMat = shieldMat;

    // Anel orbital no chão/cintura para Ímã Sertanejo e Caju Turbo
    const ringMat = new StandardMaterial('lulinhaPowerRingMat', this.scene);
    ringMat.diffuseColor = new Color3(0.25, 0.78, 1.0);
    ringMat.emissiveColor = new Color3(0.18, 0.65, 1.0);
    ringMat.specularColor = Color3.Black();
    ringMat.alpha = 0.75;

    const ring = CreateTorus('lulinhaPowerRing', { diameter: 1.55, thickness: 0.065, tessellation: 18 }, this.scene);
    ring.material = ringMat;
    ring.parent = this.root;
    ring.position = new Vector3(0, 0.24, 0);
    ring.isPickable = false;
    ring.setEnabled(false);
    this._powerRing = ring;
    this._powerRingMat = ringMat;

    this._powerupVisuals = {
      shieldTimer: 0,
      magnetTimer: 0,
      turboTimer: 0,
      milkTimer: 0,
      mountTimer: 0,
      cartTimer: 0,
      dendeTimer: 0,
      dogTimer: 0,
      invulnTimer: 0,
    };
  }

  setPowerupVisuals(state) {
    if (!this._powerupVisuals) return;
    this._powerupVisuals.shieldTimer = state?.shieldTimer || 0;
    this._powerupVisuals.magnetTimer = state?.magnetTimer || 0;
    this._powerupVisuals.turboTimer = state?.turboTimer || 0;
    this._powerupVisuals.milkTimer = state?.milkTimer || 0;
    this._powerupVisuals.mountTimer = state?.mountTimer || 0;
    this._powerupVisuals.cartTimer = state?.cartTimer || 0;
    this._powerupVisuals.dendeTimer = state?.dendeTimer || 0;
    this._powerupVisuals.dogTimer = state?.dogTimer || 0;
    this._powerupVisuals.invulnTimer = state?.invulnTimer || 0;
  }

  setGroundContext(heightAboveGround = 0, groundY = 0, slopePitch = 0, dogGroundY = groundY, isRiverCrossing = false) {
    this._heightAboveGround = Math.max(0, heightAboveGround);
    this._groundY = Number(groundY) || 0;
    this._slopePitch = Number(slopePitch) || 0;
    this._dogGroundY = Number(dogGroundY) || this._groundY;
    this._isRiverCrossing = Boolean(isRiverCrossing);
  }

  _createContactShadow() {
    const tex = new DynamicTexture('lulinhaShadowTex', { width: 128, height: 128 }, this.scene, true);
    const ctx = tex.getContext();
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, 'rgba(28, 14, 6, 0.55)');
    grad.addColorStop(0.55, 'rgba(28, 14, 6, 0.25)');
    grad.addColorStop(1, 'rgba(28, 14, 6, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    tex.hasAlpha = true;
    tex.update();

    const mat = new StandardMaterial('lulinhaShadowMat', this.scene);
    mat.diffuseTexture = tex;
    mat.opacityTexture = tex;
    mat.specularColor = Color3.Black();
    mat.emissiveColor = Color3.Black();
    mat.disableLighting = true;
    mat.useAlphaFromDiffuseTexture = true;

    const disc = CreateDisc('lulinhaShadow', { radius: 0.62, tessellation: 18 }, this.scene);
    disc.material = mat;
    disc.rotation.x = Math.PI / 2;
    disc.position = new Vector3(0, 0.018, 0);
    disc.isPickable = false;
    this._shadowMesh = disc;
    this._shadowMat = mat;
  }

  setRunSpeed(worldSpeed) {
    this._runSpeed = Math.max(12, worldSpeed || 16);
    if (this._currentAnim && (this.state || '').toLowerCase() === 'run') {
      this._currentAnim.speedRatio = this._getSpeedRatio('run');
    }
  }

  setLoopPreview(enabled) {
    this._loopPreview = Boolean(enabled);
  }

  async _loadModel() {
    try {
      const result = await ImportMeshAsync(this.modelFile, this.scene, { rootUrl: './models/' });
      const gltfRoot = result.meshes[0];
      const modelOrient = new TransformNode('lulinhaModelOrient', this.scene);
      modelOrient.parent = this._motionPivot;
      if (this.variant === 'v2') {
        modelOrient.rotation.y = Math.PI / 2;
      }
      gltfRoot.parent = modelOrient;
      this._visualRoot = modelOrient;

      modelOrient.computeWorldMatrix(true);
      const bounds = modelOrient.getHierarchyBoundingVectors(true);
      const rawHeight = Math.max(0.01, bounds.max.y - bounds.min.y);
      const factor = 1.82 / rawHeight;
      modelOrient.scaling.scaleInPlace(factor);
      this._baseScaleX = modelOrient.scaling.x;
      this._baseScaleY = modelOrient.scaling.y;
      this._baseScaleZ = modelOrient.scaling.z;

      modelOrient.computeWorldMatrix(true);
      const scaledBounds = modelOrient.getHierarchyBoundingVectors(true);
      const centerX = (scaledBounds.min.x + scaledBounds.max.x) * 0.5;
      const centerZ = (scaledBounds.min.z + scaledBounds.max.z) * 0.5;
      modelOrient.position.x -= centerX;
      modelOrient.position.z -= centerZ;
      modelOrient.position.y -= scaledBounds.min.y;
      this._visualBasePos = modelOrient.position.clone();

      for (const node of result.transformNodes || []) {
        const key = (node.name || '').toLowerCase();
        if (key) {
          this._bones.set(key, node);
        }
        if (key === 'head') {
          this._headNode = node;
        }
      }

      for (const group of result.animationGroups) {
        group.stop();
        const isFastAction = /jump|slide|fall/i.test(group.name || '');
        for (const ta of group.targetedAnimations) {
          if (ta.animation) {
            ta.animation.enableBlending = true;
            ta.animation.blendingSpeed = isFastAction ? 0.38 : 0.26;
          }
        }
        this._animations.set(group.name.toLowerCase(), group);
      }

      for (const mesh of result.meshes) {
        mesh.isPickable = false;
        mesh.computeWorldMatrix(true);
        mesh.refreshBoundingInfo?.(false, true);
        if (!mesh.isAnInstance && mesh.getTotalVertices() > 0) {
          const bi = mesh.getBoundingInfo?.();
          if (bi?.boundingBox && typeof bi.reConstruct === 'function') {
            const { minimum, maximum } = bi.boundingBox;
            bi.reConstruct(
              new Vector3(minimum.x - 1.5, minimum.y - 1.0, minimum.z - 1.5),
              new Vector3(maximum.x + 1.5, maximum.y + 1.5, maximum.z + 1.5)
            );
          }
        }
        if (mesh.material?.getActiveTextures) {
          for (const tex of mesh.material.getActiveTextures()) {
            if (tex && typeof tex.anisotropicFilteringLevel === 'number') {
              tex.anisotropicFilteringLevel = 8;
            }
          }
        }
        if (mesh.morphTargetManager) {
          for (let i = 0; i < mesh.morphTargetManager.numTargets; i++) {
            const target = mesh.morphTargetManager.getTarget(i);
            const key = (target.name || `target_${i}`).toLowerCase();
            target.influence = 0;
            this._morphMap.set(key, target);
            this._morphValues.set(key, 0);
          }
        }
      }

      // Captura pose base de idle para poses procedurais (montaria / slide) na variante v2
      if (this.variant === 'v2') {
        const idleGroup = this._animations.get('idle');
        if (idleGroup) {
          idleGroup.start(false, 1.0, idleGroup.from, idleGroup.to, false);
          idleGroup.goToFrame(idleGroup.from);
          this.scene.render();
          idleGroup.stop();
        }
        this._v2RestPose = {};
        for (const k of ['hip', 'spine01', 'spine02', 'l_thigh', 'r_thigh', 'l_calf', 'r_calf', 'l_upperarm', 'r_upperarm', 'l_forearm', 'r_forearm']) {
          const b = this._bones.get(k);
          if (b?.rotationQuaternion) {
            this._v2RestPose[k] = b.rotationQuaternion.clone();
          }
        }
      }

      this._loaded = true;
      this._attachBackpackAnchorIfReady();
      this._playAnimationForState(this.state, true);
    } catch (err) {
      console.warn('Falha ao carregar lulinha.glb, usando fallback:', err);
      this._fallback = new Lulinha(this.scene);
      this._fallback.root.parent = this.root;
    }
  }

  async _loadMountModel() {
    try {
      const result = await ImportMeshAsync('cavalo_branco.glb', this.scene, { rootUrl: './models/' });
      const mountGlbRoot = new TransformNode('lulinhaMountGlbRoot', this.scene);
      mountGlbRoot.parent = this.root;

      // Pivô de movimento dinâmico (galope, salto equestre e inclinação nas curvas)
      const motionPivot = new TransformNode('mountGlbMotionPivot', this.scene);
      motionPivot.parent = mountGlbRoot;
      motionPivot.position = new Vector3(0, 0, 0.04);

      // Pivô de orientação/escala: no cavalo_branco.glb (Tripo Studio), a cabeça aponta em -X;
      // rotacionar +90° em Y alinha a cabeça para +Z (frente da pista) e patas esquerdas para -X.
      const orientPivot = new TransformNode('mountGlbOrientPivot', this.scene);
      orientPivot.parent = motionPivot;
      orientPivot.rotation.y = Math.PI / 2;
      orientPivot.scaling.setAll(2.15);

      const gltfRoot = result.meshes[0];
      gltfRoot.parent = orientPivot;

      // Garante cascos encostados em Y = 0
      mountGlbRoot.computeWorldMatrix(true);
      const bounds = gltfRoot.getHierarchyBoundingVectors(true);
      if (Number.isFinite(bounds.min.y)) {
        gltfRoot.position.y -= bounds.min.y / 2.15;
      }

      for (const mesh of result.meshes) {
        mesh.isPickable = false;
        mesh.computeWorldMatrix(true);
        mesh.refreshBoundingInfo?.(false, true);
        if (!mesh.isAnInstance && mesh.getTotalVertices() > 0) {
          const bi = mesh.getBoundingInfo?.();
          if (bi?.boundingBox && typeof bi.reConstruct === 'function') {
            const { minimum, maximum } = bi.boundingBox;
            bi.reConstruct(
              new Vector3(minimum.x - 1.2, minimum.y - 0.8, minimum.z - 1.2),
              new Vector3(maximum.x + 1.2, maximum.y + 1.2, maximum.z + 1.2)
            );
          }
        }
        if (mesh.material?.getActiveTextures) {
          for (const tex of mesh.material.getActiveTextures()) {
            if (tex && typeof tex.anisotropicFilteringLevel === 'number') {
              tex.anisotropicFilteringLevel = 8;
            }
          }
        }
      }

      for (const skel of result.skeletons || []) {
        if (this.scene.getEngine()?.getCaps?.().textureFloat) {
          skel.useTextureToStoreBoneMatrices = true;
        }
      }

      let walkAnim = null;
      for (const group of result.animationGroups || []) {
        group.stop();
        if (!walkAnim || /walk|run|gallop/i.test(group.name || '')) {
          walkAnim = group;
        }
      }

      mountGlbRoot.setEnabled(false);

      this._mountGlb = {
        loaded: true,
        root: mountGlbRoot,
        motionPivot,
        orientPivot,
        gltfRoot,
        walkAnim,
        meshes: result.meshes,
        transformNodes: result.transformNodes || [],
      };

      // Libera a montaria procedural da memória assim que o modelo 3D real termina de carregar
      if (this._mount) {
        this._mountGallopPhase = this._mount.gallopPhase || this._mountGallopPhase || 0;
        if (this._mount.root) {
          for (const m of [...this._mount.root.getChildMeshes(false)]) {
            m.dispose(false, false);
          }
          this._mount.root.dispose(false, false);
        }
        this._mount = null;
      }
    } catch (err) {
      console.warn('Falha ao carregar cavalo_branco.glb, mantendo montaria procedural:', err);
      this._mountGlb = null;
    }
  }

  async _loadCartModel() {
    try {
      const result = await ImportMeshAsync('carroca_lendaria.glb', this.scene, { rootUrl: './models/' });
      const cartRoot = new TransformNode('lulinhaCartRoot', this.scene);
      cartRoot.parent = this.root;
      cartRoot.setEnabled(false);
      cartRoot.position.set(0, 0, -0.88);

      const motionPivot = new TransformNode('cartMotionPivot', this.scene);
      motionPivot.parent = cartRoot;

      const orientPivot = new TransformNode('cartOrientPivot', this.scene);
      orientPivot.parent = motionPivot;
      const cartScale = 2.15;
      orientPivot.scaling.setAll(cartScale);

      const gltfRoot = result.meshes[0];
      gltfRoot.parent = orientPivot;

      let wheelL = null;
      let wheelR = null;
      for (const mesh of result.meshes) {
        mesh.isPickable = false;
        mesh.computeWorldMatrix(true);
        mesh.refreshBoundingInfo?.(false, true);
        if (/wheell/i.test(mesh.name)) {
          wheelL = mesh;
          wheelL.rotationQuaternion = null;
        }
        if (/wheelr/i.test(mesh.name)) {
          wheelR = mesh;
          wheelR.rotationQuaternion = null;
        }
        if (!mesh.isAnInstance && mesh.getTotalVertices() > 0) {
          const bi = mesh.getBoundingInfo?.();
          if (bi?.boundingBox && typeof bi.reConstruct === 'function') {
            const { minimum, maximum } = bi.boundingBox;
            bi.reConstruct(
              new Vector3(minimum.x - 0.35, minimum.y - 0.25, minimum.z - 0.35),
              new Vector3(maximum.x + 0.35, maximum.y + 0.25, maximum.z + 0.35)
            );
          }
        }
      }

      // Garante rodas encostadas em Y = 0
      cartRoot.computeWorldMatrix(true);
      const bounds = gltfRoot.getHierarchyBoundingVectors(true);
      if (Number.isFinite(bounds.min.y)) {
        gltfRoot.position.y -= bounds.min.y / cartScale;
      }

      // Sistema de arreios e tirantes visíveis conectando o cavalinho alazão aos varais da carroça
      const harnessPivot = new TransformNode('cartHarnessPivot', this.scene);
      harnessPivot.parent = cartRoot;

      const leatherMat = new StandardMaterial('cartHarnessLeatherMat', this.scene);
      leatherMat.diffuseColor = new Color3(0.30, 0.17, 0.08);
      leatherMat.specularColor = new Color3(0.18, 0.12, 0.08);

      const brassMat = new StandardMaterial('cartHarnessBrassMat', this.scene);
      brassMat.diffuseColor = new Color3(0.88, 0.68, 0.22);
      brassMat.emissiveColor = new Color3(0.14, 0.10, 0.02);

      // Peitoral do cavalo (em volta do peito do cavalinho à frente da carroça)
      const collar = CreateTorus(
        'cartHorseCollar',
        { diameter: 0.56, thickness: 0.075, tessellation: 14 },
        this.scene
      );
      collar.parent = harnessPivot;
      collar.position.set(0, 0.92, 2.85);
      collar.rotation.x = 0.34;
      collar.scaling.set(0.88, 1.12, 1.0);
      collar.material = leatherMat;
      collar.isPickable = false;

      // Cilhadouro (faixa de couro no dorso do cavalinho)
      const saddleBelt = CreateTorus(
        'cartHorseBelt',
        { diameter: 0.60, thickness: 0.06, tessellation: 14 },
        this.scene
      );
      saddleBelt.parent = harnessPivot;
      saddleBelt.position.set(0, 0.88, 2.48);
      saddleBelt.scaling.set(0.92, 1.08, 1.0);
      saddleBelt.material = leatherMat;
      saddleBelt.isPickable = false;

      // Tirantes laterais (esquerdo e direito) + argolas de latão ligando o peitoral aos varais da carroça
      for (const side of [-1, 1]) {
        const trace = CreateCylinder(
          `cartTrace_${side > 0 ? 'R' : 'L'}`,
          { diameter: 0.042, height: 2.05, tessellation: 8 },
          this.scene
        );
        trace.parent = harnessPivot;
        trace.position.set(side * 0.29, 0.78, 1.90);
        trace.rotation.x = Math.PI / 2 + 0.10;
        trace.rotation.z = side * -0.04;
        trace.material = leatherMat;
        trace.isPickable = false;

        const ring = CreateTorus(
          `cartRing_${side > 0 ? 'R' : 'L'}`,
          { diameter: 0.10, thickness: 0.022, tessellation: 10 },
          this.scene
        );
        ring.parent = harnessPivot;
        ring.position.set(side * 0.28, 0.70, 0.96);
        ring.rotation.y = Math.PI / 2;
        ring.material = brassMat;
        ring.isPickable = false;
      }

      cartRoot.setEnabled(false);
      this._cartGlb = {
        loaded: true,
        root: cartRoot,
        motionPivot,
        orientPivot,
        gltfRoot,
        harnessPivot,
        wheelL,
        wheelR,
        meshes: result.meshes,
      };
    } catch (err) {
      console.warn('Falha ao carregar carroca_lendaria.glb:', err);
      this._cartGlb = null;
    }
  }

  async _loadDogModel() {
    try {
      const result = await ImportMeshAsync('boca_preta.glb', this.scene, { rootUrl: './models/' });
      const dogRoot = new TransformNode('bocaPretaDogRoot', this.scene);
      dogRoot.parent = this.root;
      // Personagem companheiro: corre lado a lado com o Lulinha (e avança à frente quando ativado para espantar animais)
      dogRoot.position = new Vector3(0.92, 0, 0.25);

      const motionPivot = new TransformNode('bocaPretaMotionPivot', this.scene);
      motionPivot.parent = dogRoot;

      const orientPivot = new TransformNode('bocaPretaOrientPivot', this.scene);
      orientPivot.parent = motionPivot;
      orientPivot.rotation.y = Math.PI / 2;
      orientPivot.scaling.setAll(1.08);

      const gltfRoot = result.meshes[0];
      gltfRoot.parent = orientPivot;

      dogRoot.computeWorldMatrix(true);
      const bounds = gltfRoot.getHierarchyBoundingVectors(true);
      if (Number.isFinite(bounds.min.y)) {
        gltfRoot.position.y -= bounds.min.y / 1.08;
      }

      // Anel dourado sutil no chão sob o Boca-preta para destacar na estrada de terra
      const dogRing = CreateTorus('bocaPretaRing', { diameter: 1.18, thickness: 0.05, tessellation: 20 }, this.scene);
      const dogRingMat = new StandardMaterial('bocaPretaRingMat', this.scene);
      dogRingMat.diffuseColor = new Color3(0.98, 0.72, 0.14);
      dogRingMat.emissiveColor = new Color3(0.95, 0.58, 0.08);
      dogRingMat.alpha = 0.72;
      dogRing.material = dogRingMat;
      dogRing.parent = dogRoot;
      dogRing.position.y = 0.03;

      for (const mesh of result.meshes) {
        mesh.isPickable = false;
        mesh.computeWorldMatrix(true);
        mesh.refreshBoundingInfo?.(false, true);
        if (!mesh.isAnInstance && mesh.getTotalVertices() > 0) {
          const bi = mesh.getBoundingInfo?.();
          if (bi?.boundingBox && typeof bi.reConstruct === 'function') {
            const { minimum, maximum } = bi.boundingBox;
            bi.reConstruct(
              new Vector3(minimum.x - 0.8, minimum.y - 0.5, minimum.z - 0.8),
              new Vector3(maximum.x + 0.8, maximum.y + 0.8, maximum.z + 0.8)
            );
          }
        }
      }

      let dogWalkAnim = null;
      for (const group of result.animationGroups || []) {
        group.stop();
        if (!dogWalkAnim || /walk|run|gallop|trot/i.test(group.name || '')) {
          dogWalkAnim = group;
        }
      }

      dogRoot.setEnabled(false);
      this._dogGlb = {
        loaded: true,
        root: dogRoot,
        motionPivot,
        ring: dogRing,
        walkAnim: dogWalkAnim,
        phase: 0,
      };
    } catch (err) {
      console.warn('Falha ao carregar boca_preta.glb:', err);
    }
  }

  async _loadBackpackModel() {
    if (this.variant === 'v2') {
      // O novo modelo v3.5 do Pedrinho já traz a mochila amarela integrada nas costas.
      return;
    }
    try {
      const result = await ImportMeshAsync('mochila_nordeste.glb', this.scene, { rootUrl: './models/' });
      const bagPivot = new TransformNode('lulinhaBackpackPivot', this.scene);
      bagPivot.parent = this._motionPivot;
      // Posição inicial padrão nas costas (ajustada dinamicamente pelo osso chest quando carregado)
      bagPivot.position = new Vector3(0, 0.90, -0.21);

      const orientPivot = new TransformNode('lulinhaBackpackOrient', this.scene);
      orientPivot.parent = bagPivot;
      // No mochila_nordeste.glb (Tripo): bolso frontal c/ sol do Sertão aponta em -X;
      // -90° em Y vira o bolso e friso azul-turquesa para trás (-Z, voltado à câmera) e as alças para a camiseta (+Z).
      orientPivot.rotation.y = -Math.PI / 2;
      // Mantém o tamanho original da mochila (~0.38m L x 0.44m A x 0.20m P)
      orientPivot.scaling.set(0.22, 0.44, 0.46);

      const gltfRoot = result.meshes[0];
      gltfRoot.parent = orientPivot;
      // Centraliza a altura da mochila no pivô (origem do GLB fica na base Y = 0)
      gltfRoot.position.y = -0.5;

      const mats = [];
      let bagPbrRef = null;
      bagPivot.computeWorldMatrix(true);
      for (const mesh of result.meshes) {
        mesh.isPickable = false;
        mesh.computeWorldMatrix(true);
        mesh.refreshBoundingInfo?.(false, true);
        if (mesh.material) {
          mats.push(mesh.material);
          if (!bagPbrRef && mesh.material instanceof PBRMaterial) {
            bagPbrRef = mesh.material;
          }
          if (mesh.material.getActiveTextures) {
            for (const tex of mesh.material.getActiveTextures()) {
              if (tex && typeof tex.anisotropicFilteringLevel === 'number') {
                tex.anisotropicFilteringLevel = 8;
              }
            }
          }
        }
      }

      // Alças em PBRMaterial exatamente no mesmo tom e rugosidade do couro da mochila (#e98a18, RM: 0.68 / 0.008)
      const strapMat = new PBRMaterial('lulinhaBagStrapMat', this.scene);
      strapMat.albedoColor = Color3.FromHexString('#e98a18').toLinearSpace();
      strapMat.metallic = 0.008;
      strapMat.roughness = 0.68;
      strapMat.emissiveColor = new Color3(0.02, 0.015, 0.0);
      if (bagPbrRef) {
        strapMat.directIntensity = bagPbrRef.directIntensity;
        strapMat.environmentIntensity = bagPbrRef.environmentIntensity;
        strapMat.specularIntensity = bagPbrRef.specularIntensity;
      }
      mats.push(strapMat);

      const buckleMat = new PBRMaterial('lulinhaBagBuckleMat', this.scene);
      buckleMat.albedoColor = Color3.FromHexString('#b86f18').toLinearSpace();
      buckleMat.metallic = 0.65;
      buckleMat.roughness = 0.35;
      if (bagPbrRef) {
        buckleMat.directIntensity = bagPbrRef.directIntensity;
        buckleMat.environmentIntensity = bagPbrRef.environmentIntensity;
      }

      [-1, 1].forEach((side, i) => {
        const sx = side * 0.118;
        const shoulderX = side * 0.130;
        const strapPath = [
          new Vector3(sx, 0.105, 0.048),                // Argola/costura no topo traseiro da mochila
          new Vector3(shoulderX * 0.97, 0.132, 0.088),  // Sobe visível pelas costas até o ombro
          new Vector3(shoulderX, 0.135, 0.148),         // Crista do ombro (veste a camiseta vermelha)
          new Vector3(shoulderX, 0.088, 0.242),         // Declive frontal descendo para o peitoral
          new Vector3(shoulderX * 0.98, -0.015, 0.276), // Centro do peito
          new Vector3(shoulderX * 1.06, -0.130, 0.192), // Contorna sob a axila
          new Vector3(side * 0.132, -0.172, 0.055),     // Prende na base lateral da mochila
        ];
        const strap = CreateTube(
          `lulinhaBagStrap_${i}`,
          { path: strapPath, radius: 0.024, tessellation: 8, cap: 3 },
          this.scene
        );
        strap.material = strapMat;
        strap.parent = bagPivot;
        strap.isPickable = false;
        strap.computeWorldMatrix(true);
        strap.refreshBoundingInfo(false, true);

        // Pequena argola/fivela dourada unindo a alça ao topo da mochila
        const ring = CreateTorus(
          `lulinhaBagRing_${i}`,
          { diameter: 0.054, thickness: 0.012, tessellation: 10 },
          this.scene
        );
        ring.material = buckleMat;
        ring.parent = bagPivot;
        ring.position = new Vector3(sx, 0.107, 0.050);
        ring.rotation.x = Math.PI / 2;
        ring.isPickable = false;
        ring.computeWorldMatrix(true);
        ring.refreshBoundingInfo(false, true);
      });

      this._backpack = {
        pivot: bagPivot,
        orient: orientPivot,
        gltfRoot,
        mats,
      };
      this._attachBackpackAnchorIfReady();
    } catch (err) {
      console.warn('Falha ao carregar mochila_nordeste.glb:', err);
      this._backpack = null;
    }
  }

  _attachBackpackAnchorIfReady() {
    if (!this._loaded || this._backpackAnchor) return;
    const chest = this._bones.get('chest') || this._bones.get('spine02') || this._bones.get('spine01');
    if (!chest) return;
    // Âncora leve acoplada ao osso chest (só posição/rotação, mantendo a escala independente!)
    const anchor = new TransformNode('lulinhaBackpackAnchor', this.scene);
    anchor.parent = chest;
    anchor.position.set(0, 0, 0);
    this._backpackAnchor = anchor;
  }

  getBackpackWorldPosition() {
    if (this._backpack?.pivot) {
      this._backpack.pivot.computeWorldMatrix(true);
      this._backpackWorldPos.copyFrom(this._backpack.pivot.getAbsolutePosition());
      // Mira na abertura superior da mochila para moedas e itens caírem direto dentro dela!
      this._backpackWorldPos.y += 0.225;
    } else {
      this._backpackWorldPos.set(
        this.root.position.x,
        this.root.position.y + (this.state === 'slide' ? 0.78 : 1.17),
        this.root.position.z - 0.18
      );
    }
    return this._backpackWorldPos;
  }

  triggerBackpackPop(strength = 1.0) {
    this._backpackPop = Math.min(1.4, Math.max(this._backpackPop, 0.72 * strength));
  }

  _findAnimation(stateName) {
    const aliases = {
      idle: ['idle', 'standing', 'breathing'],
      run: ['run', 'running', 'sprint', 'jog'],
      jump: ['jump', 'jumping'],
      slide: ['slide', 'sliding', 'roll', 'crouch', 'idle'],
      fall: ['fall', 'falling', 'stumble', 'hit', 'hurt'],
    };

    const candidates = aliases[stateName] || [stateName];
    for (const candidate of candidates) {
      for (const [name, group] of this._animations.entries()) {
        if (name === candidate || name.includes(candidate)) {
          return group;
        }
      }
    }
    return this._animations.values().next().value || null;
  }

  _getSpeedRatio(key) {
    if (key === 'run') {
      return 1.55 + Math.min(0.85, ((this._runSpeed - 16) / 18) * 0.85);
    }
    if (key === 'jump') return 2.45;
    if (key === 'slide') return this._loopPreview ? 1.1 : 1.48;
    if (key === 'fall') return 1.1;
    return 1.0;
  }

  _playAnimationForState(stateName, forceRestart = false) {
    if (!this._loaded) return;
    const key = (stateName || 'run').toLowerCase();
    const next = this._findAnimation(key);
    if (!next || (!forceRestart && next === this._currentAnim)) return;

    if (this._currentAnim && this._currentAnim !== next) {
      this._currentAnim.stop();
    } else if (forceRestart && next.isPlaying) {
      next.stop();
    }

    const loop = key === 'run' || key === 'idle' || (this._loopPreview && key === 'slide');
    const speedRatio = this._getSpeedRatio(key);
    if (this.variant === 'v2' && this._visualRoot) {
      this._visualRoot.rotation.y = Math.PI / 2;
    }
    this._isPaused = false;
    next.start(loop, speedRatio, next.from, next.to, false);
    this._currentAnim = next;
  }

  setPaused(paused) {
    const nextPaused = Boolean(paused);
    if (this._isPaused === nextPaused) return;
    this._isPaused = nextPaused;
    if (this._currentAnim) {
      if (nextPaused) {
        this._currentAnim.pause();
      } else if (this._currentAnim.isPaused) {
        this._currentAnim.restart();
      }
    }
    if (this._mountGlb?.walkAnim) {
      if (nextPaused) {
        this._mountGlb.walkAnim.pause();
      } else if (this._mountGlb.walkAnim.isPaused) {
        this._mountGlb.walkAnim.restart();
      }
    }
    if (this._dogGlb?.walkAnim) {
      if (nextPaused) {
        this._dogGlb.walkAnim.pause();
      } else if (this._dogGlb.walkAnim.isPaused) {
        this._dogGlb.walkAnim.restart();
      }
    }
  }

  setState(newState, forceRestart = false) {
    if (this.state !== newState || forceRestart) {
      this.state = newState;
      if (this._fallback) {
        this._fallback.setState(newState);
      } else {
        this._playAnimationForState(newState, forceRestart);
      }
    }
  }

  replayState(stateName) {
    this.setState(stateName, true);
  }

  setLean(amount) {
    this._leanZ = Math.max(-0.32, Math.min(0.32, amount));
    if (this._fallback) {
      this._fallback.setLean(amount);
    }
  }

  triggerNearMiss(dir = 1) {
    this._nearMissTimer = 0.52;
    this._nearMissDir = dir || 1;
    if (this._fallback) {
      this._fallback.triggerNearMiss();
    }
  }

  triggerCelebration(intensity = 0.5) {
    const clamped = Math.max(0.25, Math.min(1.0, intensity));
    if (clamped >= this._celebrateIntensity || this._celebrateTimer < 0.25) {
      this._celebrateIntensity = clamped;
      this._celebrateTimer = clamped > 0.75 ? 1.15 : 0.48;
    }
    if (clamped > 0.75) {
      this._squashY = 1.06;
      this._squashXZ = 0.97;
    }
  }

  setDangerLevel(level) {
    this._dangerLevel = Math.max(0, Math.min(1, level || 0));
  }

  setVerticalVelocity(vy) {
    this._verticalVel = vy || 0;
  }

  setHitStopFreeze(frozen) {
    const nextFrozen = Boolean(frozen);
    if (this._hitStopFrozen === nextFrozen) return;
    this._hitStopFrozen = nextFrozen;
    if (this._isPaused) return;
    if (this._currentAnim) {
      if (nextFrozen) {
        this._currentAnim.pause();
      } else if (this._currentAnim.isPaused) {
        this._currentAnim.restart();
      }
    }
  }

  triggerJumpImpulse() {
    this._squashY = 1.11;
    this._squashXZ = 1 / Math.sqrt(1.11);
  }

  triggerLandImpact(impactStrength = 1.0) {
    const k = Math.max(0.5, Math.min(1.4, impactStrength));
    const sy = Math.max(0.78, 1 - 0.12 * k);
    this._squashY = sy;
    this._squashXZ = 1 / Math.sqrt(sy);
    this._landAbsorbTimer = 0.16;
  }

  triggerSlideEntry() {
    this._squashY = 0.89;
    this._squashXZ = 1 / Math.sqrt(0.89);
  }

  triggerKnockback(dirX = 0, strength = 1.0) {
    const k = Math.max(0.25, Math.min(1.5, Number(strength) || 1.0));
    const clampedDir = Math.max(-1, Math.min(1, Number(dirX) || 0));
    this._knockbackX = clampedDir * 0.24 * k;
    this._knockbackZ = -0.34 * k;
    this._knockbackPitch = -0.18 * k;
    const sy = Math.max(0.82, 1 - 0.12 * k);
    this._squashY = sy;
    this._squashXZ = 1 / Math.sqrt(sy);
  }

  resetExpressionState() {
    this._nearMissTimer = 0;
    this._celebrateTimer = 0;
    this._celebrateIntensity = 0;
    this._dangerLevel = 0;
    this._verticalVel = 0;
    this._squashY = 1;
    this._squashXZ = 1;
    this._knockbackX = 0;
    this._knockbackZ = 0;
    this._knockbackPitch = 0;
    this._hitStopFrozen = false;
    this._pitchX = 0;
    this._turnY = 0;
    this._headAdditiveQuat.set(0, 0, 0, 1);
    if (this._motionPivot) {
      this._motionPivot.position.setAll(0);
      this._motionPivot.rotation.setAll(0);
      this._motionPivot.scaling.setAll(1);
    }
    this.setPowerupVisuals({
      shieldTimer: 0,
      magnetTimer: 0,
      turboTimer: 0,
      milkTimer: 0,
      mountTimer: 0,
      cartTimer: 0,
      dendeTimer: 0,
      invulnTimer: 0,
    });
    this._shieldAura?.setEnabled(false);
    this._powerRing?.setEnabled(false);
    this._mount?.root?.setEnabled(false);
    if (this._mountGlb) {
      this._mountGlb.root?.setEnabled(false);
      this._mountGlb.walkAnim?.stop();
    }
    if (this._cartGlb) {
      this._cartGlb.root?.setEnabled(false);
    }
    this._cartWheelAngle = 0;
  }

  _applyV2SlidePose() {
    if (!this._v2RestPose) return;
    if (this._visualRoot) {
      this._visualRoot.rotation.y = Math.PI / 2;
    }
    const setRel = (name, rx, ry, rz) => {
      const b = this._bones.get(name);
      const base = this._v2RestPose[name];
      if (b?.rotationQuaternion && base) {
        Quaternion.FromEulerAnglesToRef(rx, ry, rz, this._riderHipsAnimQuat);
        base.multiplyToRef(this._riderHipsAnimQuat, b.rotationQuaternion);
      }
    };
    // Agachamento atlético simétrico mantendo os pés acima do solo (sem afundar ou torcer)
    setRel('hip', 0.08, 0, 0);
    setRel('spine01', 0.42, 0, 0);
    setRel('spine02', 0.28, 0, 0);
    setRel('l_thigh', -0.92, 0, -0.10);
    setRel('r_thigh', -0.92, 0, 0.10);
    setRel('l_calf', 1.38, 0, 0);
    setRel('r_calf', 1.38, 0, 0);
    setRel('l_upperarm', 0.55, 0, -0.45);
    setRel('r_upperarm', 0.55, 0, 0.45);
  }

  _applyV2JumpPose() {
    if (!this._v2RestPose) return;
    if (this._visualRoot) {
      this._visualRoot.rotation.y = Math.PI / 2;
    }
    const setRel = (name, rx, ry, rz) => {
      const b = this._bones.get(name);
      const base = this._v2RestPose[name];
      if (b?.rotationQuaternion && base) {
        Quaternion.FromEulerAnglesToRef(rx, ry, rz, this._riderHipsAnimQuat);
        base.multiplyToRef(this._riderHipsAnimQuat, b.rotationQuaternion);
      }
    };
    // Curva contínua pela velocidade vertical: impulso (subida) -> ápice -> preparo de pouso (descida)
    const vNorm = Math.max(-1, Math.min(1, (this._verticalVel || 0) / 12));
    const lift = Math.max(0, vNorm);
    const fall = Math.max(0, -vNorm);
    const apex = 1 - Math.abs(vNorm);

    setRel('hip', -0.06 * lift + 0.05 * fall, 0, 0);
    setRel('spine01', 0.10 + 0.08 * fall, 0, 0);
    setRel('spine02', 0.06 + 0.06 * apex, 0, 0);
    // Joelho esquerdo sobe no impulso enquanto a perna direita estende e recolhe no ápice
    setRel('l_thigh', -0.82 * lift - 0.55 * apex - 0.25 * fall, 0, -0.08);
    setRel('r_thigh', 0.24 * lift - 0.45 * apex - 0.32 * fall, 0, 0.08);
    setRel('l_calf', 1.05 * lift + 0.85 * apex + 0.35 * fall, 0, 0);
    setRel('r_calf', 0.42 * lift + 0.78 * apex + 0.40 * fall, 0, 0);
    // Braços abrem e sobem naturalmente acompanhando o arco do pulo
    setRel('l_upperarm', -0.85 * lift - 0.48 * apex - 0.25 * fall, 0, -0.38 - 0.18 * apex);
    setRel('r_upperarm', -0.65 * lift - 0.48 * apex - 0.25 * fall, 0, 0.38 + 0.18 * apex);
  }

  _applyMountedRiderPose() {
    const p = this._mount ? this._mount.gallopPhase : (this._mountGallopPhase || this._headTime * 10);
    const inAir = this._heightAboveGround > 0.12;
    const sway = Math.sin(p) * 0.06;

    if (this.variant === 'v2' && this._v2RestPose) {
      if (this._visualRoot) {
        this._visualRoot.rotation.y = 1.98;
      }
      const setRel = (name, rx, ry, rz) => {
        const b = this._bones.get(name);
        const base = this._v2RestPose[name];
        if (b?.rotationQuaternion && base) {
          Quaternion.FromEulerAnglesToRef(rx, ry, rz, this._riderHipsAnimQuat);
          base.multiplyToRef(this._riderHipsAnimQuat, b.rotationQuaternion);
        }
      };
      setRel('hip', inAir ? -0.10 : 0.04 + sway * 0.4, 0, -sway * 0.35);
      setRel('spine01', 0.14, 0, 0);
      setRel('spine02', 0.10, 0, 0);
      // Coxas abertas e à frente abraçando a sela; panturrilhas dobradas para baixo
      setRel('l_thigh', 0.95, 0, -0.35);
      setRel('r_thigh', -0.95, 0, -0.35);
      setRel('l_calf', -1.05, 0, 0);
      setRel('r_calf', 1.05, 0, 0);
      setRel('l_upperarm', 0.55, 0, -0.25);
      setRel('r_upperarm', -0.55, 0, -0.25);
      return;
    }

    const setBone = (name, quat) => {
      const b = this._bones.get(name);
      if (b && b.rotationQuaternion) {
        b.rotationQuaternion.copyFrom(quat);
      }
    };

    // Mantém o quadril fixo centrado na sela (cancela o bounce/giro da animação Run)
    const hips = this._bones.get('hips');
    if (hips) {
      hips.position.set(0, 0.475, 0);
      Quaternion.FromEulerAnglesToRef(inAir ? -0.10 : 0.04 + sway * 0.5, 0, -sway * 0.4, this._riderHipsAnimQuat);
      if (hips.rotationQuaternion) {
        hips.rotationQuaternion.copyFrom(this._riderHipsAnimQuat);
      }
    }

    setBone('spine', this._riderPose.spine);
    setBone('chest', this._riderPose.chest);
    setBone('thigh.l', this._riderPose.thighL);
    setBone('shin.l', this._riderPose.shinL);
    setBone('foot.l', this._riderPose.footL);
    setBone('toe.l', this._riderPose.toeL);
    setBone('thigh.r', this._riderPose.thighR);
    setBone('shin.r', this._riderPose.shinR);
    setBone('foot.r', this._riderPose.footR);
    setBone('toe.r', this._riderPose.toeR);
    setBone('upper_arm.l', this._riderPose.upperArmL);
    setBone('forearm.l', this._riderPose.forearmL);
    setBone('upper_arm.r', this._riderPose.upperArmR);
    setBone('forearm.r', this._riderPose.forearmR);
  }

  _applyCartDriverPose() {
    const p = this._mount ? this._mount.gallopPhase : (this._mountGallopPhase || this._headTime * 10);
    const inAir = this._heightAboveGround > 0.12;
    const sway = Math.sin(p) * 0.035;

    if (this.variant === 'v2' && this._v2RestPose) {
      if (this._visualRoot) {
        this._visualRoot.rotation.y = 1.98;
      }
      const setRel = (name, rx, ry, rz) => {
        const b = this._bones.get(name);
        const base = this._v2RestPose[name];
        if (b?.rotationQuaternion && base) {
          Quaternion.FromEulerAnglesToRef(rx, ry, rz, this._riderHipsAnimQuat);
          base.multiplyToRef(this._riderHipsAnimQuat, b.rotationQuaternion);
        }
      };
      setRel('hip', inAir ? -0.06 : 0.02 + sway * 0.3, 0, -sway * 0.25);
      setRel('spine01', 0.05, 0, 0);
      setRel('spine02', 0.04, 0, 0);
      setRel('l_thigh', 1.18, 0, -0.06);
      setRel('r_thigh', -1.18, 0, -0.06);
      setRel('l_calf', -1.25, 0, 0);
      setRel('r_calf', 1.25, 0, 0);
      setRel('l_upperarm', 0.45, 0, -0.18);
      setRel('r_upperarm', -0.45, 0, -0.18);
      return;
    }

    const setBone = (name, quat) => {
      const b = this._bones.get(name);
      if (b && b.rotationQuaternion) {
        b.rotationQuaternion.copyFrom(quat);
      }
    };

    const hips = this._bones.get('hips');
    if (hips) {
      hips.position.set(0, 0.475, 0);
      Quaternion.FromEulerAnglesToRef(inAir ? -0.06 : 0.02 + sway * 0.35, 0, -sway * 0.25, this._riderHipsAnimQuat);
      if (hips.rotationQuaternion) {
        hips.rotationQuaternion.copyFrom(this._riderHipsAnimQuat);
      }
    }

    setBone('spine', this._cartDriverPose.spine);
    setBone('chest', this._cartDriverPose.chest);
    setBone('thigh.l', this._cartDriverPose.thighL);
    setBone('shin.l', this._cartDriverPose.shinL);
    setBone('foot.l', this._cartDriverPose.footL);
    setBone('toe.l', this._cartDriverPose.toeL);
    setBone('thigh.r', this._cartDriverPose.thighR);
    setBone('shin.r', this._cartDriverPose.shinR);
    setBone('foot.r', this._cartDriverPose.footR);
    setBone('toe.r', this._cartDriverPose.toeR);
    setBone('upper_arm.l', this._cartDriverPose.upperArmL);
    setBone('forearm.l', this._cartDriverPose.forearmL);
    setBone('upper_arm.r', this._cartDriverPose.upperArmR);
    setBone('forearm.r', this._cartDriverPose.forearmR);
  }

  _applyIdleNaturalArms() {
    const setBone = (name, quat) => {
      const b = this._bones.get(name);
      if (b) {
        if (!b.rotationQuaternion) b.rotationQuaternion = new Quaternion();
        b.rotationQuaternion.copyFrom(quat);
      }
    };
    const sway = Math.sin(this._headTime * 1.6) * 0.025;
    Quaternion.FromEulerAnglesToRef(0, 0, sway, this._idleBreathQuatL);
    Quaternion.FromEulerAnglesToRef(0, 0, -sway, this._idleBreathQuatR);

    setBone('upper_arm.l', this._idleArmPose.upperArmL.multiply(this._idleBreathQuatL));
    setBone('forearm.l', this._idleArmPose.forearmL);
    setBone('hand.l', this._idleArmPose.handL);
    setBone('upper_arm.r', this._idleArmPose.upperArmR.multiply(this._idleBreathQuatR));
    setBone('forearm.r', this._idleArmPose.forearmR);
    setBone('hand.r', this._idleArmPose.handR);
  }

  _updateBlink(deltaTime) {
    if (!this._isBlinking) {
      this._blinkCooldown -= deltaTime;
      if (this._blinkCooldown <= 0) {
        this._isBlinking = true;
        this._blinkProgress = 0;
        this._doubleBlinkQueued = Math.random() < 0.22;
      }
      return 0;
    }

    this._blinkProgress += deltaTime / 0.16;
    if (this._blinkProgress >= 1) {
      if (this._doubleBlinkQueued) {
        this._doubleBlinkQueued = false;
        this._blinkProgress = 0;
      } else {
        this._isBlinking = false;
        this._blinkCooldown = 2.4 + Math.random() * 2.4;
      }
      return 0;
    }
    return Math.sin(this._blinkProgress * Math.PI);
  }

  _setMorphSmooth(name, targetVal, deltaTime, rate = 16) {
    const target = this._morphMap.get(name);
    if (!target) return;
    const curr = this._morphValues.get(name) || 0;
    const next = curr + (targetVal - curr) * Math.min(1, deltaTime * rate);
    this._morphValues.set(name, next);
    target.influence = next;
  }

  update(deltaTime) {
    if (this._fallback) {
      this._fallback.update(deltaTime);
      return;
    }

    this._headTime += deltaTime;
    if (this._landAbsorbTimer > 0) {
      this._landAbsorbTimer = Math.max(0, this._landAbsorbTimer - deltaTime);
    }
    if (this._backpackPop > 0) {
      this._backpackPop = Math.max(0, this._backpackPop - deltaTime * 5.2);
    }
    if (this._nearMissTimer > 0) {
      this._nearMissTimer = Math.max(0, this._nearMissTimer - deltaTime);
    }
    if (this._celebrateTimer > 0) {
      this._celebrateTimer = Math.max(0, this._celebrateTimer - deltaTime);
      if (this._celebrateTimer === 0) {
        this._celebrateIntensity = 0;
      }
    }

    // Sensação de peso no salto/pouso e recuperação de knockback visual (sem alterar o collider)
    const squashLerp = 1 - Math.exp(-deltaTime * 14);
    this._squashY += (1 - this._squashY) * squashLerp;
    this._squashXZ += (1 - this._squashXZ) * squashLerp;
    const kbDecay = Math.exp(-deltaTime * 14);
    this._knockbackX *= kbDecay;
    this._knockbackZ *= kbDecay;
    this._knockbackPitch *= kbDecay;

    if (this._motionPivot) {
      const blend = 1 - Math.exp(-deltaTime * 14);
      const nearMissRoll = this._nearMissTimer > 0 ? Math.sin((this._nearMissTimer / 0.52) * Math.PI) * this._nearMissDir * 0.10 : 0;
      const targetRoll = -this._leanZ + nearMissRoll;
      this._motionPivot.rotation.z += (targetRoll - this._motionPivot.rotation.z) * blend;

      // Leve inclinação dinâmica para frente na corrida, peso no ar e agachamento fluido
      const speedNorm = Math.max(0, Math.min(1, (this._runSpeed - 16) / 18));
      const isSlideFallback = this.state === 'slide' && !this._animations.has('slide');
      let targetPitch = 0;
      if (isSlideFallback) {
        targetPitch = 0.24;
      } else if (this.state === 'run') {
        targetPitch = 0.055 + speedNorm * 0.075;
      } else if (this.state === 'jump') {
        targetPitch = Math.max(-0.16, Math.min(0.16, -this._verticalVel * 0.012));
      } else if (this.state === 'slide') {
        targetPitch = 0.14;
      }
      const slopeComp = this.state !== 'fall' ? -this._slopePitch * 0.42 + this._knockbackPitch : 0;
      this._pitchX += (targetPitch + slopeComp - this._pitchX) * (1 - Math.exp(-deltaTime * (isSlideFallback ? 18 : 12)));
      this._motionPivot.rotation.x = this._pitchX;

      // Giro corporal sutil na troca de pista
      const targetTurnY = this.state === 'run' || this.state === 'jump' || this.state === 'slide'
        ? this._leanZ * 0.42
        : 0;
      this._turnY += (targetTurnY - this._turnY) * blend;
      this._motionPivot.rotation.y = this._turnY;

      // Leve aumento de porte quando está no Modo Leite Forte ou Fúria do Dendê
      const isStrong = (this._powerupVisuals?.milkTimer || 0) > 0 || (this._powerupVisuals?.dendeTimer || 0) > 0;
      const isCart = (this._powerupVisuals?.cartTimer || 0) > 0;
      const isMounted = (this._powerupVisuals?.mountTimer || 0) > 0 || isCart;
      const powerScale = isStrong ? 1.04 : isCart ? 0.90 : isMounted ? 0.92 : 1.0;

      this._motionPivot.scaling.set(
        this._squashXZ * powerScale,
        this._squashY * powerScale,
        this._squashXZ * powerScale
      );

      // Posiciona o quadril do Pedrinho assentado sobre o banco da carroça, sela ou pés firmes no solo
      const useGlbMount = Boolean(this._mountGlb?.loaded);
      const gallopPhase = this._mount ? this._mount.gallopPhase : this._mountGallopPhase;
      const gallopBob = isMounted
        ? (this._heightAboveGround > 0.12 ? 0 : Math.abs(Math.cos(gallopPhase)) * (isCart ? 0.03 : useGlbMount ? 0.055 : 0.065))
        : 0;
      const landDip = !isMounted && this._landAbsorbTimer > 0
        ? -Math.sin((this._landAbsorbTimer / 0.16) * Math.PI) * 0.06
        : 0;
      const targetRiderY = isCart ? 0.86 + gallopBob : isMounted ? (useGlbMount ? 0.54 : 0.56) + gallopBob : isSlideFallback ? -0.02 : landDip;
      const targetRiderZ = (isCart ? -1.32 : isMounted ? (useGlbMount ? 0.05 : -0.02) : 0) + this._knockbackZ;
      this._motionPivot.position.x += (this._knockbackX - this._motionPivot.position.x) * Math.min(1, deltaTime * 22);
      this._motionPivot.position.y += (targetRiderY - this._motionPivot.position.y) * Math.min(1, deltaTime * 22);
      this._motionPivot.position.z += (targetRiderZ - this._motionPivot.position.z) * blend;
    }

    // Atualiza acoplagem compacta da mochilinha amarela nas costas do osso chest + bounce de coleta
    if (this._backpack?.pivot) {
      const bp = this._backpack.pivot;
      const isSlide = this.state === 'slide';
      const isMountedNow = (this._powerupVisuals?.mountTimer || 0) > 0;
      const runBounce = this.state === 'run' && !isMountedNow
        ? Math.sin(this._headTime * (14 + Math.min(6, (this._runSpeed - 16) * 0.4))) * 0.018
        : 0;

      if (this._backpackAnchor && this._motionPivot) {
        this._motionPivot.computeWorldMatrix(true);
        this._backpackAnchor.computeWorldMatrix(true);
        this._motionPivot.getWorldMatrix().invertToRef(this._invMotionMat);
        Vector3.TransformCoordinatesToRef(this._backpackAnchor.getAbsolutePosition(), this._invMotionMat, this._tmpLocalVec);
        // Mantém a mochila no tamanho original bem posicionada nas costas
        const slideOffsetY = isSlide ? -0.05 : 0;
        const slideOffsetZ = isSlide ? -0.05 : 0;
        bp.position.set(
          this._tmpLocalVec.x,
          this._tmpLocalVec.y + 0.095 + runBounce + slideOffsetY,
          this._tmpLocalVec.z - 0.155 + slideOffsetZ
        );
      } else {
        bp.position.set(0, (isSlide ? 0.64 : 0.95) + runBounce, isSlide ? -0.22 : -0.18);
      }

      bp.rotation.set(isSlide ? 0.42 : this.state === 'run' ? 0.08 : 0, 0, Math.sin(this._headTime * 11) * (this.state === 'run' && !isMountedNow ? 0.04 : 0));

      // Pop elástico quando moedas, frutas ou power-ups entram na mochila!
      const pop = this._backpackPop > 0 ? Math.sin(Math.min(1, this._backpackPop) * Math.PI) * 0.28 : 0;
      bp.scaling.set(1 + pop, 1 + pop * 0.85, 1 + pop * 1.1);

      // Leve brilho dourado quando Ímã Sertanejo ou Azeite de Dendê está puxando itens para a mochila
      const magnetActive = (this._powerupVisuals?.magnetTimer || 0) > 0 || (this._powerupVisuals?.dendeTimer || 0) > 0;
      for (const mat of this._backpack.mats) {
        if (mat.emissiveColor) {
          if (magnetActive) {
            const glow = 0.18 + Math.abs(Math.sin(this._headTime * 10)) * 0.16;
            mat.emissiveColor.set(glow, glow * 0.72, glow * 0.12);
          } else {
            mat.emissiveColor.set(0.02, 0.015, 0.0);
          }
        }
      }
    }

    // Atualiza montaria & carroça lendária (prefere modelo 3D real cavalo_branco.glb + carroca_lendaria.glb)
    const cartActive = (this._powerupVisuals?.cartTimer || 0) > 0 && this.state !== 'fall';
    const mountActive = ((this._powerupVisuals?.mountTimer || 0) > 0 || cartActive) && this.state !== 'fall';
    const useGlbMount = Boolean(this._mountGlb?.loaded);
    const gallopRate = 10 + ((this._runSpeed - 16) / 18) * 6;

    if (mountActive) {
      this._mountGallopPhase += deltaTime * gallopRate;
    }

    if (this._mount) {
      this._mount.gallopPhase = this._mountGallopPhase;
      this._mount.root.position.z = cartActive ? 1.65 : 0;
      const showProcedural = mountActive && !useGlbMount;
      if (this._mount.root.isEnabled() !== showProcedural) {
        this._mount.root.setEnabled(showProcedural);
      }
    }

    if (this._mountGlb?.loaded) {
      const showGlb = mountActive;
      this._mountGlb.root.position.z = cartActive ? 1.65 : 0;
      if (this._mountGlb.root.isEnabled() !== showGlb) {
        this._mountGlb.root.setEnabled(showGlb);
      }
      const walkAnim = this._mountGlb.walkAnim;
      if (showGlb) {
        const p = this._mountGallopPhase;
        const inAir = this._heightAboveGround > 0.12;
        const speedNorm = Math.max(0, Math.min(1, (this._runSpeed - 16) / 18));

        this._mountGlb.motionPivot.rotation.z = -this._leanZ * 0.72;
        this._mountGlb.motionPivot.rotation.y = this._leanZ * 0.36;
        this._mountGlb.motionPivot.rotation.x = inAir
          ? Math.max(-0.30, Math.min(0.28, -this._verticalVel * 0.024))
          : Math.sin(p) * 0.065;
        this._mountGlb.motionPivot.position.y = inAir ? 0 : Math.abs(Math.cos(p)) * 0.055;

        if (walkAnim && !this._isPaused) {
          const targetSpeedRatio = inAir ? 1.15 : (2.55 + speedNorm * 1.35);
          if (!walkAnim.isPlaying) {
            walkAnim.start(true, targetSpeedRatio, walkAnim.from, walkAnim.to, false);
          } else {
            walkAnim.speedRatio = targetSpeedRatio;
          }
        }
      } else if (walkAnim && walkAnim.isPlaying) {
        walkAnim.stop();
      }
    }

    if (this._cartGlb?.loaded) {
      if (this._cartGlb.root.isEnabled() !== cartActive) {
        this._cartGlb.root.setEnabled(cartActive);
      }
      if (cartActive) {
        const p = this._mountGallopPhase;
        const inAir = this._heightAboveGround > 0.12;
        this._cartWheelAngle += (this._runSpeed * deltaTime) / 0.52;
        if (this._cartGlb.wheelL) this._cartGlb.wheelL.rotation.x = this._cartWheelAngle;
        if (this._cartGlb.wheelR) this._cartGlb.wheelR.rotation.x = this._cartWheelAngle;

        this._cartGlb.motionPivot.rotation.z = -this._leanZ * 0.45;
        this._cartGlb.motionPivot.rotation.y = this._leanZ * 0.25;
        this._cartGlb.motionPivot.rotation.x = inAir
          ? Math.max(-0.20, Math.min(0.18, -this._verticalVel * 0.016))
          : -this._slopePitch * 0.65 + Math.sin(p * 2.0) * 0.022;
        this._cartGlb.motionPivot.position.y = inAir ? 0 : Math.abs(Math.sin(p * 2.0)) * 0.018;

        this._cartGlb.harnessPivot.rotation.z = -this._leanZ * 0.55;
        this._cartGlb.harnessPivot.rotation.y = this._leanZ * 0.30;
        this._cartGlb.harnessPivot.position.y = inAir ? 0 : Math.abs(Math.cos(p)) * 0.032;
      }
    }

    // Atualiza cachorro amigo Boca-preta-sertanejo: entra como amigo do Lulinha em momentos especiais
    // (quando ativado na Mochila, ganho em Missão ou coletado na trilha) correndo junto e espantando animais!
    if (this._dogGlb?.loaded) {
      const dogActive = (this._powerupVisuals?.dogTimer || 0) > 0 && this.state !== 'fall';
      if (this._dogGlb.root.isEnabled() !== dogActive) {
        this._dogGlb.root.setEnabled(dogActive);
      }
      if (dogActive) {
        if (this._dogGlb.ring) {
          if (!this._dogGlb.ring.isEnabled()) {
            this._dogGlb.ring.setEnabled(true);
          }
          this._dogGlb.ring.position.y = 0.06;
          this._dogGlb.ring.rotation.x = -this._slopePitch;
        }
        this._dogGlb.phase += deltaTime * (13 + ((this._runSpeed - 16) / 18) * 6);
        const p = this._dogGlb.phase;
        const speedNormDog = Math.max(0, Math.min(1, (this._runSpeed - 16) / 18));
        const sideX = this.root.position.x > 1.4 ? -0.95 : 0.95;
        // Em travessias de rio, o Boca-preta corre alinhado na mesma pinguela do Pedrinho
        const targetX = this._isRiverCrossing ? 0 : sideX + Math.sin(p * 0.22) * 0.14;
        const targetZ = this._isRiverCrossing ? 1.35 : 1.05 + Math.sin(p * 0.45) * 0.22;
        const posLerp = 1 - Math.exp(-deltaTime * 9);
        this._dogGlb.root.position.x += (targetX - this._dogGlb.root.position.x) * posLerp;
        this._dogGlb.root.position.z += (targetZ - this._dogGlb.root.position.z) * posLerp;
        this._dogGlb.root.position.y = this._dogGroundY - this.root.position.y;

        if (this._dogGlb.walkAnim && !this._isPaused) {
          const dogSpeedRatio = 1.9 + speedNormDog * 1.1;
          if (!this._dogGlb.walkAnim.isPlaying) {
            this._dogGlb.walkAnim.start(true, dogSpeedRatio, this._dogGlb.walkAnim.from, this._dogGlb.walkAnim.to, false);
          } else {
            this._dogGlb.walkAnim.speedRatio = dogSpeedRatio;
          }
          this._dogGlb.motionPivot.position.y = Math.abs(Math.sin(p)) * 0.08;
          this._dogGlb.motionPivot.rotation.x = Math.cos(p) * 0.08 - this._slopePitch * 0.55;
          this._dogGlb.motionPivot.scaling.setAll(1);
        } else {
          // Animação procedural viva de galope caso o GLB não tenha animationGroups
          this._dogGlb.motionPivot.position.y = Math.abs(Math.sin(p)) * 0.22;
          this._dogGlb.motionPivot.rotation.x = Math.sin(p * 2) * 0.16 - this._slopePitch * 0.55;
          const stretch = Math.sin(p * 2) * 0.08;
          this._dogGlb.motionPivot.scaling.set(1 - stretch * 0.35, 1 - stretch, 1 + stretch);
        }
        this._dogGlb.motionPivot.rotation.y = this._isRiverCrossing
          ? this._leanZ * 0.22
          : Math.cos(p * 0.22) * 0.12 + this._leanZ * 0.22;
        this._dogGlb.motionPivot.rotation.z = -this._leanZ * 0.45 + Math.sin(p * 0.5) * 0.05;
      } else if (this._dogGlb.walkAnim && this._dogGlb.walkAnim.isPlaying) {
        this._dogGlb.walkAnim.stop();
      }
    }

    if (this._mount && mountActive && !useGlbMount) {
      const p = this._mount.gallopPhase;
      const inAir = this._heightAboveGround > 0.12;

      this._mount.bodyPivot.rotation.z = -this._leanZ * 0.85;
      this._mount.bodyPivot.rotation.y = this._leanZ * 0.45;
      this._mount.bodyPivot.rotation.x = inAir
        ? Math.max(-0.28, Math.min(0.26, -this._verticalVel * 0.022))
        : Math.sin(p) * 0.09;
      this._mount.bodyPivot.position.y = 0.86 + (inAir ? 0 : Math.abs(Math.cos(p)) * 0.07);

      if (inAir) {
        // Pernas dianteiras recolhidas e traseiras estendidas no salto equestre
        this._mount.legs.fl.hip.rotation.x = -0.85;
        this._mount.legs.fl.knee.rotation.x = 1.15;
        this._mount.legs.fr.hip.rotation.x = -0.78;
        this._mount.legs.fr.knee.rotation.x = 1.05;
        this._mount.legs.bl.hip.rotation.x = 0.72;
        this._mount.legs.bl.knee.rotation.x = -0.35;
        this._mount.legs.br.hip.rotation.x = 0.65;
        this._mount.legs.br.knee.rotation.x = -0.32;
      } else {
        // Galope natural em 4 tempos (dianteiras juntas com leve defasagem vs traseiras)
        const fL = Math.sin(p);
        const fR = Math.sin(p + 0.55);
        const bL = Math.sin(p + Math.PI);
        const bR = Math.sin(p + Math.PI + 0.55);
        this._mount.legs.fl.hip.rotation.x = fL * 0.65;
        this._mount.legs.fl.knee.rotation.x = Math.max(0, -fL) * 0.85;
        this._mount.legs.fr.hip.rotation.x = fR * 0.65;
        this._mount.legs.fr.knee.rotation.x = Math.max(0, -fR) * 0.85;
        this._mount.legs.bl.hip.rotation.x = bL * 0.62;
        this._mount.legs.bl.knee.rotation.x = -Math.max(0, -bL) * 0.65;
        this._mount.legs.br.hip.rotation.x = bR * 0.62;
        this._mount.legs.br.knee.rotation.x = -Math.max(0, -bR) * 0.65;
      }

      this._mount.headPivot.rotation.x = inAir ? -0.16 : Math.sin(p + 0.7) * 0.12;
      this._mount.tailPivot.rotation.x = 0.28 + Math.sin(p * 1.4) * 0.22;
      this._mount.tailPivot.rotation.z = Math.sin(p * 0.9) * 0.18;
    }

    // Micro-movimentos naturais de cabeça (olhando para a pista, perigo ou comemoração)
    let headPitch = 0;
    let headYaw = 0;
    let headRoll = 0;
    if (this.state === 'idle') {
      headYaw = Math.sin(this._headTime * 1.1) * 0.10;
      headPitch = Math.sin(this._headTime * 1.7) * 0.04;
    } else if (this.state !== 'fall') {
      const celebrateNod = this._celebrateTimer > 0
        ? Math.sin(this._headTime * 14) * 0.08 * this._celebrateIntensity
        : 0;
      const nearGlance = this._nearMissTimer > 0
        ? Math.sin((this._nearMissTimer / 0.52) * Math.PI) * this._nearMissDir * 0.22
        : 0;
      const strideNod = this.state === 'run' && (this._powerupVisuals?.mountTimer || 0) <= 0
        ? Math.sin(this._headTime * 12) * 0.032
        : 0;
      headYaw = Math.max(-0.30, Math.min(0.30, this._leanZ * 0.65 + nearGlance + Math.sin(this._headTime * 2.1) * 0.03));
      headPitch = celebrateNod + strideNod + (this._dangerLevel > 0.2 ? -0.05 * this._dangerLevel : 0);
      headRoll = -this._leanZ * 0.25;
    }
    Quaternion.FromEulerAnglesToRef(headPitch, headYaw, headRoll, this._headAdditiveQuat);

    if (this._shadowMesh && this._shadowMat) {
      const hScale = Math.max(0.45, 1.0 - this._heightAboveGround * 0.28);
      const slideStretch = this.state === 'slide' ? 1.42 : 1.0;
      this._shadowMesh.position.x = this.root.position.x;
      this._shadowMesh.position.y = this._groundY + 0.018;
      this._shadowMesh.position.z = this.root.position.z;
      this._shadowMesh.scaling.set(hScale, hScale * slideStretch, 1);
      this._shadowMat.alpha = Math.max(0.28, 1.0 - this._heightAboveGround * 0.34);
    }

    if (this._shieldAura && this._shieldAuraMat && this._powerupVisuals) {
      const { shieldTimer, milkTimer, dendeTimer, mountTimer, cartTimer, invulnTimer } = this._powerupVisuals;
      const showAura = shieldTimer > 0 || milkTimer > 0 || dendeTimer > 0 || cartTimer > 0 || invulnTimer > 0;
      if (this._shieldAura.isEnabled() !== showAura) {
        this._shieldAura.setEnabled(showAura);
      }
      if (showAura) {
        const isPureInvuln = invulnTimer > 0 && shieldTimer <= 0 && milkTimer <= 0 && dendeTimer <= 0 && cartTimer <= 0;
        const pulse = (isPureInvuln ? 0.86 : cartTimer > 0 ? 1.24 : dendeTimer > 0 ? 1.12 : milkTimer > 0 ? 1.07 : 1.0) + Math.sin(this._headTime * 8.5) * (isPureInvuln ? 0.025 : 0.045);
        const yOff = (cartTimer > 0 ? 1.18 : mountTimer > 0 ? 1.48 : this.state === 'slide' ? 0.62 : 0.96);
        this._shieldAura.position.y = yOff;
        this._shieldAura.scaling.setAll(pulse);
        this._shieldAura.rotation.y += deltaTime * (cartTimer > 0 || dendeTimer > 0 ? 3.2 : 1.6);

        if (isPureInvuln) {
          // Piscar sutil de graça pós-poder (distinto da bolha cheia do Escudo/Dendê)
          this._shieldAuraMat.diffuseColor.set(1.0, 0.98, 0.92);
          this._shieldAuraMat.emissiveColor.set(0.55, 0.55, 0.60);
          this._shieldAuraMat.alpha = 0.03 + Math.abs(Math.sin(this._headTime * 22)) * 0.06;
        } else if (cartTimer > 0) {
          // Aura dourado-âmbar sutil da Carroça do Cavalinho Alazão
          this._shieldAuraMat.diffuseColor.set(1.0, 0.80, 0.22);
          this._shieldAuraMat.emissiveColor.set(1.0, 0.58, 0.10);
          this._shieldAuraMat.alpha = cartTimer < 2.2
            ? 0.04 + Math.abs(Math.sin(this._headTime * 18)) * 0.08
            : 0.06;
        } else if (dendeTimer > 0) {
          // Aura luminosa leve do Azeite de Dendê Raro (mantém Pedrinho nítido)
          this._shieldAuraMat.diffuseColor.set(1.0, 0.66, 0.16);
          this._shieldAuraMat.emissiveColor.set(1.0, 0.46, 0.08);
          this._shieldAuraMat.alpha = dendeTimer < 2.2
            ? 0.06 + Math.abs(Math.sin(this._headTime * 18)) * 0.10
            : 0.11;
        } else if (milkTimer > 0) {
          // Aura branca-creme limpa de Força do Leite
          this._shieldAuraMat.diffuseColor.set(1.0, 0.99, 0.94);
          this._shieldAuraMat.emissiveColor.set(0.96, 0.94, 0.78);
          this._shieldAuraMat.alpha = milkTimer < 2.2
            ? 0.05 + Math.abs(Math.sin(this._headTime * 18)) * 0.09
            : 0.09;
        } else {
          // Aura dourada translúcida do Chapéu Escudo
          this._shieldAuraMat.diffuseColor.set(1.0, 0.88, 0.34);
          this._shieldAuraMat.emissiveColor.set(1.0, 0.62, 0.18);
          this._shieldAuraMat.alpha = shieldTimer > 0 && shieldTimer < 2.5
            ? 0.05 + Math.abs(Math.sin(this._headTime * 18)) * 0.09
            : 0.09;
        }
      }
    }

    if (this._powerRing && this._powerRingMat && this._powerupVisuals) {
      const { magnetTimer, turboTimer, dendeTimer, mountTimer, cartTimer } = this._powerupVisuals;
      const showRing = magnetTimer > 0 || turboTimer > 0 || dendeTimer > 0 || mountTimer > 0 || cartTimer > 0;
      if (this._powerRing.isEnabled() !== showRing) {
        this._powerRing.setEnabled(showRing);
      }
      if (showRing) {
        this._powerRing.rotation.y = 0;
        this._powerRing.rotation.x = -this._slopePitch;
        this._powerRing.position.y = (this.state === 'slide' ? 0.06 : 0.08) + Math.sin(this._headTime * 6) * 0.025;
        const ringPulse = (cartTimer > 0 ? 1.42 : mountTimer > 0 ? 1.25 : 1.0) + Math.sin(this._headTime * 9) * 0.07;
        this._powerRing.scaling.setAll(ringPulse);
        if (cartTimer > 0) {
          this._powerRingMat.emissiveColor.set(1.0, 0.68, 0.10);
          this._powerRingMat.diffuseColor.set(1.0, 0.86, 0.24);
        } else if (dendeTimer > 0) {
          this._powerRingMat.emissiveColor.set(1.0, 0.34, 0.04);
          this._powerRingMat.diffuseColor.set(1.0, 0.65, 0.12);
        } else if (mountTimer > 0) {
          this._powerRingMat.emissiveColor.set(0.24, 0.82, 0.38);
          this._powerRingMat.diffuseColor.set(0.45, 0.92, 0.48);
        } else if (turboTimer > 0) {
          this._powerRingMat.emissiveColor.set(1.0, 0.56, 0.10);
          this._powerRingMat.diffuseColor.set(1.0, 0.78, 0.18);
        } else {
          this._powerRingMat.emissiveColor.set(0.18, 0.65, 1.0);
          this._powerRingMat.diffuseColor.set(0.32, 0.82, 1.0);
        }
      }
    }

    if (this._morphMap.size === 0) return;

    // Expressões faciais coerentes (sem voz/fala: talk_a, talk_m e shout permanecem em 0)
    let surprise = 0;
    let smile = 0;

    if (this.state === 'fall') {
      surprise = 0.65;
    } else if (this._nearMissTimer > 0) {
      const k = Math.sin((this._nearMissTimer / 0.52) * Math.PI);
      surprise = 0.48 * k + 0.12;
      smile = 0.08;
    } else if (this._dangerLevel > 0.15) {
      surprise = 0.34 * this._dangerLevel;
      smile = 0.10;
    } else if (this._celebrateTimer > 0) {
      const k = Math.min(1, this._celebrateTimer * 2.4);
      smile = 0.45 + 0.45 * this._celebrateIntensity * k;
      surprise = 0.08 * this._celebrateIntensity * k;
    } else if (this.state === 'jump') {
      smile = 0.46;
    } else if (this.state === 'slide') {
      smile = 0.18;
    } else if (this.state === 'idle') {
      smile = 0.45;
    } else if (this.state === 'run') {
      smile = 0.28;
    }

    const blink = this._nearMissTimer > 0.25 ? 0 : this._updateBlink(deltaTime);

    this._setMorphSmooth('talk_a', 0, deltaTime, 20);
    this._setMorphSmooth('talk_m', 0, deltaTime, 20);
    this._setMorphSmooth('shout', 0, deltaTime, 20);
    this._setMorphSmooth('surprise', surprise, deltaTime, 16);
    this._setMorphSmooth('smile', smile, deltaTime, 12);
    this._setMorphSmooth('blink', blink, deltaTime, 30);
  }
}
