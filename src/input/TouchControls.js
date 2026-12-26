/**
 * Configuração centralizada de sensibilidade e janela de reconhecimento de gestos.
 * Todos os limites de tempo (ms) e distância (px CSS) ficam reunidos aqui.
 */
export const GESTURE_CONFIG = {
  dragHoldMs: 185,
  swipeMinDistPx: 28,
  swipeMaxDurationMs: 250,
  swipeMinVelocityPxPerMs: 0.16,
  holdMoveTolerancePx: 10,
  dragSensitivity: 1.0,
  dragFollowRate: 36,
};

/**
 * Sistema unificado de controles multitoque baseado em Pointer Events (Android Chrome, iPhone Safari e Desktop).
 * - Máquina de estados por ponteiro (`pointerId`): `PENDING` -> `SWIPE` | `DRAG` | `TAP`.
 * - Prioriza swipes rápidos mesmo quando o toque começa sobre o Pedrinho.
 * - Exige breve janela de espera (`dragHoldMs`) sobre o Pedrinho para ativar o arraste contínuo.
 * - Suporta múltiplos dedos simultâneos sem conflito entre gestos e sem duplicar Touch/Mouse events.
 */
export class TouchControls {
  constructor(targetElement, callbacks, options = {}) {
    this.target = targetElement;
    this.callbacks = callbacks || {};
    this.config = { ...GESTURE_CONFIG, ...(options.gestureConfig || {}) };
    this.enabled = true;

    this._pointers = new Map();
    this._dragPointerId = null;
    this._lastCompletedGesture = null;

    this._bindEvents();
  }

  _isUiTarget(target) {
    return Boolean(target && target.closest && target.closest('button, a, input, select, textarea, .card, .glass-card, .dev-test-bar'));
  }

  _now() {
    return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  }

  _clearHoldTimer(entry) {
    if (entry && entry.holdTimer !== null && entry.holdTimer !== undefined) {
      clearTimeout(entry.holdTimer);
      entry.holdTimer = null;
    }
  }

  _emitDebug() {
    if (typeof this.callbacks.onPointersDebug !== 'function') return;
    const now = this._now();
    const list = [];
    for (const p of this._pointers.values()) {
      list.push({
        id: p.pointerId,
        mode: p.mode,
        startX: p.startX,
        startY: p.startY,
        x: p.lastX,
        y: p.lastY,
        elapsedMs: Math.max(0, Math.round(now - p.startTime)),
        distancePx: Math.round(p.distancePx),
        velocityPxPerMs: Number(p.velocityPxPerMs.toFixed(2)),
        type: p.pointerType,
      });
    }
    if (this._lastCompletedGesture && now - this._lastCompletedGesture.endedAt > 1400) {
      this._lastCompletedGesture = null;
    }
    this.callbacks.onPointersDebug(list, this._dragPointerId, this._lastCompletedGesture);
  }

  _promoteToDrag(entry) {
    if (!entry || entry.mode !== 'PENDING' || !this.enabled) return false;
    if (!entry.startedOnPlayer || this._dragPointerId !== null) return false;

    const dx = entry.lastX - entry.startX;
    const dy = entry.lastY - entry.startY;
    const dist = Math.hypot(dx, dy);
    // Se já percorreu distância de swipe dentro da janela rápida, não converte em arraste
    if (dist >= this.config.swipeMinDistPx) return false;

    this._clearHoldTimer(entry);
    entry.mode = 'DRAG';
    entry.elapsedMs = Math.max(0, this._now() - entry.startTime);
    this._dragPointerId = entry.pointerId;
    this.callbacks.onDragStart?.(entry.lastX, entry.lastY, entry.grabOffsetX);
    if (dist > 0) {
      this.callbacks.onDragMove?.(entry.lastX, entry.lastY, entry.grabOffsetX, this.config.dragSensitivity);
    }
    this._emitDebug();
    return true;
  }

