/**
 * Sistema unificado de controles multitoque baseado em Pointer Events (Android Chrome, iPhone Safari e Desktop).
 * - Gerencia múltiplos ponteiros simultaneamente por `pointerId` sem duplicar eventos Touch/Mouse.
 * - Toque iniciado sobre o modelo 3D do Pedrinho associa aquele `pointerId` ao arraste direto horizontal.
 * - Outros dedos simultâneos podem executar swipes (pular, deslizar, trocar faixa) ou tocar botões do HUD sem interromper o arraste.
 */
export class TouchControls {
  constructor(targetElement, callbacks) {
    this.target = targetElement;
    this.callbacks = callbacks || {};
    this.enabled = true;

    this._minSwipeDistance = 18;
    this._pointers = new Map();
    this._dragPointerId = null;
    this._dragGrabOffsetX = 0;

    this._bindEvents();
  }

  _isUiTarget(target) {
    return Boolean(target && target.closest && target.closest('button, a, input, select, textarea, .card, .glass-card, .dev-test-bar'));
  }

  _emitDebug() {
    if (typeof this.callbacks.onPointersDebug !== 'function') return;
    const list = [];
    for (const p of this._pointers.values()) {
      list.push({
        id: p.pointerId,
        mode: p.mode,
        x: p.lastX,
        y: p.lastY,
        type: p.pointerType,
      });
    }
    this.callbacks.onPointersDebug(list, this._dragPointerId);
  }

  _releasePointer(pointerId, isCancel = false) {
    const entry = this._pointers.get(pointerId);
    if (!entry) return;
    this._pointers.delete(pointerId);
    if (this._dragPointerId === pointerId) {
      this._dragPointerId = null;
      this.callbacks.onDragEnd?.(isCancel);
    }
    this._emitDebug();
  }

  clearAllPointers() {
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

      // Verifica se o toque começou sobre o Pedrinho 3D e se nenhum outro dedo já está arrastando
      let isDrag = false;
      let grabOffsetX = 0;
      if (this._dragPointerId === null && typeof this.callbacks.onHitTestPlayer === 'function') {
        const hit = this.callbacks.onHitTestPlayer(e.clientX, e.clientY);
        if (hit && hit.hit) {
          isDrag = true;
          grabOffsetX = Number(hit.grabOffsetX) || 0;
          this._dragPointerId = e.pointerId;
        }
      }

      this._pointers.set(e.pointerId, {
        pointerId: e.pointerId,
        pointerType: e.pointerType || 'touch',
        mode: isDrag ? 'drag' : 'swipe',
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        swiped: false,
        grabOffsetX,
      });

      if (isDrag) {
        this.callbacks.onDragStart?.(e.clientX, e.clientY, grabOffsetX);
      }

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
      entry.lastX = e.clientX;
      entry.lastY = e.clientY;

      if (entry.mode === 'drag' && this._dragPointerId === e.pointerId) {
        this.callbacks.onDragMove?.(e.clientX, e.clientY, entry.grabOffsetX);
        this._emitDebug();
        return;
      }

      if (entry.mode === 'swipe' && !entry.swiped) {
        const dx = e.clientX - entry.startX;
        const dy = e.clientY - entry.startY;
        if (Math.abs(dx) < this._minSwipeDistance && Math.abs(dy) < this._minSwipeDistance) {
          this._emitDebug();
          return;
        }
        entry.swiped = true;
        if (Math.abs(dx) > Math.abs(dy)) {
          if (dx > 0) {
            this.callbacks.onRight?.();
          } else {
            this.callbacks.onLeft?.();
          }
        } else if (dy < 0) {
          this.callbacks.onJump?.();
        } else {
          this.callbacks.onSlide?.();
        }
      }
      this._emitDebug();
    };

    this._onPointerUp = (e) => {
      const entry = this._pointers.get(e.pointerId);
      if (!entry) return;
      if (this.enabled && entry.mode === 'swipe' && !entry.swiped) {
        const dx = e.clientX - entry.startX;
        const dy = e.clientY - entry.startY;
        if (Math.abs(dx) >= this._minSwipeDistance || Math.abs(dy) >= this._minSwipeDistance) {
          entry.swiped = true;
          if (Math.abs(dx) > Math.abs(dy)) {
            if (dx > 0) this.callbacks.onRight?.();
            else this.callbacks.onLeft?.();
          } else if (dy < 0) {
            this.callbacks.onJump?.();
          } else {
            this.callbacks.onSlide?.();
          }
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
