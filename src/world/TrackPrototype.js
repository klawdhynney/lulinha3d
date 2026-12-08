import { MeshBuilder, StandardMaterial, Color3, Vector3 } from '@babylonjs/core';

/**
 * Pista provisória de terra batida com 3 faixas para o protótipo inicial.
 */
export class TrackPrototype {
  constructor(scene) {
    this.scene = scene;
    this._buildTrack();
  }

  _buildTrack() {
    const groundMat = new StandardMaterial('groundMat', this.scene);
    groundMat.diffuseColor = new Color3(0.76, 0.52, 0.32); // Terra batida do Sertão
    groundMat.specularColor = Color3.Black();

    const ground = MeshBuilder.CreateBox(
      'trackBase',
      { width: 9, height: 0.4, depth: 80 },
      this.scene
    );
    ground.position = new Vector3(0, -0.2, 30);
    ground.material = groundMat;

    // Linhas sutis para visualizar as 3 pistas (esquerda: -2.2, centro: 0, direita: +2.2)
    const lineMat = new StandardMaterial('laneLineMat', this.scene);
    lineMat.diffuseColor = new Color3(0.62, 0.4, 0.23);
    lineMat.specularColor = Color3.Black();

    [-1.1, 1.1].forEach((xPos, index) => {
      const line = MeshBuilder.CreateBox(
        `laneDivider_${index}`,
        { width: 0.08, height: 0.02, depth: 80 },
        this.scene
      );
      line.position = new Vector3(xPos, 0.01, 30);
      line.material = lineMat;
    });
  }
}

