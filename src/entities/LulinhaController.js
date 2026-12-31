import { GESTURE_CONFIG } from '../input/TouchControls.js';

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
    this._prevX = 0;
    this._isDragging = false;
    this._customTargetX = null;

    this._y = 0;
    this._prevY = 0;
    this._groundY = 0;
    this._velocityY = 0;
    this._gravity = -36;
    this._jumpForce = 11.6;
    this._isGrounded = true;

    this._slideTimer = 0;
    this._slideDuration = 0.68;
    this._airJumpsUsed = 0;
    this._maxAirJumps = 0;
    this._jumpBufferTimer = 0;
    this._jumpBufferMult = 1.0;
    this._coyoteTimer = 0;
    this._coyoteWindow = 0.11;
    this._slideBufferTimer = 0;
    this._pendingAirSlide = false;
    this._mounted = false;
  }

  setMounted(mounted) {
    const next = Boolean(mounted);
    if (this._mounted === next) return;
    this._mounted = next;
    if (next) {
      // Ao montar, cancela eventual escorregão no chão para o Lulinha sentar direito na sela
      this._slideTimer = 0;
      this._slideBufferTimer = 0;
      this._pendingAirSlide = false;
      if (this._isGrounded) {
        this.lulinha.setState('run');
      }
    }
  }

  setDoubleJumpEnabled(enabled) {
    this._maxAirJumps = enabled ? 1 : 0;
  }

  moveLeft() {
    this._isDragging = false;
    this._customTargetX = null;
    if (this.laneIndex > -1) {
      this.laneIndex -= 1;
    }
  }

  moveRight() {
    this._isDragging = false;
    this._customTargetX = null;
    if (this.laneIndex < 1) {
      this.laneIndex += 1;
    }
  }

  setDragTargetX(worldX) {
    const maxOffset = this.laneWidth + 0.15;
    const clamped = Math.max(-maxOffset, Math.min(maxOffset, Number(worldX) || 0));
    this._isDragging = true;
    this._customTargetX = clamped;
    this.laneIndex = Math.max(-1, Math.min(1, Math.round(clamped / this.laneWidth)));
  }

  endDrag() {
    if (!this._isDragging) return;
    this._isDragging = false;
    // Permanece na posição alcançada ao soltar o dedo até novo arraste ou swipe de faixa
    this._customTargetX = Math.max(-this.laneWidth, Math.min(this.laneWidth, this._currentX));
    this.laneIndex = Math.max(-1, Math.min(1, Math.round(this._customTargetX / this.laneWidth)));
  }

  _executeJump(forceMultiplier = 1.0) {
    const mult = this._mounted ? Math.max(1.24, forceMultiplier) : forceMultiplier;
    this._velocityY = this._jumpForce * mult;
    this._isGrounded = false;
    this._slideTimer = 0;
    this._slideBufferTimer = 0;
    this._pendingAirSlide = false;
    this._jumpBufferTimer = 0;
    this._jumpBufferMult = 1.0;
    this._coyoteTimer = 0;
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

  jump(forceMultiplier = 1.0) {
    if (this._isGrounded || this._coyoteTimer > 0) {
      this._airJumpsUsed = 0;
      this._executeJump(forceMultiplier);
      return true;
    }
    // Pulo duplo no ar (permite saltar por cima da vaca, burro, mandacaru, porteira e qualquer obstáculo!)
    if (this._airJumpsUsed < this._maxAirJumps) {
      this._airJumpsUsed += 1;
      this._executeJump(Math.max(1.04, forceMultiplier));
      return true;
    }
    // Jump buffer (150ms): se o jogador apertar pular logo antes do pouso, dispara automaticamente ao tocar o chão
    this._jumpBufferTimer = 0.15;
    this._jumpBufferMult = Math.max(this._jumpBufferMult, forceMultiplier);
    this._pendingAirSlide = false;
    return false;
  }

  slide() {
    if (this._mounted) {
      // Enquanto montado, deslizar para baixo apenas acelera a descida do salto sem deitar dentro da sela
      if (!this._isGrounded) {
        this._velocityY = Math.min(this._velocityY, -25);
      }
      return false;
    }
    if (!this._isGrounded) {
      // Queda rápida direta para o escorregão no pouso (sem consumir timer nem tocar som de terra no ar)
      this._velocityY = Math.min(this._velocityY, -26);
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

  getHeightAboveGround() {
    return Math.max(0, this._y - this._groundY);
  }

  resetPosition(groundY = 0) {
    this.laneIndex = 0;
    this._currentX = 0;
    this._prevX = 0;
    this._isDragging = false;
    this._customTargetX = null;
    this._groundY = groundY;
    this._y = groundY;
    this._prevY = groundY;
    this._velocityY = 0;
    this._isGrounded = true;
    this._slideTimer = 0;
    this._airJumpsUsed = 0;
    this._jumpBufferTimer = 0;
    this._jumpBufferMult = 1.0;
    this._coyoteTimer = 0;
    this._slideBufferTimer = 0;
    this._pendingAirSlide = false;
    this._mounted = false;
    this.lulinha.root.position.x = 0;
    this.lulinha.root.position.y = groundY;
    this.lulinha.resetExpressionState?.();
    this.lulinha.setState('run');
  }

  update(deltaTime, callbacks = null, groundY = 0) {
    const onLand = typeof callbacks === 'function' ? callbacks : callbacks?.onLand;
    const onJump = typeof callbacks === 'object' ? callbacks?.onJump : null;
    const onSlide = typeof callbacks === 'object' ? callbacks?.onSlide : null;
    this._groundY = groundY;
    this._prevX = this._currentX;
    this._prevY = this._y;

    if (this._jumpBufferTimer > 0) {
      this._jumpBufferTimer = Math.max(0, this._jumpBufferTimer - deltaTime);
    }
    if (this._coyoteTimer > 0) {
      this._coyoteTimer = Math.max(0, this._coyoteTimer - deltaTime);
    }
    if (this._slideBufferTimer > 0) {
      this._slideBufferTimer = Math.max(0, this._slideBufferTimer - deltaTime);
    }

    // Troca responsiva de faixa ou arraste contínuo direto com inclinação corporal fluida
    const targetX = this._customTargetX !== null ? this._customTargetX : this.laneIndex * this.laneWidth;
    const diffX = targetX - this._currentX;
    const followRate = this._isDragging ? GESTURE_CONFIG.dragFollowRate : 22;
    const lerpFactor = 1 - Math.exp(-deltaTime * followRate);
    this._currentX += diffX * lerpFactor;
    this.lulinha.root.position.x = this._currentX;
    this.lulinha.setLean(diffX * 0.16);

    // Física vertical do pulo (acompanha subidas, descidas, pinguelas e relevo contínuo)
    if (!this._isGrounded) {
      const prevVy = this._velocityY;
      this._velocityY += this._gravity * deltaTime;
      this._y += this._velocityY * deltaTime;
      this.lulinha.setVerticalVelocity?.(this._velocityY);

      if (this._y <= this._groundY) {
        this._y = this._groundY;
        this._velocityY = 0;
        this._isGrounded = true;
        this._airJumpsUsed = 0;
        this.lulinha.setVerticalVelocity?.(0);
        const impactStrength = Math.min(1.35, Math.abs(prevVy) / 14);
        this.lulinha.triggerLandImpact?.(impactStrength);
        onLand?.(this._currentX, impactStrength);

        if (this._pendingAirSlide) {
          this._executeSlide();
          onSlide?.();
        } else if (this._jumpBufferTimer > 0) {
          const mult = this._jumpBufferMult;
          this._executeJump(mult);
          onJump?.();
        } else if (this._slideTimer <= 0) {
          this.lulinha.setState('run');
        }
      }
    } else {
      // Se o terreno cair sob os pés (saída de ponte/pinguela/morro), ativa Coyote Time curto
      if (this._y - this._groundY > 0.12) {
        this._isGrounded = false;
        this._coyoteTimer = this._coyoteWindow;
      } else {
        this._y = this._groundY;
        this._coyoteTimer = 0;
        this.lulinha.setVerticalVelocity?.(0);
      }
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

  /**
   * Interpola apenas a posição visual do personagem entre o passo de física anterior e o atual.
   * Não altera `_currentX` nem `_y`, preservando determinismo da simulação.
   */
  applyVisualInterpolation(alpha = 1) {
    const t = Math.max(0, Math.min(1, Number(alpha) || 0));
    this.lulinha.root.position.x = this._prevX + (this._currentX - this._prevX) * t;
    this.lulinha.root.position.y = this._prevY + (this._y - this._prevY) * t;
  }
}
