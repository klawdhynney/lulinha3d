import {
  TransformNode,
  SceneLoader,
  Vector3,
  AnimationPropertiesOverride,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { Lulinha } from './Lulinha.js';

/**
 * Carregador universal do modelo 3D oficial do Lulinha (/models/lulinha.glb).
 * - Normaliza automaticamente altura (~1.80m) e apoia os pés em Y = 0,
 *   permitindo plugar qualquer GLB oficial gerado via Image-to-3D + Blender/Mixamo.
 * - Mapeia automaticamente animações (Blender NLA ou Mixamo) com blending suave.
 * - Controla MorphTargets faciais e inclinação corporal nas pistas.
 */
export class LulinhaGLB {
  constructor(scene) {
    this.scene = scene;
    this.glbUrl = '/models/lulinha.glb';

    this.root = new TransformNode('lulinhaRoot', scene);
    this.root.position = new Vector3(0, 0, 0);

    this.state = 'idle';
    this._leanZ = 0;
    this._nearMissTimer = 0;
    this._loaded = false;
    this._animations = new Map();
    this._currentAnim = null;
    this._morphTargets = [];
    this._visualRoot = null;
    this._fallback = null;

    if (!this.scene.animationPropertiesOverride) {
      this.scene.animationPropertiesOverride = new AnimationPropertiesOverride();
      this.scene.animationPropertiesOverride.enableBlending = true;
      this.scene.animationPropertiesOverride.blendingSpeed = 0.16;
    }

    this._loadModel();
  }

  async _loadModel() {
    try {
      const result = await SceneLoader.ImportMeshAsync('', '/models/', 'lulinha.glb', this.scene);
      const gltfRoot = result.meshes[0];
      gltfRoot.parent = this.root;
      this._visualRoot = gltfRoot;

      // Auto-normaliza altura (~1.82m) e apoia a base dos pés exatamente em y = 0
      const bounds = gltfRoot.getHierarchyBoundingVectors(true);
      const rawHeight = Math.max(0.01, bounds.max.y - bounds.min.y);
      const factor = 1.82 / rawHeight;
      gltfRoot.scaling.scaleInPlace(factor);

      const scaledBounds = gltfRoot.getHierarchyBoundingVectors(true);
      const centerX = (scaledBounds.min.x + scaledBounds.max.x) * 0.5;
      const centerZ = (scaledBounds.min.z + scaledBounds.max.z) * 0.5;
      gltfRoot.position.x -= centerX;
      gltfRoot.position.z -= centerZ;
      gltfRoot.position.y -= scaledBounds.min.y;

      for (const group of result.animationGroups) {
        group.stop();
        this._animations.set(group.name.toLowerCase(), group);
      }

      for (const mesh of result.meshes) {
        if (mesh.morphTargetManager) {
          for (let i = 0; i < mesh.morphTargetManager.numTargets; i++) {
            this._morphTargets.push(mesh.morphTargetManager.getTarget(i));
          }
        }
      }

      this._loaded = true;
      this._playAnimationForState(this.state);
    } catch (err) {
      console.warn('Falha ao carregar lulinha.glb, usando fallback:', err);
      this._fallback = new Lulinha(this.scene);
      this._fallback.root.parent = this.root;
    }
  }

  _findAnimation(stateName) {
    const aliases = {
      idle: ['idle', 'standing', 'breathing'],
      run: ['run', 'running', 'sprint', 'jog'],
      jump: ['jump', 'jumping'],
      slide: ['slide', 'sliding', 'roll', 'crouch'],
      fall: ['fall', 'falling', 'stumble', 'hit'],
      celebrate: ['celebrate', 'victory', 'cheer', 'dance'],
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

  _playAnimationForState(stateName) {
    if (!this._loaded) return;
    const next = this._findAnimation((stateName || 'run').toLowerCase());
    if (!next || next === this._currentAnim) return;

    if (this._currentAnim) {
      this._currentAnim.stop();
    }
    const key = (stateName || '').toLowerCase();
    const loop = key === 'run' || key === 'idle' || key === 'celebrate';
    next.start(loop, 1.0, next.from, next.to, false);
    this._currentAnim = next;
  }

  setState(newState) {
    if (this.state !== newState) {
      this.state = newState;
      if (this._fallback) {
        this._fallback.setState(newState);
      } else {
        this._playAnimationForState(newState);
      }
    }
  }

  setLean(amount) {
    this._leanZ = Math.max(-0.32, Math.min(0.32, amount));
    if (this._fallback) {
      this._fallback.setLean(amount);
    }
  }

  triggerNearMiss() {
    this._nearMissTimer = 0.5;
    if (this._fallback) {
      this._fallback.triggerNearMiss();
    }
  }

  update(deltaTime) {
    if (this._fallback) {
      this._fallback.update(deltaTime);
      return;
    }

    if (this._nearMissTimer > 0) {
      this._nearMissTimer -= deltaTime;
    }

    if (this._visualRoot) {
      const blend = Math.min(1, deltaTime * 12);
      this._visualRoot.rotation.z += (-this._leanZ - this._visualRoot.rotation.z) * blend;
    }

    for (const target of this._morphTargets) {
      const name = (target.name || '').toLowerCase();
      if (name.includes('surprise')) {
        target.influence = this._nearMissTimer > 0 ? 1.0 : 0.0;
      } else if (name.includes('smile')) {
        target.influence = this.state === 'celebrate' || this.state === 'idle' ? 0.85 : 0.35;
      }
    }
  }
}
