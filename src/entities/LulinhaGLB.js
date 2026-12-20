import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder.pure.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.pure.js';
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector.pure.js';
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
  constructor(scene) {
    this.scene = scene;
    this.glbUrl = './models/lulinha.glb';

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
    this._pitchX = 0;
    this._turnY = 0;
    this._headTime = 0;
    this._runSpeed = 16;
    this._loaded = false;
    this._isPaused = false;
    this._animations = new Map();
    this._currentAnim = null;
    this._morphMap = new Map();
    this._morphValues = new Map();
    this._visualRoot = null;
    this._baseScaleX = 1;
    this._baseScaleY = 1;
    this._baseScaleZ = 1;
    this._headNode = null;
    this._headAdditiveQuat = Quaternion.Identity();
    this._fallback = null;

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

    // Aplica micro-movimentos aditivos de cabeça após o AnimationGroup sem conflitar com o rig GLB
    // Só aplica enquanto a animação estiver rodando para evitar acúmulo de rotação ao fim de clipes não-loop
    this._afterAnimObserver = this.scene.onAfterAnimationsObservable.add(() => {
      if (!this._headNode || !this._headNode.rotationQuaternion || this._isPaused) return;
      if (!this._currentAnim || !this._currentAnim.isPlaying) return;
      this._headNode.rotationQuaternion.multiplyInPlace(this._headAdditiveQuat);
    });

    this.ready = this._loadModel();
    this._createContactShadow();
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
      const result = await ImportMeshAsync('lulinha.glb', this.scene, { rootUrl: './models/' });
      const gltfRoot = result.meshes[0];
      gltfRoot.parent = this._motionPivot;
      this._visualRoot = gltfRoot;

      const bounds = gltfRoot.getHierarchyBoundingVectors(true);
      const rawHeight = Math.max(0.01, bounds.max.y - bounds.min.y);
      const factor = 1.82 / rawHeight;
      gltfRoot.scaling.scaleInPlace(factor);
      this._baseScaleX = gltfRoot.scaling.x;
      this._baseScaleY = gltfRoot.scaling.y;
      this._baseScaleZ = gltfRoot.scaling.z;

      const scaledBounds = gltfRoot.getHierarchyBoundingVectors(true);
      const centerX = (scaledBounds.min.x + scaledBounds.max.x) * 0.5;
      const centerZ = (scaledBounds.min.z + scaledBounds.max.z) * 0.5;
      gltfRoot.position.x -= centerX;
      gltfRoot.position.z -= centerZ;
      gltfRoot.position.y -= scaledBounds.min.y;

      for (const node of result.transformNodes || []) {
        if ((node.name || '').toLowerCase() === 'head') {
          this._headNode = node;
          break;
        }
      }

      for (const group of result.animationGroups) {
        group.stop();
        const isFastAction = /jump|slide/i.test(group.name || '');
        for (const ta of group.targetedAnimations) {
          if (ta.animation) {
            ta.animation.enableBlending = true;
            ta.animation.blendingSpeed = isFastAction ? 0.30 : 0.24;
          }
        }
        this._animations.set(group.name.toLowerCase(), group);
      }

      for (const mesh of result.meshes) {
        mesh.isPickable = false;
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

      this._loaded = true;
      this._playAnimationForState(this.state, true);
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
      return 1.50 + Math.min(0.85, ((this._runSpeed - 16) / 18) * 0.85);
    }
    if (key === 'jump') return 1.35;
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
    this._isPaused = false;
    next.start(loop, speedRatio, next.from, next.to, false);
    this._currentAnim = next;
  }

  setPaused(paused) {
    const nextPaused = Boolean(paused);
    if (this._isPaused === nextPaused) return;
    this._isPaused = nextPaused;
    if (!this._currentAnim) return;
    if (nextPaused) {
      this._currentAnim.pause();
    } else if (this._currentAnim.isPaused) {
      this._currentAnim.restart();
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

  triggerJumpImpulse() {
    this._squashY = 1.09;
    this._squashXZ = 0.95;
  }

  triggerLandImpact(impactStrength = 1.0) {
    const k = Math.max(0.5, Math.min(1.4, impactStrength));
    this._squashY = 1 - 0.13 * k;
    this._squashXZ = 1 + 0.08 * k;
  }

  triggerSlideEntry() {
    this._squashY = 0.91;
    this._squashXZ = 1.06;
  }

  resetExpressionState() {
    this._nearMissTimer = 0;
    this._celebrateTimer = 0;
    this._celebrateIntensity = 0;
    this._dangerLevel = 0;
    this._verticalVel = 0;
    this._squashY = 1;
    this._squashXZ = 1;
    this._pitchX = 0;
    this._turnY = 0;
    this._headAdditiveQuat.set(0, 0, 0, 1);
    if (this._motionPivot) {
      this._motionPivot.rotation.setAll(0);
      this._motionPivot.scaling.setAll(1);
    }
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
    if (this._nearMissTimer > 0) {
      this._nearMissTimer = Math.max(0, this._nearMissTimer - deltaTime);
    }
    if (this._celebrateTimer > 0) {
      this._celebrateTimer = Math.max(0, this._celebrateTimer - deltaTime);
      if (this._celebrateTimer === 0) {
        this._celebrateIntensity = 0;
      }
    }

    // Sensação de peso no salto/pouso (squash & stretch suave retornando à escala oficial 1.0)
    const squashLerp = 1 - Math.exp(-deltaTime * 13);
    this._squashY += (1 - this._squashY) * squashLerp;
    this._squashXZ += (1 - this._squashXZ) * squashLerp;

    if (this._motionPivot) {
      const blend = 1 - Math.exp(-deltaTime * 14);
      const nearMissRoll = this._nearMissTimer > 0 ? Math.sin((this._nearMissTimer / 0.52) * Math.PI) * this._nearMissDir * 0.10 : 0;
      const targetRoll = -this._leanZ + nearMissRoll;
      this._motionPivot.rotation.z += (targetRoll - this._motionPivot.rotation.z) * blend;

      // Leve inclinação dinâmica para frente na corrida, peso no ar e deslize fluido
      const speedNorm = Math.max(0, Math.min(1, (this._runSpeed - 16) / 18));
      let targetPitch = 0;
      if (this.state === 'run') {
        targetPitch = 0.035 + speedNorm * 0.065;
      } else if (this.state === 'jump') {
        targetPitch = Math.max(-0.14, Math.min(0.14, -this._verticalVel * 0.011));
      } else if (this.state === 'slide') {
        targetPitch = -0.05;
      }
      this._pitchX += (targetPitch - this._pitchX) * (1 - Math.exp(-deltaTime * 11));
      this._motionPivot.rotation.x = this._pitchX;

      // Giro corporal sutil na troca de pista
      const targetTurnY = this.state === 'run' || this.state === 'jump' || this.state === 'slide'
        ? this._leanZ * 0.42
        : 0;
      this._turnY += (targetTurnY - this._turnY) * blend;
      this._motionPivot.rotation.y = this._turnY;

      this._motionPivot.scaling.set(
        this._squashXZ,
        this._squashY,
        this._squashXZ
      );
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
      headYaw = Math.max(-0.26, Math.min(0.26, this._leanZ * 0.55 + nearGlance + Math.sin(this._headTime * 2.1) * 0.03));
      headPitch = celebrateNod + (this._dangerLevel > 0.2 ? -0.05 * this._dangerLevel : 0);
      headRoll = -this._leanZ * 0.25;
    }
    Quaternion.FromEulerAnglesToRef(headPitch, headYaw, headRoll, this._headAdditiveQuat);

    if (this._shadowMesh && this._shadowMat) {
      const hScale = Math.max(0.45, 1.0 - this.root.position.y * 0.28);
      const slideStretch = this.state === 'slide' ? 1.42 : 1.0;
      this._shadowMesh.position.x = this.root.position.x;
      this._shadowMesh.position.z = this.root.position.z;
      this._shadowMesh.scaling.set(hScale, hScale * slideStretch, 1);
      this._shadowMat.alpha = Math.max(0.28, 1.0 - this.root.position.y * 0.34);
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
