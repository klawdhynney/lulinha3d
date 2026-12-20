/**
 * Controla a movimentação ágil do Lulinha nas 3 trilhas (-2.2, 0, +2.2),
 * com pulo calibrado (incluindo jump buffer), fast-fall e escorregão baixo.
 */
export class LulinhaController {
  constructor(lulinha) {
    this.lulinha = lulinha;

    this.laneIndex = 0; // -1 (esquerda), 0 (centro), +1 (direita)
    this.laneWidth = 2.2;
    this._currentX = 0;

    this._y = 0;
    this._velocityY = 0;
    this._gravity = -36;
    this._jumpForce = 11.6;
    this._isGrounded = true;

    this._slideTimer = 0;
    this._slideDuration = 0.68;
    this._jumpBufferTimer = 0;
    this._slideBufferTimer = 0;
    this._pendingAirSlide = false;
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

  _executeJump() {
    this._velocityY = this._jumpForce;
    this._isGrounded = false;
    this._slideTimer = 0;
    this._slideBufferTimer = 0;
    this._pendingAirSlide = false;
    this._jumpBufferTimer = 0;
    this.lulinha.setState('jump', true);
    this.lulinha.triggerJumpImpulse?.();
  }

  _executeSlide() {
    this._slideTimer = this._slideDuration;
    this._slideBufferTimer = 0;
    this._pendingAirSlide = false;
    this._jumpBufferTimer = 0;
    this.lulinha.setState('slide', true);
    this.lulinha.triggerSlideEntry?.();
  }

  jump() {
    if (this._isGrounded) {
      this._executeJump();
      return true;
    }
    // Jump buffer (130ms): se o jogador apertar pular logo antes do pouso, dispara automaticamente ao tocar o chão
    this._jumpBufferTimer = 0.13;
    this._pendingAirSlide = false;
    return false;
  }

  slide() {
    if (!this._isGrounded) {
      // Queda rápida direta para o escorregão no pouso (sem consumir timer nem tocar som de terra no ar)
      this._velocityY = Math.min(this._velocityY, -21);
      this._pendingAirSlide = true;
      this._jumpBufferTimer = 0;
      return false;
    }
    // Evita spam infinito de slide no chão; permite re-engatilhar via buffer nos instantes finais
    if (this._slideTimer > 0.16) {
      this._slideBufferTimer = 0.16;
      return false;
    }
    this._executeSlide();
    return true;
  }

  resetPosition() {
    this.laneIndex = 0;
    this._currentX = 0;
    this._y = 0;
    this._velocityY = 0;
    this._isGrounded = true;
    this._slideTimer = 0;
    this._jumpBufferTimer = 0;
    this._slideBufferTimer = 0;
    this._pendingAirSlide = false;
    this.lulinha.root.position.x = 0;
    this.lulinha.root.position.y = 0;
    this.lulinha.resetExpressionState?.();
    this.lulinha.setState('run');
  }

  update(deltaTime, callbacks = null) {
    const onLand = typeof callbacks === 'function' ? callbacks : callbacks?.onLand;
    const onJump = typeof callbacks === 'object' ? callbacks?.onJump : null;
    const onSlide = typeof callbacks === 'object' ? callbacks?.onSlide : null;

    if (this._jumpBufferTimer > 0) {
      this._jumpBufferTimer = Math.max(0, this._jumpBufferTimer - deltaTime);
    }
    if (this._slideBufferTimer > 0) {
      this._slideBufferTimer = Math.max(0, this._slideBufferTimer - deltaTime);
    }

    // Troca responsiva de faixa com inclinação corporal fluida (independente de FPS)
    const targetX = this.laneIndex * this.laneWidth;
    const diffX = targetX - this._currentX;
    const lerpFactor = 1 - Math.exp(-deltaTime * 16);
    this._currentX += diffX * lerpFactor;
    this.lulinha.root.position.x = this._currentX;
    this.lulinha.setLean(diffX * 0.16);

    // Física vertical do pulo (mantendo gravidade e altura calibradas)
    if (!this._isGrounded) {
      const prevVy = this._velocityY;
      this._velocityY += this._gravity * deltaTime;
      this._y += this._velocityY * deltaTime;
      this.lulinha.setVerticalVelocity?.(this._velocityY);

      if (this._y <= 0) {
        this._y = 0;
        this._velocityY = 0;
        this._isGrounded = true;
        this.lulinha.setVerticalVelocity?.(0);
        this.lulinha.triggerLandImpact?.(Math.min(1.35, Math.abs(prevVy) / 14));
        onLand?.(this._currentX);

        if (this._pendingAirSlide) {
          this._executeSlide();
          onSlide?.();
        } else if (this._jumpBufferTimer > 0) {
          this._executeJump();
          onJump?.();
        } else if (this._slideTimer <= 0) {
          this.lulinha.setState('run');
        }
      }
    } else {
      this.lulinha.setVerticalVelocity?.(0);
    }
    this.lulinha.root.position.y = this._y;

    // Temporizador do escorregão
    if (this._slideTimer > 0) {
      this._slideTimer -= deltaTime;
      if (this._slideTimer <= 0 && this._isGrounded) {
        if (this._slideBufferTimer > 0) {
          this._executeSlide();
          onSlide?.();
        } else {
          this.lulinha.setState('run');
        }
      }
    }
  }
}
