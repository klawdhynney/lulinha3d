import {
  TransformNode,
  MeshBuilder,
  StandardMaterial,
  Color3,
  Vector3,
} from '@babylonjs/core';

/**
 * Gerencia obstáculos (caixotes e barreiras) e moedas coletáveis com Object Pooling.
 * Verifica colisões por faixa, distância Z e altura (pulo/deslize) sem alocar memória em runtime.
 */
export class ObstacleManager {
  constructor(scene) {
    this.scene = scene;
    this.lanes = [-2.2, 0, 2.2];
    this.obstacles = [];
    this.coins = [];

    this._spawnTimer = 0;
    this._spawnInterval = 1.35; // segundos entre ondas

    this._materials = this._createMaterials();
    this._createPools();
  }

  _createMaterials() {
    const makeMat = (name, r, g, b, emissive = 0) => {
      const mat = new StandardMaterial(name, this.scene);
      mat.diffuseColor = new Color3(r, g, b);
      mat.specularColor = Color3.Black();
      if (emissive > 0) {
        mat.emissiveColor = new Color3(r * emissive, g * emissive, b * emissive);
      }
      return mat;
    };

    return {
      crate: makeMat('obsCrate', 0.58, 0.36, 0.16),
      crateTrim: makeMat('obsCrateTrim', 0.42, 0.24, 0.1),
      barrierRed: makeMat('obsBarrierRed', 0.86, 0.16, 0.14),
      barrierWhite: makeMat('obsBarrierWhite', 0.95, 0.95, 0.95),
      coin: makeMat('collectCoin', 0.98, 0.78, 0.12, 0.25),
    };
  }

  _createPools() {
    // Pool de 6 obstáculos (3 caixotes baixos + 3 barreiras altas)
    for (let i = 0; i < 6; i++) {
      const type = i % 2 === 0 ? 'crate' : 'barrier';
      const mesh = type === 'crate' ? this._buildCrate(i) : this._buildBarrier(i);
      mesh.setEnabled(false);
      this.obstacles.push({ node: mesh, type, active: false, nearMissed: false });
    }

    // Pool de 10 moedas
    for (let i = 0; i < 10; i++) {
      const coin = MeshBuilder.CreateCylinder(
        `coin_${i}`,
        { diameter: 0.75, height: 0.14, tessellation: 14 },
        this.scene
      );
      coin.material = this._materials.coin;
      coin.rotation.x = Math.PI / 2;
      coin.setEnabled(false);
      this.coins.push({ node: coin, active: false });
    }
  }

  _buildCrate(index) {
    const root = new TransformNode(`crateRoot_${index}`, this.scene);
    const box = MeshBuilder.CreateBox(
      `crateBox_${index}`,
      { width: 1.5, height: 1.1, depth: 1.5 },
      this.scene
    );
    box.material = this._materials.crate;
    box.parent = root;
    box.position = new Vector3(0, 0.55, 0);

    const trim = MeshBuilder.CreateBox(
      `crateTrim_${index}`,
      { width: 1.56, height: 0.2, depth: 1.56 },
      this.scene
    );
    trim.material = this._materials.crateTrim;
    trim.parent = root;
    trim.position = new Vector3(0, 0.55, 0);

    return root;
  }

  _buildBarrier(index) {
    const root = new TransformNode(`barrierRoot_${index}`, this.scene);

    // Postes laterais
    [-0.8, 0.8].forEach((x, idx) => {
      const post = MeshBuilder.CreateBox(
        `barrierPost_${index}_${idx}`,
        { width: 0.16, height: 2.1, depth: 0.16 },
        this.scene
      );
      post.material = this._materials.crateTrim;
      post.parent = root;
      post.position = new Vector3(x, 1.05, 0);
    });

    // Travessa alta (permite deslizar por baixo)
    const bar = MeshBuilder.CreateBox(
      `barrierBar_${index}`,
      { width: 1.85, height: 0.5, depth: 0.22 },
      this.scene
    );
    bar.material = this._materials.barrierRed;
    bar.parent = root;
    bar.position = new Vector3(0, 1.65, 0);

    const stripe = MeshBuilder.CreateBox(
      `barrierStripe_${index}`,
      { width: 0.6, height: 0.52, depth: 0.24 },
      this.scene
    );
    stripe.material = this._materials.barrierWhite;
    stripe.parent = root;
    stripe.position = new Vector3(0, 1.65, 0);

    return root;
  }

  _spawnWave() {
    const laneIdx = Math.floor(Math.random() * this.lanes.length);
    const laneX = this.lanes[laneIdx];

    const freeObs = this.obstacles.find((o) => !o.active);
    if (freeObs) {
      freeObs.active = true;
      freeObs.node.position = new Vector3(laneX, 0, 95);
      freeObs.node.setEnabled(true);
    }

    // Coloca uma moeda em outra faixa livre
    const coinLaneIdx = (laneIdx + 1 + Math.floor(Math.random() * 2)) % this.lanes.length;
    const freeCoin = this.coins.find((c) => !c.active);
    if (freeCoin) {
      freeCoin.active = true;
      freeCoin.node.position = new Vector3(this.lanes[coinLaneIdx], 0.85, 95);
      freeCoin.node.setEnabled(true);
    }
  }

  reset() {
    this._spawnTimer = 0;
    for (const obs of this.obstacles) {
      obs.active = false;
      obs.nearMissed = false;
      obs.node.setEnabled(false);
    }
    for (const coin of this.coins) {
      coin.active = false;
      coin.node.setEnabled(false);
    }
  }

  update(deltaTime, speed, lulinha, onCoinCollected, onCollision, onNearMiss) {
    this._spawnTimer += deltaTime;
    if (this._spawnTimer >= this._spawnInterval) {
      this._spawnTimer = 0;
      this._spawnWave();
    }

    const moveZ = speed * deltaTime;
    const playerX = lulinha.root.position.x;
    const playerY = lulinha.root.position.y;
    const isSliding = lulinha.state === 'slide';

    for (const obs of this.obstacles) {
      if (!obs.active) continue;
      obs.node.position.z -= moveZ;

      const dz = Math.abs(obs.node.position.z);
      const dx = Math.abs(obs.node.position.x - playerX);

      // Verifica colisão próxima ao Lulinha (z = 0)
      if (dz < 0.85 && dx < 0.9) {
        if (obs.type === 'crate' && playerY < 0.95) {
          onCollision?.();
        } else if (obs.type === 'barrier' && !isSliding && playerY < 1.8) {
          onCollision?.();
        }
      } else if (!obs.nearMissed && dz < 1.2 && dx >= 0.9 && dx < 2.35) {
        obs.nearMissed = true;
        onNearMiss?.();
      }

      if (obs.node.position.z < -10) {
        obs.active = false;
        obs.nearMissed = false;
        obs.node.setEnabled(false);
      }
    }

    for (const coin of this.coins) {
      if (!coin.active) continue;
      coin.node.position.z -= moveZ;
      coin.node.rotation.z += deltaTime * 4;

      if (Math.abs(coin.node.position.z) < 0.9 && Math.abs(coin.node.position.x - playerX) < 1.0) {
        coin.active = false;
        coin.node.setEnabled(false);
        onCoinCollected?.();
      } else if (coin.node.position.z < -10) {
        coin.active = false;
        coin.node.setEnabled(false);
      }
    }
  }
}