  _dispatchSwipe(entry, dx, dy) {
    if (!entry || entry.mode !== 'PENDING') return false;
    this._clearHoldTimer(entry);
    entry.mode = 'SWIPE';
    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx > 0) this.callbacks.onRight?.();
      else this.callbacks.onLeft?.();
    } else if (dy < 0) {
      this.callbacks.onJump?.();
    } else {
      this.callbacks.onSlide?.();
    }
    return true;
  }

  _releasePointer(pointerId, isCancel = false) {
    const entry = this._pointers.get(pointerId);
    if (!entry) return;
    this._clearHoldTimer(entry);
    this._pointers.delete(pointerId);

    if (entry.mode === 'DRAG' && this._dragPointerId === pointerId) {
      this._dragPointerId = null;
      this.callbacks.onDragEnd?.(isCancel);
    }

    this._lastCompletedGesture = {
      id: entry.pointerId,
      mode: entry.mode,
      startX: entry.startX,
      startY: entry.startY,
      x: entry.lastX,
      y: entry.lastY,
      elapsedMs: Math.max(0, Math.round(this._now() - entry.startTime)),
      distancePx: Math.round(entry.distancePx),
      velocityPxPerMs: Number(entry.velocityPxPerMs.toFixed(2)),
      endedAt: this._now(),
    };
    this._emitDebug();
  }

  clearAllPointers() {
    for (const entry of this._pointers.values()) {
      this._clearHoldTimer(entry);
    }
    const hadDrag = this._dragPointerId !== null;
    this._pointers.clear();
    this._dragPointerId = null;
    if (hadDrag) {
      this.callbacks.onDragEnd?.(true);
    }
    this._emitDebug();
  }

  _bindEvents() {
    this._onPointerDown = (e) => {
      if (!this.enabled || this._isUiTarget(e.target)) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      // Impede scroll/zoom/seleção acidental no canvas durante o jogo
      if (e.cancelable) e.preventDefault();

      const now = this._now();
      let startedOnPlayer = false;
      let grabOffsetX = 0;
      if (this._dragPointerId === null && typeof this.callbacks.onHitTestPlayer === 'function') {
        const hit = this.callbacks.onHitTestPlayer(e.clientX, e.clientY);
        if (hit && hit.hit) {
          startedOnPlayer = true;
          grabOffsetX = Number(hit.grabOffsetX) || 0;
        }
      }

      const entry = {
        pointerId: e.pointerId,
        pointerType: e.pointerType || 'touch',
        mode: 'PENDING',
        startedOnPlayer,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        startTime: now,
        lastTime: now,
        distancePx: 0,
        velocityPxPerMs: 0,
        grabOffsetX,
        holdTimer: null,
      };

      if (startedOnPlayer && this._dragPointerId === null) {
        entry.holdTimer = setTimeout(() => {
          const current = this._pointers.get(entry.pointerId);
          if (current) {
            this._promoteToDrag(current);
          }
        }, this.config.dragHoldMs);
      }

      this._pointers.set(e.pointerId, entry);

      try {
        this.target.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignora se o ponteiro sintético não suportar capture
      }
      this._emitDebug();
    };

    this._onPointerMove = (e) => {
      const entry = this._pointers.get(e.pointerId);
      if (!entry) return;
      if (!this.enabled) {
        this._releasePointer(e.pointerId, true);
        return;
      }

      if (e.cancelable) e.preventDefault();

      const now = this._now();
      const dx = e.clientX - entry.startX;
      const dy = e.clientY - entry.startY;
      const dist = Math.hypot(dx, dy);
      const elapsedMs = Math.max(1, now - entry.startTime);

      entry.lastX = e.clientX;
      entry.lastY = e.clientY;
      entry.lastTime = now;
      entry.distancePx = dist;
      entry.velocityPxPerMs = dist / elapsedMs;

      if (entry.mode === 'DRAG' && this._dragPointerId === e.pointerId) {
        this.callbacks.onDragMove?.(e.clientX, e.clientY, entry.grabOffsetX, this.config.dragSensitivity);
        this._emitDebug();
        return;
      }

      if (entry.mode === 'PENDING') {
        const isFastEnough =
          elapsedMs <= this.config.swipeMaxDurationMs ||
          entry.velocityPxPerMs >= this.config.swipeMinVelocityPxPerMs;

        // Prioridade total para swipe rápido (inclusive se iniciou sobre o Pedrinho)
        if (dist >= this.config.swipeMinDistPx && isFastEnough) {
          this._dispatchSwipe(entry, dx, dy);
          this._emitDebug();
          return;
        }

        // Se já passou a janela de espera sobre o Pedrinho sem virar swipe, habilita o arraste
        if (entry.startedOnPlayer && elapsedMs >= this.config.dragHoldMs) {
          this._promoteToDrag(entry);
          return;
        }
      }

      this._emitDebug();
    };

    this._onPointerUp = (e) => {
      const entry = this._pointers.get(e.pointerId);
      if (!entry) return;

      const now = this._now();
      const dx = e.clientX - entry.startX;
      const dy = e.clientY - entry.startY;
      const dist = Math.hypot(dx, dy);
      const elapsedMs = Math.max(1, now - entry.startTime);

      entry.lastX = e.clientX;
      entry.lastY = e.clientY;
      entry.distancePx = dist;
      entry.velocityPxPerMs = dist / elapsedMs;

      if (this.enabled && entry.mode === 'PENDING') {
        if (dist >= this.config.swipeMinDistPx) {
          this._dispatchSwipe(entry, dx, dy);
        } else {
          entry.mode = 'TAP';
        }
      }

      try {
        if (this.target.hasPointerCapture?.(e.pointerId)) {
          this.target.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignora
      }
      this._releasePointer(e.pointerId, e.type === 'pointercancel');
    };

    this._onBlurOrHide = () => {
      if (document.hidden || !document.hasFocus?.()) {
        this.clearAllPointers();
      }
    };

    this._onKeyDown = (e) => {
      if (!this.enabled || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
          e.preventDefault();
          this.callbacks.onLeft?.();
          break;
        case 'ArrowRight':
        case 'KeyD':
          e.preventDefault();
          this.callbacks.onRight?.();
          break;
        case 'ArrowUp':
        case 'KeyW':
        case 'Space':
          e.preventDefault();
          this.callbacks.onJump?.();
          break;
        case 'ArrowDown':
        case 'KeyS':
          e.preventDefault();
          this.callbacks.onSlide?.();
          break;
        case 'Digit1':
        case 'Numpad1':
          e.preventDefault();
          this.callbacks.onUseItem?.('shield');
          break;
        case 'Digit2':
        case 'Numpad2':
          e.preventDefault();
          this.callbacks.onUseItem?.('milk');
          break;
        case 'Digit3':
        case 'Numpad3':
          e.preventDefault();
          this.callbacks.onUseItem?.('mount');
          break;
        case 'Digit4':
        case 'Numpad4':
          e.preventDefault();
          this.callbacks.onUseItem?.('dende');
          break;
        case 'Digit5':
        case 'Numpad5':
          e.preventDefault();
          this.callbacks.onUseItem?.('doubleJump');
          break;
        case 'Digit6':
        case 'Numpad6':
          e.preventDefault();
          this.callbacks.onUseItem?.('dog');
          break;
      }
    };

    this.target.addEventListener('pointerdown', this._onPointerDown, { passive: false });
    window.addEventListener('pointermove', this._onPointerMove, { passive: false });
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    window.addEventListener('blur', this._onBlurOrHide);
    document.addEventListener('visibilitychange', this._onBlurOrHide);
    window.addEventListener('keydown', this._onKeyDown);
  }

  getActivePointerCount() {
    return this._pointers.size;
  }

  getPointerState(pointerId) {
    return this._pointers.get(pointerId)?.mode || null;
  }

  isDragging() {
    return this._dragPointerId !== null;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.clearAllPointers();
    }
  }

  dispose() {
    this.clearAllPointers();
    this.target.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    window.removeEventListener('blur', this._onBlurOrHide);
    document.removeEventListener('visibilitychange', this._onBlurOrHide);
    window.removeEventListener('keydown', this._onKeyDown);
  }
}
