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

export const INPUT_STORAGE_KEY = 'pedrinho3d_input_bindings_v1';

/**
 * Mapa padrão de ações nomeadas para teclado e gamepad.
 * A lógica de jogo consome ações por intenção (`move_left`, `jump`, etc.), nunca teclas brutas.
 */
export const DEFAULT_INPUT_BINDINGS = {
  move_left: { keys: ['ArrowLeft', 'KeyA'], gamepadButtons: [14], stickAxis: { index: 0, dir: -1 } },
  move_right: { keys: ['ArrowRight', 'KeyD'], gamepadButtons: [15], stickAxis: { index: 0, dir: 1 } },
  jump: { keys: ['ArrowUp', 'KeyW', 'Space'], gamepadButtons: [0, 12], stickAxis: { index: 1, dir: -1 } },
  slide: { keys: ['ArrowDown', 'KeyS'], gamepadButtons: [1, 13], stickAxis: { index: 1, dir: 1 } },
  use_shield: { keys: ['Digit1', 'Numpad1'], gamepadButtons: [4], stickAxis: null },
  use_milk: { keys: ['Digit2', 'Numpad2'], gamepadButtons: [5], stickAxis: null },
  use_mount: { keys: ['Digit3', 'Numpad3'], gamepadButtons: [2], stickAxis: null },
  use_dende: { keys: ['Digit4', 'Numpad4'], gamepadButtons: [3], stickAxis: null },
  use_doubleJump: { keys: ['Digit5', 'Numpad5'], gamepadButtons: [], stickAxis: null },
  use_dog: { keys: ['Digit6', 'Numpad6'], gamepadButtons: [], stickAxis: null },
};

/**
 * Aplica zona morta radial (nunca por eixo isolado) e curva de resposta em analógicos.
 */
export function applyRadialDeadzone(rawX, rawY, deadzone = 0.24, curve = 1.2) {
  const x = Number(rawX) || 0;
  const y = Number(rawY) || 0;
  if (!(deadzone >= 0 && deadzone < 1 && curve > 0)) {
    return { x: 0, y: 0 };
  }
  const mag = Math.hypot(x, y);
  if (mag <= deadzone || mag < 1e-6) {
    return { x: 0, y: 0 };
  }
  const scaled = Math.min((mag - deadzone) / (1 - deadzone), 1);
  const curved = Math.pow(scaled, curve);
  return {
    x: (x / mag) * curved,
    y: (y / mag) * curved,
  };
}

/**
 * Buffer de comandos discretos em tempo de jogo (segundos).
 * Armazena pressões brevemente antecipadas e garante consumo único (one-shot).
 */
export class ActionBuffer {
  constructor(windowSec = 0.15) {
    this.windowSec = windowSec;
    this._pressedAt = new Map();
  }

  press(action, nowSec) {
    if (!action) return;
    this._pressedAt.set(action, nowSec);
  }

  consume(action, nowSec) {
    const ts = this._pressedAt.get(action);
    if (ts === undefined || nowSec - ts > this.windowSec) {
      this._pressedAt.delete(action);
      return false;
    }
    this._pressedAt.delete(action);
    return true;
  }

  clear() {
    this._pressedAt.clear();
  }
}

function cloneDefaultBindings() {
  const out = {};
  for (const [action, def] of Object.entries(DEFAULT_INPUT_BINDINGS)) {
    out[action] = {
      keys: [...def.keys],
      gamepadButtons: [...def.gamepadButtons],
      stickAxis: def.stickAxis ? { ...def.stickAxis } : null,
    };
  }
  return out;
}

