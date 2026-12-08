import {
  TransformNode,
  MeshBuilder,
  StandardMaterial,
  Color3,
  Vector3,
} from '@babylonjs/core';

/**
 * Pista infinita do Sertão nordestino usando Object Pooling:
 * - Reutiliza um conjunto fixo de blocos (sem criar/destruir objetos em runtime).
 * - Inclui estrada de terra, cercas de madeira, cactos, vegetação e casinhas de vilarejo.
 */
export class SertaoWorld {
  constructor(scene) {
    this.scene = scene;
    this.segmentLength = 24;
    this.segmentCount = 6;
    this.startOffsetZ = -24; // Garante estrada contínua atrás e debaixo do personagem
    this.speed = 14; // m/s inicial
    this.segments = [];

    this._materials = this._createMaterials();
    this._createPool();
  }

  _createMaterials() {
    const makeMat = (name, r, g, b) => {
      const mat = new StandardMaterial(name, this.scene);
      mat.diffuseColor = new Color3(r, g, b);
      mat.specularColor = Color3.Black();
      return mat;
    };

    return {
      road: makeMat('sertaoRoad', 0.66, 0.42, 0.22), // Terra batida rica sem estourar
      sand: makeMat('sertaoSand', 0.76, 0.57, 0.34), // Areia quente do Sertão
      line: makeMat('sertaoLine', 0.52, 0.32, 0.16),
      wood: makeMat('sertaoWood', 0.45, 0.28, 0.14),
      cactus: makeMat('sertaoCactus', 0.24, 0.55, 0.22),
      bush: makeMat('sertaoBush', 0.46, 0.52, 0.2),
      roof: makeMat('sertaoRoof', 0.72, 0.28, 0.14),
      door: makeMat('sertaoDoor', 0.35, 0.2, 0.1),
      houseColors: [
        makeMat('houseYellow', 0.94, 0.76, 0.28),
        makeMat('houseBlue', 0.28, 0.58, 0.86),
        makeMat('houseWhite', 0.95, 0.93, 0.88),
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

    // Estrada de terra batida (3 pistas: -2.2, 0, +2.2)
    const road = MeshBuilder.CreateBox(
      `road_${index}`,
      { width: 9, height: 0.4, depth: this.segmentLength },
      this.scene
    );
    road.material = this._materials.road;
    road.parent = root;
    road.position = new Vector3(0, -0.2, this.segmentLength / 2);

    // Terreno lateral (Sertão)
    const sand = MeshBuilder.CreateBox(
      `sand_${index}`,
      { width: 42, height: 0.35, depth: this.segmentLength },
      this.scene
    );
    sand.material = this._materials.sand;
    sand.parent = root;
    sand.position = new Vector3(0, -0.24, this.segmentLength / 2);

    // Linhas sutis das 3 pistas
    [-1.1, 1.1].forEach((xPos, lIdx) => {
      const line = MeshBuilder.CreateBox(
        `line_${index}_${lIdx}`,
        { width: 0.08, height: 0.02, depth: this.segmentLength },
        this.scene
      );
      line.material = this._materials.line;
      line.parent = root;
      line.position = new Vector3(xPos, 0.01, this.segmentLength / 2);
    });

    // Cercas rústicas nas duas laterais
    [-4.7, 4.7].forEach((xPos, sideIdx) => {
      const railTop = MeshBuilder.CreateBox(
        `railTop_${index}_${sideIdx}`,
        { width: 0.12, height: 0.12, depth: this.segmentLength },
        this.scene
      );
      railTop.material = this._materials.wood;
      railTop.parent = root;
      railTop.position = new Vector3(xPos, 0.75, this.segmentLength / 2);

      for (let z = 2; z < this.segmentLength; z += 6) {
        const post = MeshBuilder.CreateBox(
          `post_${index}_${sideIdx}_${z}`,
          { width: 0.18, height: 1.0, depth: 0.18 },
          this.scene
        );
        post.material = this._materials.wood;
        post.parent = root;
        post.position = new Vector3(xPos, 0.45, z);
      }
    });

    // Cactos (mandacarus) e arbustos alternados
    const cactusSide = index % 2 === 0 ? -6.8 : 6.8;
    this._addCactus(root, `cactus_${index}`, cactusSide, 8);
    this._addBush(root, `bush_${index}`, -cactusSide * 0.95, 16);

    // Casinhas típicas de vilarejo nordestino
    const houseSide = index % 2 === 0 ? 9.5 : -9.5;
    this._addVillageHouse(root, index, houseSide, 12);

    return root;
  }

  _addCactus(parent, name, x, z) {
    const trunk = MeshBuilder.CreateCapsule(
      `${name}_trunk`,
      { radius: 0.32, height: 2.8, tessellation: 8 },
      this.scene
    );
    trunk.material = this._materials.cactus;
    trunk.parent = parent;
    trunk.position = new Vector3(x, 1.3, z);

    [-1, 1].forEach((dir, idx) => {
      const arm = MeshBuilder.CreateCapsule(
        `${name}_arm_${idx}`,
        { radius: 0.2, height: 1.1, tessellation: 8 },
        this.scene
      );
      arm.material = this._materials.cactus;
      arm.parent = trunk;
      arm.position = new Vector3(dir * 0.45, idx === 0 ? 0.3 : -0.1, 0);
      arm.rotation.z = dir * -0.4;
    });
  }

  _addBush(parent, name, x, z) {
    const bush = MeshBuilder.CreateSphere(
      name,
      { diameter: 1.4, segments: 6 },
      this.scene
    );
    bush.material = this._materials.bush;
    bush.parent = parent;
    bush.position = new Vector3(x, 0.35, z);
    bush.scaling = new Vector3(1.2, 0.7, 1.1);
  }

  _addVillageHouse(parent, index, x, z) {
    const houseColor = this._materials.houseColors[index % this._materials.houseColors.length];

    const walls = MeshBuilder.CreateBox(
      `houseWalls_${index}`,
      { width: 4.2, height: 2.8, depth: 4.5 },
      this.scene
    );
    walls.material = houseColor;
    walls.parent = parent;
    walls.position = new Vector3(x, 1.4, z);

    // Telhado inclinado
    const roof = MeshBuilder.CreateCylinder(
      `houseRoof_${index}`,
      { diameter: 5.8, height: 1.6, tessellation: 4 },
      this.scene
    );
    roof.material = this._materials.roof;
    roof.parent = walls;
    roof.position = new Vector3(0, 2.0, 0);
    roof.rotation.y = Math.PI / 4;

    // Portinha voltada para a estrada
    const door = MeshBuilder.CreateBox(
      `houseDoor_${index}`,
      { width: 0.9, height: 1.6, depth: 0.1 },
      this.scene
    );
    door.material = this._materials.door;
    door.parent = walls;
    door.position = new Vector3(x > 0 ? -2.12 : 2.12, -0.5, 0);
    door.rotation.y = Math.PI / 2;
  }

  update(deltaTime) {
    const moveZ = this.speed * deltaTime;
    let maxZ = -Infinity;

    for (const seg of this.segments) {
      seg.position.z -= moveZ;
      if (seg.position.z > maxZ) {
        maxZ = seg.position.z;
      }
    }

    // Recicla o segmento que saiu atrás da câmera para a frente da fila
    for (const seg of this.segments) {
      if (seg.position.z < this.startOffsetZ - this.segmentLength) {
        maxZ += this.segmentLength;
        seg.position.z = maxZ;
      }
    }
  }
}

