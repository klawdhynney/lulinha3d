import { TransformNode, MeshBuilder, StandardMaterial, Color3, Vector3 } from '@babylonjs/core';

/**
 * Personagem provisório do Lulinha mantendo a identidade visual oficial:
 * chapéu branco, camisa vermelha, calça azul e tênis brancos.
 */
export class LulinhaPrototype {
  constructor(scene) {
    this.scene = scene;
    this.root = new TransformNode('lulinhaRoot', scene);
    this.root.position = new Vector3(0, 0, 0);
    this._time = 0;

    this._buildCharacter();
  }

  _createMat(name, r, g, b) {
    const mat = new StandardMaterial(name, this.scene);
    mat.diffuseColor = new Color3(r, g, b);
    mat.specularColor = new Color3(0.1, 0.1, 0.1);
    return mat;
  }

  _buildCharacter() {
    const skinMat = this._createMat('skinMat', 0.85, 0.64, 0.48);
    const hatMat = this._createMat('hatMat', 0.96, 0.96, 0.96);      // Chapéu branco
    const shirtMat = this._createMat('shirtMat', 0.85, 0.14, 0.14);  // Camisa vermelha
    const pantsMat = this._createMat('pantsMat', 0.14, 0.35, 0.78);  // Calça azul
    const shoeMat = this._createMat('shoeMat', 0.97, 0.97, 0.97);    // Tênis brancos

    // Pernas (calça azul) e tênis brancos
    this.leftLeg = MeshBuilder.CreateBox('leftLeg', { width: 0.28, height: 0.65, depth: 0.28 }, this.scene);
    this.leftLeg.position = new Vector3(-0.18, 0.45, 0);
    this.leftLeg.material = pantsMat;
    this.leftLeg.parent = this.root;

    const leftShoe = MeshBuilder.CreateBox('leftShoe', { width: 0.3, height: 0.16, depth: 0.4 }, this.scene);
    leftShoe.position = new Vector3(0, -0.36, 0.05);
    leftShoe.material = shoeMat;
    leftShoe.parent = this.leftLeg;

    this.rightLeg = MeshBuilder.CreateBox('rightLeg', { width: 0.28, height: 0.65, depth: 0.28 }, this.scene);
    this.rightLeg.position = new Vector3(0.18, 0.45, 0);
    this.rightLeg.material = pantsMat;
    this.rightLeg.parent = this.root;

    const rightShoe = MeshBuilder.CreateBox('rightShoe', { width: 0.3, height: 0.16, depth: 0.4 }, this.scene);
    rightShoe.position = new Vector3(0, -0.36, 0.05);
    rightShoe.material = shoeMat;
    rightShoe.parent = this.rightLeg;

    // Tronco (camisa vermelha)
    const torso = MeshBuilder.CreateBox('torso', { width: 0.68, height: 0.78, depth: 0.38 }, this.scene);
    torso.position = new Vector3(0, 1.15, 0);
    torso.material = shirtMat;
    torso.parent = this.root;

    // Cabeça
    const head = MeshBuilder.CreateSphere('head', { diameter: 0.52 }, this.scene);
    head.position = new Vector3(0, 1.82, 0);
    head.material = skinMat;
    head.parent = this.root;

    // Chapéu branco (aba + copa)
    const hatBrim = MeshBuilder.CreateCylinder('hatBrim', { diameter: 0.92, height: 0.06 }, this.scene);
    hatBrim.position = new Vector3(0, 2.02, 0);
    hatBrim.material = hatMat;
    hatBrim.parent = this.root;

    const hatCrown = MeshBuilder.CreateCylinder('hatCrown', { diameterTop: 0.44, diameterBottom: 0.54, height: 0.26 }, this.scene);
    hatCrown.position = new Vector3(0, 2.15, 0);
    hatCrown.material = hatMat;
    hatCrown.parent = this.root;
  }

  update(deltaTime) {
    this._time += deltaTime * 10;
    // Animação simples de corrida no lugar para validar o protótipo
    this.leftLeg.rotation.x = Math.sin(this._time) * 0.5;
    this.rightLeg.rotation.x = -Math.sin(this._time) * 0.5;
    this.root.position.y = Math.abs(Math.cos(this._time)) * 0.06;
  }
}