/**
 * Sistema unificado de entrada (Touch multitoque + Teclado + Gamepad) baseado em ações nomeadas:
 * - Pointer Events com máquina de estados (`PENDING` -> `SWIPE` | `DRAG` | `TAP`).
 * - Ações nomeadas com remapeamento + detecção de conflitos e persistência em `localStorage`.
 * - Leitura de Gamepad com zona morta radial e detecção de borda (edge-triggered).
 * - Buffer de comandos para ações discretas e limpeza segura em pausa/perda de foco.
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

    this.analogDeadzone = options.analogDeadzone ?? 0.24;
    this.analogCurve = options.analogCurve ?? 1.2;
    this.actionBuffer = new ActionBuffer(options.actionBufferSec ?? 0.15);
    this._gameClock = 0;

    this._bindings = this._loadBindings();
    this._prevPadButtons = new Set();
    this._prevStickDirs = { x: 0, y: 0 };

    this._bindEvents();
  }

  _loadBindings() {
    const base = cloneDefaultBindings();
    try {
      if (typeof localStorage === 'undefined') return base;
      const raw = localStorage.getItem(INPUT_STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      for (const action of Object.keys(base)) {
        if (parsed[action]) {
          if (Array.isArray(parsed[action].keys)) {
            base[action].keys = parsed[action].keys.filter((k) => typeof k === 'string');
          }
          if (Array.isArray(parsed[action].gamepadButtons)) {
            base[action].gamepadButtons = parsed[action].gamepadButtons.filter((b) => Number.isInteger(b));
          }
        }
      }
    } catch {
      // Mantém bindings padrão se storage falhar
    }
    return base;
  }

  _saveBindings() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(INPUT_STORAGE_KEY, JSON.stringify(this._bindings));
      }
    } catch {
      // Ignora erro de quota/storage privado
    }
  }

  getBindings() {
    const copy = {};
    for (const [action, def] of Object.entries(this._bindings)) {
      copy[action] = {
        keys: [...def.keys],
        gamepadButtons: [...def.gamepadButtons],
        stickAxis: def.stickAxis ? { ...def.stickAxis } : null,
      };
    }
    return copy;
  }

  resetBindings() {
    this._bindings = cloneDefaultBindings();
    this._saveBindings();
    return this.getBindings();
  }

  /**
   * Remapeia uma tecla física (`e.code`) para uma ação nomeada.
   * Detecta conflitos em outras ações: se `swapOnConflict` for true, troca; caso contrário rejeita retornando `{ ok: false, conflictAction }`.
   */
  rebindKey(action, keyCode, { swapOnConflict = false } = {}) {
    if (!this._bindings[action] || typeof keyCode !== 'string' || !keyCode) {
      return { ok: false, reason: 'invalid_action_or_key' };
    }
    for (const [otherAction, def] of Object.entries(this._bindings)) {
      if (otherAction !== action && def.keys.includes(keyCode)) {
        if (!swapOnConflict) {
          return { ok: false, conflictAction: otherAction };
        }
        const prevKey = this._bindings[action].keys[0];
        def.keys = def.keys.filter((k) => k !== keyCode);
        if (prevKey && !def.keys.includes(prevKey)) {
          def.keys.unshift(prevKey);
        }
      }
    }
    const current = this._bindings[action].keys.filter((k) => k !== keyCode);
    this._bindings[action].keys = [keyCode, ...current.slice(1)];
    this._saveBindings();
    return { ok: true };
  }

  /**
   * Remapeia um botão de gamepad para uma ação nomeada com detecção de conflito.
   */
  rebindGamepadButton(action, buttonIndex, { swapOnConflict = false } = {}) {
    if (!this._bindings[action] || !Number.isInteger(buttonIndex) || buttonIndex < 0) {
      return { ok: false, reason: 'invalid_action_or_button' };
    }
    for (const [otherAction, def] of Object.entries(this._bindings)) {
      if (otherAction !== action && def.gamepadButtons.includes(buttonIndex)) {
        if (!swapOnConflict) {
          return { ok: false, conflictAction: otherAction };
        }
        const prevBtn = this._bindings[action].gamepadButtons[0];
        def.gamepadButtons = def.gamepadButtons.filter((b) => b !== buttonIndex);
        if (Number.isInteger(prevBtn) && !def.gamepadButtons.includes(prevBtn)) {
          def.gamepadButtons.unshift(prevBtn);
        }
      }
    }
    const current = this._bindings[action].gamepadButtons.filter((b) => b !== buttonIndex);
    this._bindings[action].gamepadButtons = [buttonIndex, ...current.slice(1)];
    this._saveBindings();
    return { ok: true };
  }

  _findActionByKey(code) {
    for (const [action, def] of Object.entries(this._bindings)) {
      if (def.keys.includes(code)) return action;
    }
    return null;
  }

  _findActionByGamepadButton(buttonIndex) {
    for (const [action, def] of Object.entries(this._bindings)) {
      if (def.gamepadButtons.includes(buttonIndex)) return action;
    }
    return null;
  }

  triggerAction(action) {
    if (!this.enabled || !action) return false;
    this.actionBuffer.press(action, this._gameClock);
    this.callbacks.onAction?.(action);

    switch (action) {
      case 'move_left':
        this.callbacks.onLeft?.();
        return true;
      case 'move_right':
        this.callbacks.onRight?.();
        return true;
      case 'jump':
        this.callbacks.onJump?.();
        return true;
      case 'slide':
        this.callbacks.onSlide?.();
        return true;
      case 'use_shield':
        this.callbacks.onUseItem?.('shield');
        return true;
      case 'use_milk':
        this.callbacks.onUseItem?.('milk');
        return true;
      case 'use_mount':
        this.callbacks.onUseItem?.('mount');
        return true;
      case 'use_dende':
        this.callbacks.onUseItem?.('dende');
        return true;
      case 'use_doubleJump':
        this.callbacks.onUseItem?.('doubleJump');
        return true;
      case 'use_dog':
        this.callbacks.onUseItem?.('dog');
        return true;
      default:
        return false;
    }
  }

  /**
   * Atualiza relógio interno de entrada e lê gamepads conectados (botões + analógico com zona morta radial).
   */
  pollGamepad(deltaTime = 0, padsProvider = null) {
    if (deltaTime > 0) {
      this._gameClock += deltaTime;
    }
    if (!this.enabled) return;

    const pads = padsProvider
      ? padsProvider()
      : (typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null);
    if (!pads) return;

    const activeButtons = new Set();
    let stickX = 0;
    let stickY = 0;
    let hasStick = false;

    for (const pad of pads) {
      if (!pad || pad.connected === false) continue;
      if (Array.isArray(pad.buttons)) {
        for (let i = 0; i < pad.buttons.length; i++) {
          const btn = pad.buttons[i];
          const pressed = typeof btn === 'object' ? Boolean(btn?.pressed) : Boolean(btn);
          if (pressed) {
            activeButtons.add(i);
            if (!this._prevPadButtons.has(i)) {
              const action = this._findActionByGamepadButton(i);
              if (action) this.triggerAction(action);
            }
          }
        }
      }
      if (!hasStick && Array.isArray(pad.axes) && pad.axes.length >= 2) {
        const filtered = applyRadialDeadzone(pad.axes[0], pad.axes[1], this.analogDeadzone, this.analogCurve);
        stickX = filtered.x;
        stickY = filtered.y;
        hasStick = true;
      }
    }

    this._prevPadButtons = activeButtons;

    if (hasStick) {
      const dirX = stickX <= -0.45 ? -1 : stickX >= 0.45 ? 1 : 0;
      const dirY = stickY <= -0.45 ? -1 : stickY >= 0.45 ? 1 : 0;
      if (dirX !== 0 && dirX !== this._prevStickDirs.x) {
        this.triggerAction(dirX < 0 ? 'move_left' : 'move_right');
      }
      if (dirY !== 0 && dirY !== this._prevStickDirs.y) {
        this.triggerAction(dirY < 0 ? 'jump' : 'slide');
      }
      this._prevStickDirs.x = dirX;
      this._prevStickDirs.y = dirY;
    } else {
      this._prevStickDirs.x = 0;
      this._prevStickDirs.y = 0;
    }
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
      this.triggerAction(dx > 0 ? 'move_right' : 'move_left');
    } else if (dy < 0) {
      this.triggerAction('jump');
    } else {
      this.triggerAction('slide');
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
    this.actionBuffer.clear();
    this._prevPadButtons.clear();
    this._prevStickDirs.x = 0;
    this._prevStickDirs.y = 0;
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
      const action = this._findActionByKey(e.code);
      if (action) {
        e.preventDefault();
        this.triggerAction(action);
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
