/**
 * Captura gestos de toque (swipe) em smartphones Android/iPhone e mouse/teclado no PC.
 * Usa TouchEvent (com preventDefault) + PointerEvent para máxima compatibilidade mobile.
 */
export class TouchControls {
  constructor(targetElement, callbacks) {
    this.target = targetElement;
    this.callbacks = callbacks; // { onLeft, onRight, onJump, onSlide }
    this.enabled = true;

    this._startX = 0;
    this._startY = 0;
    this._tracking = false;
    this._minSwipeDistance = 16; // px para resposta rápida no celular

    this._bindEvents();
  }

  _isUiTarget(target) {
    return Boolean(target && target.closest && target.closest('button, a, input, .card, .glass-card'));
  }

  _handleStart(x, y) {
    if (!this.enabled) return;
    this._tracking = true;
    this._startX = x;
    this._startY = y;
  }

  _handleMove(x, y) {
    if (!this.enabled || !this._tracking) return;

    const dx = x - this._startX;
    const dy = y - this._startY;

    if (Math.abs(dx) < this._minSwipeDistance && Math.abs(dy) < this._minSwipeDistance) {
      return;
    }

    this._tracking = false;

    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx > 0) {
        this.callbacks.onRight?.();
      } else {
        this.callbacks.onLeft?.();
      }
    } else {
      if (dy < 0) {
        this.callbacks.onJump?.();
      } else {
        this.callbacks.onSlide?.();
      }
    }
  }

  _bindEvents() {
    // TouchEvents nativos garantem funcionamento no Safari (iPhone) e Chrome (Android)
    this._onTouchStart = (e) => {
      if (!this.enabled || e.touches.length === 0 || this._isUiTarget(e.target)) return;
      e.preventDefault();
      this._handleStart(e.touches[0].clientX, e.touches[0].clientY);
    };

    this._onTouchMove = (e) => {
      if (!this.enabled || e.touches.length === 0) return;
      if (!this._tracking) return;
      e.preventDefault();
      this._handleMove(e.touches[0].clientX, e.touches[0].clientY);
    };

    this._onTouchEnd = (e) => {
      if (this._tracking && e.changedTouches.length > 0) {
        this._handleMove(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
      }
      this._tracking = false;
    };

    // PointerEvents para mouse no computador
    this._onPointerDown = (e) => {
      if (e.pointerType === 'touch' || this._isUiTarget(e.target)) return;
      this._handleStart(e.clientX, e.clientY);
    };

    this._onPointerMove = (e) => {
      if (e.pointerType === 'touch') return;
      this._handleMove(e.clientX, e.clientY);
    };

    this._onPointerUp = (e) => {
      if (e.pointerType === 'touch') return;
      this._handleMove(e.clientX, e.clientY);
      this._tracking = false;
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

    this.target.addEventListener('touchstart', this._onTouchStart, { passive: false });
    this.target.addEventListener('touchmove', this._onTouchMove, { passive: false });
    this.target.addEventListener('touchend', this._onTouchEnd, { passive: true });
    this.target.addEventListener('touchcancel', this._onTouchEnd, { passive: true });

    this.target.addEventListener('pointerdown', this._onPointerDown);
    this.target.addEventListener('pointermove', this._onPointerMove);
    this.target.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('keydown', this._onKeyDown);
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) {
      this._tracking = false;
    }
  }

  dispose() {
    this.target.removeEventListener('touchstart', this._onTouchStart);
    this.target.removeEventListener('touchmove', this._onTouchMove);
    this.target.removeEventListener('touchend', this._onTouchEnd);
    this.target.removeEventListener('touchcancel', this._onTouchEnd);

    this.target.removeEventListener('pointerdown', this._onPointerDown);
    this.target.removeEventListener('pointermove', this._onPointerMove);
    this.target.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('keydown', this._onKeyDown);
  }
}
