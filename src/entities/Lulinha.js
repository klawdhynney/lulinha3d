import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.pure.js';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder.pure.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.pure.js';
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
  CreateSphere,
  CreateTorus,
};

/**
 * Personagem principal LULINHA (fiel às imagens de referência oficiais):
 * - Menino nordestino de baixa estatura, cabeça levemente maior e aparência carismática.
 * - Rosto completo: olhos grandes com brilho, sobrancelhas, sardas, nariz e sorriso aberto.
 * - Cabelo castanho em mechas (franja e nuca) sob chapéu branco de palha com fita escura.
 * - Camisa vermelha com gola e barra, calça jeans azul com bolsos traseiros e barra dobrada.
 * - Tênis brancos com cadarços/tiras e sola estilizada.
 * - Otimizado para mobile e preparado para rigging/animações e exportação GLB.
 */
export class Lulinha {
  constructor(scene) {
    this.scene = scene;
    this.root = new TransformNode('lulinhaRoot', scene);
    this.root.position = new Vector3(0, 0, 0);

    this.state = 'run'; // 'run' | 'jump' | 'slide' | 'fall' | 'celebrate'
    this._time = 0;
    this._leanZ = 0;
    this._nearMissTimer = 0;

    this._materials = this._createMaterials();
    this._buildRig();
  }

