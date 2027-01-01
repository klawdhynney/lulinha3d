import { Vector3 } from '@babylonjs/core/Maths/math.vector.pure.js';

/**
 * Câmera de acompanhamento inteligente para tela vertical (retrato):
 * - Usa o centro do corpo do Lulinha como referência (nunca a cabeça/chapéu).
 * - Acompanha deslocamentos laterais (3 pistas) e verticais (pulo/deslize) com interpolação suave.
 * - Adapta o FOV automaticamente à proporção da tela + sensação de velocidade / turbo.
 * - Camera shake baseado em trauma (decai em tempo real, respeitando prefers-reduced-motion).
 */
export class FollowCamera {
  constructor(camera, engine) {
    this.camera = camera;
    this.engine = engine;

    this._currentPos = new Vector3(0, 3.6, -7.8);
    this._currentTarget = new Vector3(0, 1.1, 7.5);
    this._desiredPos = new Vector3(0, 3.6, -7.8);
    this._desiredTarget = new Vector3(0, 1.1, 7.5);
    this._finalPos = new Vector3(0, 3.6, -7.8);
    this._finalTarget = new Vector3(0, 1.1, 7.5);

    this._trauma = 0;
    this._shakeTime = 0;
    this._shakeStrength = 1.0;
    this._fovPulse = 0;
    this._speedFovOffset = 0;
    this._tunnelOffsetY = 0;
    this._reducedMotion = Boolean(
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  addTrauma(amount) {
    const scale = (this._reducedMotion ? 0.25 : 1.0) * this._shakeStrength;
    this._trauma = Math.min(1, this._trauma + Math.max(0, amount) * scale);
  }

  setShakeStrength(strength = 1.0) {
    this._shakeStrength = Math.max(0, Math.min(1, Number(strength) || 0));
  }

  triggerFovPulse(amount = 0.055) {
    const scale = this._reducedMotion ? 0.2 : 1.0;
    this._fovPulse = Math.min(0.11, Math.max(this._fovPulse, amount * scale));
  }

  setSpeedState(worldSpeed = 16, isTurbo = false) {
    if (this._reducedMotion) {
      this._speedFovOffset = 0;
      return;
    }
    const speedNorm = Math.max(0, Math.min(1, (worldSpeed - 16) / 18));
    this._speedFovOffset = speedNorm * 0.068 + (isTurbo ? 0.062 : 0);
  }

  resetEffects() {
    this._trauma = 0;
    this._fovPulse = 0;
    this._speedFovOffset = 0;
    this._tunnelOffsetY = 0;
    this.camera.upVector?.set(0, 1, 0);
  }

  _updateAdaptiveFov(deltaTime, inViewer) {
    const w = this.engine.getRenderWidth() || 1;
    const h = this.engine.getRenderHeight() || 1;
    const aspect = w / h;

    // Em telas muito estreitas (ex: 9:20), abre levemente o FOV; em widescreen/desktop mantém Lulinha destacado
    const baseFov = aspect < 0.55 ? 0.96 : aspect < 0.7 ? 0.88 : aspect > 1.25 ? 0.78 : 0.82;
    const extraFov = inViewer ? 0 : this._speedFovOffset + this._fovPulse;
    const targetFov = baseFov + extraFov;
    const lerpFov = 1 - Math.exp(-deltaTime * 7.5);
    this.camera.fov += (targetFov - this.camera.fov) * lerpFov;
  }

  update(deltaTime, lulinha, inViewer = false, realDeltaTime = deltaTime, camContext = null) {
    const realDt = Math.max(0, Math.min(0.05, realDeltaTime));
    if (this._fovPulse > 0) {
      this._fovPulse = Math.max(0, this._fovPulse - realDt * 0.14);
    }
    if (this._trauma > 0) {
      this._trauma = Math.max(0, this._trauma - realDt * 1.65);
      this._shakeTime += realDt;
    }

    this._updateAdaptiveFov(realDt, inViewer);

    const lerpPos = 1 - Math.exp(-deltaTime * 8.5);
    const lerpTarget = 1 - Math.exp(-deltaTime * 10.5);

    if (inViewer) {
      // Home 3D: Pedrinho centralizado embaixo na estrada, com os bichinhos e o sertão atrás
      this._desiredPos.set(0, 2.25, -4.6);
      this._desiredTarget.set(0, 1.15, 7.5);
      Vector3.LerpToRef(this._currentPos, this._desiredPos, lerpPos, this._currentPos);
      Vector3.LerpToRef(this._currentTarget, this._desiredTarget, lerpTarget, this._currentTarget);
      this.camera.position.copyFrom(this._currentPos);
      this.camera.upVector?.set(0, 1, 0);
      this.camera.setTarget(this._currentTarget);
      return;
    }

    const playerX = lulinha.root.position.x;
    const playerY = lulinha.root.position.y;
    const isSliding = lulinha.state === 'slide';
    const inTunnel = Boolean(camContext?.inTunnel);
    const slopePitch = Number(camContext?.slopePitch) || 0;

    // Em túneis rochosos, desce a altura da câmera mais rápido e limita a elevação durante saltos/montaria
    const targetTunnelOff = inTunnel ? -1.15 : 0;
    this._tunnelOffsetY += (targetTunnelOff - this._tunnelOffsetY) * (1 - Math.exp(-deltaTime * 10.0));

    // Ponto central do corpo (mais baixo no deslize, acompanhando suavemente o relevo)
    const bodyCenterY = playerY + (isSliding ? 0.65 : 0.95);
    let desiredCamY = 3.5 + playerY * 0.45 + this._tunnelOffsetY;
    if (inTunnel || this._tunnelOffsetY < -0.1) {
      const groundY = Number(camContext?.groundY) || 0;
      desiredCamY = Math.min(desiredCamY, groundY + 3.05);
    }

    this._desiredPos.set(
      playerX * 0.58,
      desiredCamY,
      -7.8
    );

    this._desiredTarget.set(
      playerX * 0.42,
      bodyCenterY + 0.15 + slopePitch * 1.15 + this._tunnelOffsetY * 0.25,
      7.5
    );

    Vector3.LerpToRef(this._currentPos, this._desiredPos, lerpPos, this._currentPos);
    Vector3.LerpToRef(this._currentTarget, this._desiredTarget, lerpTarget, this._currentTarget);

    this._finalPos.copyFrom(this._currentPos);
    this._finalTarget.copyFrom(this._currentTarget);

    if (this._trauma > 0.001) {
      const shake = this._trauma * this._trauma;
      const sx = Math.sin(this._shakeTime * 37.0) * 0.42 * shake;
      const sy = Math.sin(this._shakeTime * 29.0 + 1.4) * 0.30 * shake;
      const tx = Math.sin(this._shakeTime * 31.0 + 2.2) * 0.24 * shake;
      const ty = Math.sin(this._shakeTime * 23.0 + 0.7) * 0.18 * shake;
      const roll = Math.sin(this._shakeTime * 23.0 + 0.5) * 0.032 * shake;
      this._finalPos.x += sx;
      this._finalPos.y += sy;
      this._finalTarget.x += tx;
      this._finalTarget.y += ty;
      this.camera.upVector?.set(Math.sin(roll), Math.cos(roll), 0);
    } else {
      this.camera.upVector?.set(0, 1, 0);
    }

    this.camera.position.copyFrom(this._finalPos);
    this.camera.setTarget(this._finalTarget);
  }
}

