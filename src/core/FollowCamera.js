import { Vector3 } from '@babylonjs/core/Maths/math.vector.pure.js';

/**
 * Câmera de acompanhamento inteligente para tela vertical (retrato).
 * - Usa o centro do corpo do Lulinha como referência (nunca a cabeça/chapéu).
 * - Acompanha deslocamentos laterais (3 pistas) e verticais (pulo/deslize) com interpolação suave.
 * - Adapta o FOV automaticamente à proporção da tela do smartphone.
 */
export class FollowCamera {
  constructor(camera, engine) {
    this.camera = camera;
    this.engine = engine;

    this._currentPos = new Vector3(0, 3.6, -7.8);
    this._currentTarget = new Vector3(0, 1.1, 7.5);
  }

  _updateAdaptiveFov() {
    const w = this.engine.getRenderWidth() || 1;
    const h = this.engine.getRenderHeight() || 1;
    const aspect = w / h;

    // Em telas muito estreitas (ex: 9:20), abre levemente o FOV; em widescreen/desktop mantém Lulinha destacado
    const targetFov = aspect < 0.55 ? 0.96 : aspect < 0.7 ? 0.88 : aspect > 1.25 ? 0.78 : 0.82;
    this.camera.fov += (targetFov - this.camera.fov) * 0.1;
  }

  update(deltaTime, lulinha, inViewer = false) {
    this._updateAdaptiveFov();

    const lerpPos = Math.min(1, deltaTime * 8);
    const lerpTarget = Math.min(1, deltaTime * 10);

    if (inViewer) {
      // No modo 360°, centraliza suavemente para exibir o Lulinha inteiro
      const viewerPos = new Vector3(0, 2.4, -5.8);
      const viewerTarget = new Vector3(0, 1.05, 0);
      this._currentPos = Vector3.Lerp(this._currentPos, viewerPos, lerpPos);
      this._currentTarget = Vector3.Lerp(this._currentTarget, viewerTarget, lerpTarget);
      this.camera.position.copyFrom(this._currentPos);
      this.camera.setTarget(this._currentTarget);
      return;
    }

    const playerX = lulinha.root.position.x;
    const playerY = lulinha.root.position.y;
    const isSliding = lulinha.state === 'slide';

    // Ponto central do corpo (mais baixo no deslize, sem aproximar a câmera)
    const bodyCenterY = playerY + (isSliding ? 0.65 : 0.95);

    const desiredPos = new Vector3(
      playerX * 0.58,
      3.5 + playerY * 0.45,
      -7.8
    );

    const desiredTarget = new Vector3(
      playerX * 0.42,
      bodyCenterY + 0.15,
      7.5
    );

    this._currentPos = Vector3.Lerp(this._currentPos, desiredPos, lerpPos);
    this._currentTarget = Vector3.Lerp(this._currentTarget, desiredTarget, lerpTarget);

    this.camera.position.copyFrom(this._currentPos);
    this.camera.setTarget(this._currentTarget);
  }
}

