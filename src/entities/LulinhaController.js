/**
 * Controla a movimentação do Lulinha nas 3 pistas (-2.2, 0, +2.2),
 * além de pulo com gravidade e deslize temporizado.
 */
export class LulinhaController {
  constructor(lulinha) {
    this.lulinha = lulinha;

    this.laneIndex = 0; // -1 (esquerda), 0 (centro), +1 (direita)
    this.laneWidth = 2.2;
    this._currentX = 0;

    this._y = 0;
    this._velocityY = 0;
    this._gravity = -32;
    this._jumpForce = 12.5;
    this._isGrounded = true;

    this._slideTimer = 0;
    this._slideDuration = 0.65;
  }

  moveLeft() {
    if (this.laneIndex > -1) {
      this.laneIndex -= 1;
    }
  }

  moveRight() {
    if (this.laneIndex < 1) {
      this.laneIndex += 1;
    }
  }

  jump() {
    if (this._isGrounded) {
      this._velocityY = this._jumpForce;
      this._isGrounded = false;
      this._slideTimer = 0;
      this.lulinha.setState('jump');
    }
  }

  slide() {
    if (!this._isGrounded) {
      // Queda rápida se deslizar no ar
      this._velocityY = Math.min(this._velocityY, -18);
    }
    this._slideTimer = this._slideDuration;
    this.lulinha.setState('slide');
  }

  resetPosition() {
    this.laneIndex = 0;
    this._currentX = 0;
    this._y = 0;
    this._velocityY = 0;
    this._isGrounded = true;
    this._slideTimer = 0;
    this.lulinha.root.position.x = 0;
    this.lulinha.root.position.y = 0;
    this.lulinha.setState('run');
  }

  update(deltaTime) {
    // Troca suave de faixa com inclinação corporal proporcional
    const targetX = this.laneIndex * this.laneWidth;
    const diffX = targetX - this._currentX;
    const lerpFactor = Math.min(1, deltaTime * 14);
    this._currentX += diffX * lerpFactor;
    this.lulinha.root.position.x = this._currentX;
    this.lulinha.setLean(diffX * 0.16);

    // Física vertical do pulo
    if (!this._isGrounded) {
      this._velocityY += this._gravity * deltaTime;
      this._y += this._velocityY * deltaTime;

      if (this._y <= 0) {
        this._y = 0;
        this._velocityY = 0;
        this._isGrounded = true;
        if (this._slideTimer <= 0) {
          this.lulinha.setState('run');
        }
      }
    }
    this.lulinha.root.position.y = this._y;

    // Temporizador do deslize
    if (this._slideTimer > 0) {
      this._slideTimer -= deltaTime;
      if (this._slideTimer <= 0 && this._isGrounded) {
        this.lulinha.setState('run');
      }
    }
  }
}