  _createStrawTexture() {
    const tex = new DynamicTexture('strawTex', { width: 128, height: 128 }, this.scene, false);
    const ctx = tex.getContext();
    ctx.fillStyle = '#f5f2e8';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#e2dccb';
    ctx.lineWidth = 2;
    for (let y = 0; y < 128; y += 8) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
    }
    for (let x = 0; x < 128; x += 10) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 128);
      ctx.stroke();
    }
    tex.update();
    return tex;
  }

  _createDenimTexture() {
    const tex = new DynamicTexture('denimTex', { width: 128, height: 128 }, this.scene, false);
    const ctx = tex.getContext();
    ctx.fillStyle = '#1f5ac8';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#1849a3';
    ctx.lineWidth = 1;
    for (let i = -128; i < 256; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 128, 128);
      ctx.stroke();
    }
    tex.update();
    return tex;
  }

  _createMaterials() {
    const makeMat = (name, r, g, b, specular = 0.08) => {
      const mat = new StandardMaterial(name, this.scene);
      mat.diffuseColor = new Color3(r, g, b);
      mat.specularColor = new Color3(specular, specular, specular);
      return mat;
    };

    const hatMat = makeMat('lulinhaHat', 1, 1, 1, 0.08);
    hatMat.diffuseTexture = this._createStrawTexture();

    const pantsMat = makeMat('lulinhaPants', 1, 1, 1, 0.06);
    pantsMat.diffuseTexture = this._createDenimTexture();

    return {
      skin: makeMat('lulinhaSkin', 0.89, 0.67, 0.5, 0.06),
      cheek: makeMat('lulinhaCheek', 0.92, 0.54, 0.46, 0.04),
      freckle: makeMat('lulinhaFreckle', 0.68, 0.4, 0.28, 0.02),
      hair: makeMat('lulinhaHair', 0.18, 0.11, 0.07, 0.12),
      hat: hatMat,
      hatBand: makeMat('lulinhaHatBand', 0.14, 0.14, 0.16, 0.1),
      shirt: makeMat('lulinhaShirt', 0.88, 0.14, 0.14, 0.08),
      shirtTrim: makeMat('lulinhaShirtTrim', 0.72, 0.09, 0.09, 0.06),
      pants: pantsMat,
      pantsCuff: makeMat('lulinhaPantsCuff', 0.12, 0.34, 0.76, 0.06),
      pantsPocket: makeMat('lulinhaPantsPocket', 0.1, 0.3, 0.68, 0.05),
      shoe: makeMat('lulinhaShoe', 0.98, 0.98, 0.98, 0.18),
      sole: makeMat('lulinhaSole', 0.85, 0.85, 0.87, 0.1),
      eyeWhite: makeMat('lulinhaEyeWhite', 0.99, 0.99, 0.99, 0.2),
      iris: makeMat('lulinhaIris', 0.26, 0.15, 0.08, 0.25),
      pupil: makeMat('lulinhaPupil', 0.04, 0.04, 0.04, 0.3),
      mouthBg: makeMat('lulinhaMouthBg', 0.42, 0.1, 0.12, 0.04),
      teeth: makeMat('lulinhaTeeth', 0.98, 0.98, 0.98, 0.15),
    };
  }

  _buildRig() {
    this.bodyPivot = new TransformNode('bodyPivot', this.scene);
    this.bodyPivot.parent = this.root;
    this.bodyPivot.position = new Vector3(0, 0.72, 0);

    // Tronco (camisa vermelha)
    const torso = MeshBuilder.CreateCapsule(
      'torso',
      { radius: 0.3, height: 0.72, tessellation: 14, subdivisions: 2 },
      this.scene
    );
    torso.material = this._materials.shirt;
    torso.parent = this.bodyPivot;
    torso.position = new Vector3(0, 0.14, 0);
    torso.scaling = new Vector3(1.06, 0.95, 0.88);

    // Gola redonda
    const collar = MeshBuilder.CreateTorus(
      'collar',
      { diameter: 0.34, thickness: 0.06, tessellation: 14 },
      this.scene
    );
    collar.material = this._materials.shirtTrim;
    collar.parent = this.bodyPivot;
    collar.position = new Vector3(0, 0.44, 0.02);

    // Barra da camisa sobre a calça
    const shirtHem = MeshBuilder.CreateCylinder(
      'shirtHem',
      { diameterTop: 0.62, diameterBottom: 0.66, height: 0.08, tessellation: 14 },
      this.scene
    );
    shirtHem.material = this._materials.shirt;
    shirtHem.parent = this.bodyPivot;
    shirtHem.position = new Vector3(0, -0.1, 0);
    shirtHem.scaling = new Vector3(1.04, 1, 0.88);

    // Quadril da calça jeans + bolsos traseiros
    const pelvis = MeshBuilder.CreateSphere(
      'pelvis',
      { diameter: 0.58, segments: 12 },
      this.scene
    );
    pelvis.material = this._materials.pants;
    pelvis.parent = this.bodyPivot;
    pelvis.position = new Vector3(0, -0.16, 0);
    pelvis.scaling = new Vector3(1.06, 0.65, 0.88);

    [-0.14, 0.14].forEach((x, idx) => {
      const pocket = MeshBuilder.CreateBox(
        `backPocket_${idx}`,
        { width: 0.16, height: 0.15, depth: 0.04 },
        this.scene
      );
      pocket.material = this._materials.pantsPocket;
      pocket.parent = this.bodyPivot;
      pocket.position = new Vector3(x, -0.18, -0.24);
    });

    // Cabeça expressiva
    this.headPivot = new TransformNode('headPivot', this.scene);
    this.headPivot.parent = this.bodyPivot;
    this.headPivot.position = new Vector3(0, 0.5, 0);

    const head = MeshBuilder.CreateSphere(
      'head',
      { diameter: 0.78, segments: 16 },
      this.scene
    );
    head.material = this._materials.skin;
    head.parent = this.headPivot;
    head.position = new Vector3(0, 0.34, 0);
    head.scaling = new Vector3(1.03, 0.98, 0.98);

    // Orelhas
    [-0.38, 0.38].forEach((x, idx) => {
      const ear = MeshBuilder.CreateSphere(
        `ear_${idx}`,
        { diameter: 0.17, segments: 8 },
        this.scene
      );
      ear.material = this._materials.skin;
      ear.parent = head;
      ear.position = new Vector3(x, -0.02, -0.02);
      ear.scaling = new Vector3(0.6, 1.0, 0.8);
    });

    // Cabelo castanho (nuca, laterais e mechas na franja)
    const hairBack = MeshBuilder.CreateSphere(
      'hairBack',
      { diameter: 0.77, segments: 14 },
      this.scene
    );
    hairBack.material = this._materials.hair;
    hairBack.parent = head;
    hairBack.position = new Vector3(0, 0.08, -0.06);

    [
      { pos: new Vector3(-0.14, 0.22, 0.27), scale: new Vector3(1.2, 0.5, 0.7), rotZ: -0.2 },
      { pos: new Vector3(0.05, 0.23, 0.28), scale: new Vector3(1.1, 0.48, 0.7), rotZ: 0.15 },
      { pos: new Vector3(0.22, 0.18, 0.23), scale: new Vector3(0.8, 0.45, 0.7), rotZ: 0.3 },
    ].forEach((m, idx) => {
      const lock = MeshBuilder.CreateSphere(
        `hairLock_${idx}`,
        { diameter: 0.24, segments: 8 },
        this.scene
      );
      lock.material = this._materials.hair;
      lock.parent = head;
      lock.position = m.pos;
      lock.scaling = m.scale;
      lock.rotation.z = m.rotZ;
    });

    // Olhos grandes com íris, pupila, brilho e sobrancelhas
    [-0.14, 0.14].forEach((x, idx) => {
      const eye = MeshBuilder.CreateSphere(
        `eye_${idx}`,
        { diameter: 0.16, segments: 10 },
        this.scene
      );
      eye.material = this._materials.eyeWhite;
      eye.parent = head;
      eye.position = new Vector3(x, 0.04, 0.33);
      eye.scaling = new Vector3(0.95, 1.15, 0.6);

      const iris = MeshBuilder.CreateSphere(
        `iris_${idx}`,
        { diameter: 0.1, segments: 8 },
        this.scene
      );
      iris.material = this._materials.iris;
      iris.parent = eye;
      iris.position = new Vector3(0, 0, 0.045);

      const pupil = MeshBuilder.CreateSphere(
        `pupil_${idx}`,
        { diameter: 0.058, segments: 6 },
        this.scene
      );
      pupil.material = this._materials.pupil;
      pupil.parent = iris;
      pupil.position = new Vector3(0, 0, 0.03);

      const sparkle = MeshBuilder.CreateSphere(
        `sparkle_${idx}`,
        { diameter: 0.026, segments: 6 },
        this.scene
      );
      sparkle.material = this._materials.eyeWhite;
      sparkle.parent = iris;
      sparkle.position = new Vector3(0.022, 0.022, 0.04);

      const brow = MeshBuilder.CreateBox(
        `brow_${idx}`,
        { width: 0.14, height: 0.035, depth: 0.04 },
        this.scene
      );
      brow.material = this._materials.hair;
      brow.parent = head;
      brow.position = new Vector3(x, 0.165, 0.34);
      brow.rotation.z = idx === 0 ? 0.12 : -0.12;
    });

    // Bochechas e sardas
    [-0.22, 0.22].forEach((x, idx) => {
      const cheek = MeshBuilder.CreateSphere(
        `cheek_${idx}`,
        { diameter: 0.11, segments: 6 },
        this.scene
      );
      cheek.material = this._materials.cheek;
      cheek.parent = head;
      cheek.position = new Vector3(x, -0.07, 0.3);
      cheek.scaling = new Vector3(1.1, 0.7, 0.5);

      [-0.03, 0.03].forEach((fx, fIdx) => {
        const freckle = MeshBuilder.CreateSphere(
          `freckle_${idx}_${fIdx}`,
          { diameter: 0.018, segments: 4 },
          this.scene
        );
        freckle.material = this._materials.freckle;
        freckle.parent = head;
        freckle.position = new Vector3(x + fx, -0.045 + fIdx * 0.015, 0.345);
      });
    });

    // Nariz arredondado
    const nose = MeshBuilder.CreateSphere(
      'nose',
      { diameter: 0.11, segments: 8 },
      this.scene
    );
    nose.material = this._materials.skin;
    nose.parent = head;
    nose.position = new Vector3(0, -0.03, 0.39);

    // Sorriso aberto com dentes superiores
    const mouthBg = MeshBuilder.CreateSphere(
      'mouthBg',
      { diameter: 0.16, segments: 8 },
      this.scene
    );
    mouthBg.material = this._materials.mouthBg;
    mouthBg.parent = head;
    mouthBg.position = new Vector3(0, -0.15, 0.335);
    mouthBg.scaling = new Vector3(1.25, 0.65, 0.35);

    const teeth = MeshBuilder.CreateBox(
      'teeth',
      { width: 0.14, height: 0.035, depth: 0.04 },
      this.scene
    );
    teeth.material = this._materials.teeth;
    teeth.parent = head;
    teeth.position = new Vector3(0, -0.125, 0.36);

    // Chapéu branco de palha com fita escura
    const hatBrim = MeshBuilder.CreateCylinder(
      'hatBrim',
      { diameter: 1.26, height: 0.045, tessellation: 20 },
      this.scene
    );
    hatBrim.material = this._materials.hat;
    hatBrim.parent = head;
    hatBrim.position = new Vector3(0, 0.27, -0.03);
    hatBrim.rotation.x = -0.12;

    const hatCrown = MeshBuilder.CreateCylinder(
      'hatCrown',
      { diameterTop: 0.54, diameterBottom: 0.66, height: 0.3, tessellation: 18 },
      this.scene
    );
    hatCrown.material = this._materials.hat;
    hatCrown.parent = hatBrim;
    hatCrown.position = new Vector3(0, 0.16, 0);

    const hatBand = MeshBuilder.CreateCylinder(
      'hatBand',
      { diameter: 0.67, height: 0.055, tessellation: 18 },
      this.scene
    );
    hatBand.material = this._materials.hatBand;
    hatBand.parent = hatBrim;
    hatBand.position = new Vector3(0, 0.045, 0);

    // Braços e pernas articulados
    this.leftArmPivot = this._createArm('left', -0.37);
    this.rightArmPivot = this._createArm('right', 0.37);
    this.leftLegPivot = this._createLeg('left', -0.17);
    this.rightLegPivot = this._createLeg('right', 0.17);
  }

  _createArm(side, xOffset) {
    const pivot = new TransformNode(`${side}ArmPivot`, this.scene);
    pivot.parent = this.bodyPivot;
    pivot.position = new Vector3(xOffset, 0.35, 0);

    const sleeve = MeshBuilder.CreateCapsule(
      `${side}Sleeve`,
      { radius: 0.11, height: 0.24, tessellation: 8 },
      this.scene
    );
    sleeve.material = this._materials.shirt;
    sleeve.parent = pivot;
    sleeve.position = new Vector3(0, -0.08, 0);

    const forearm = MeshBuilder.CreateCapsule(
      `${side}Forearm`,
      { radius: 0.075, height: 0.26, tessellation: 8 },
      this.scene
    );
    forearm.material = this._materials.skin;
    forearm.parent = pivot;
    forearm.position = new Vector3(0, -0.25, 0);

    const hand = MeshBuilder.CreateSphere(
      `${side}Hand`,
      { diameter: 0.18, segments: 8 },
      this.scene
    );
    hand.material = this._materials.skin;
    hand.parent = pivot;
    hand.position = new Vector3(0, -0.4, 0.02);

    return pivot;
  }

  _createLeg(side, xOffset) {
    const pivot = new TransformNode(`${side}LegPivot`, this.scene);
    pivot.parent = this.bodyPivot;
    pivot.position = new Vector3(xOffset, -0.16, 0);

    const leg = MeshBuilder.CreateCapsule(
      `${side}Leg`,
      { radius: 0.125, height: 0.44, tessellation: 10 },
      this.scene
    );
    leg.material = this._materials.pants;
    leg.parent = pivot;
    leg.position = new Vector3(0, -0.21, 0);

    const cuff = MeshBuilder.CreateCylinder(
      `${side}Cuff`,
      { diameter: 0.27, height: 0.07, tessellation: 10 },
      this.scene
    );
    cuff.material = this._materials.pantsCuff;
    cuff.parent = pivot;
    cuff.position = new Vector3(0, -0.39, 0);

    const shoeBase = MeshBuilder.CreateCapsule(
      `${side}ShoeBase`,
      { radius: 0.13, height: 0.36, tessellation: 10 },
      this.scene
    );
    shoeBase.material = this._materials.shoe;
    shoeBase.parent = pivot;
    shoeBase.rotation.x = Math.PI / 2;
    shoeBase.position = new Vector3(0, -0.48, 0.06);
    shoeBase.scaling = new Vector3(1.0, 1.0, 0.85);

    // Tiras/cadarços do tênis
    [-0.02, 0.05].forEach((z, idx) => {
      const strap = MeshBuilder.CreateBox(
        `${side}Strap_${idx}`,
        { width: 0.18, height: 0.025, depth: 0.04 },
        this.scene
      );
      strap.material = this._materials.shoe;
      strap.parent = pivot;
      strap.position = new Vector3(0, -0.41, 0.06 + z);
    });

    const sole = MeshBuilder.CreateBox(
      `${side}Sole`,
      { width: 0.25, height: 0.05, depth: 0.38 },
      this.scene
    );
    sole.material = this._materials.sole;
    sole.parent = pivot;
    sole.position = new Vector3(0, -0.56, 0.06);

    return pivot;
  }

  setState(newState) {
    if (this.state !== newState) {
      this.state = newState;
    }
  }

  setLean(amount) {
    this._leanZ = Math.max(-0.32, Math.min(0.32, amount));
  }

  triggerNearMiss() {
    this._nearMissTimer = 0.45;
  }

  update(deltaTime) {
    this._time += deltaTime * 11;
    if (this._nearMissTimer > 0) {
      this._nearMissTimer -= deltaTime;
    }

    const blend = Math.min(1, deltaTime * 14);
    const lerp = (curr, target) => curr + (target - curr) * blend;

    let targetLeftLegX = 0;
    let targetRightLegX = 0;
    let targetLeftArmX = 0;
    let targetRightArmX = 0;
    let targetBodyRotX = 0.08;
    let targetBodyY = 0.72;
    let targetHeadRotY = 0;

    if (this.state === 'idle') {
      targetBodyRotX = 0.02;
      targetBodyY = 0.72 + Math.sin(this._time * 0.28) * 0.018;
      targetHeadRotY = Math.sin(this._time * 0.16) * 0.1;
      targetLeftArmX = Math.sin(this._time * 0.28) * 0.04;
      targetRightArmX = -Math.sin(this._time * 0.28) * 0.04;
    } else if (this.state === 'run') {
      const swing = Math.sin(this._time) * 0.68;
      targetLeftLegX = swing;
      targetRightLegX = -swing;
      targetLeftArmX = -swing * 0.9;
      targetRightArmX = swing * 0.9;
      targetBodyRotX = 0.1;
      targetBodyY = 0.72 + Math.abs(Math.cos(this._time)) * 0.07;
      targetHeadRotY = Math.sin(this._time * 0.45) * 0.07;
    } else if (this.state === 'jump') {
      targetLeftLegX = -0.45;
      targetRightLegX = 0.35;
      targetLeftArmX = -0.95;
      targetRightArmX = -0.95;
      targetBodyRotX = -0.06;
      targetBodyY = 0.75;
    } else if (this.state === 'slide') {
      targetLeftLegX = 0.35;
      targetRightLegX = -0.25;
      targetLeftArmX = -0.5;
      targetRightArmX = -0.5;
      targetBodyRotX = -0.82;
      targetBodyY = 0.44;
    } else if (this.state === 'fall') {
      targetLeftLegX = 0.2;
      targetRightLegX = -0.2;
      targetLeftArmX = -1.3;
      targetRightArmX = -1.3;
      targetBodyRotX = -1.35;
      targetBodyY = 0.3;
    }

    // Reação corporal de susto em quase colisão
    if (this._nearMissTimer > 0) {
      targetHeadRotY += Math.sin(this._time * 2.5) * 0.22;
      targetLeftArmX -= 0.35;
      targetRightArmX -= 0.35;
    }

    this.leftLegPivot.rotation.x = lerp(this.leftLegPivot.rotation.x, targetLeftLegX);
    this.rightLegPivot.rotation.x = lerp(this.rightLegPivot.rotation.x, targetRightLegX);
    this.leftArmPivot.rotation.x = lerp(this.leftArmPivot.rotation.x, targetLeftArmX);
    this.rightArmPivot.rotation.x = lerp(this.rightArmPivot.rotation.x, targetRightArmX);
    this.bodyPivot.rotation.x = lerp(this.bodyPivot.rotation.x, targetBodyRotX);
    this.bodyPivot.rotation.z = lerp(this.bodyPivot.rotation.z, -this._leanZ);
    this.bodyPivot.position.y = lerp(this.bodyPivot.position.y, targetBodyY);
    this.headPivot.rotation.y = lerp(this.headPivot.rotation.y, targetHeadRotY);
  }
}
