/**
 * Navegação acessível por swipe horizontal, teclado e gerenciamento de foco
 * para menus, abas, grade de níveis e enciclopédia de PEDRINHO 3D.
 */
export const SWIPE_NAV_CONFIG = Object.freeze({
  minDistPx: 42,
  maxOffAxisRatio: 0.72,
  maxDurationMs: 650,
});

/**
 * Avança ou recua um índice em uma lista finita.
 */
export function cycleIndex(current, count, delta, wrap = true) {
  if (!Number.isFinite(count) || count <= 0) return 0;
  const base = Number.isFinite(current) ? Math.floor(current) : 0;
  const step = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  if (wrap) {
    return ((base + step) % count + count) % count;
  }
  return Math.max(0, Math.min(count - 1, base + step));
}

/**
 * Classifica um gesto horizontal em modais/abas.
 * Retorna:
 *   +1 para swipe à esquerda (próxima aba/fase/categoria)
 *   -1 para swipe à direita (aba/fase/categoria anterior)
 *    0 quando ignorado (distância curta, rolagem vertical, lento ou em input/slider)
 */
export function classifyMenuHorizontalSwipe({
  startX,
  startY,
  endX,
  endY,
  durationMs,
  isInteractiveSliderOrInput = false,
}) {
  if (isInteractiveSliderOrInput) return 0;
  const dx = (Number(endX) || 0) - (Number(startX) || 0);
  const dy = (Number(endY) || 0) - (Number(startY) || 0);
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  const elapsed = Number(durationMs) || 0;

  if (absX < SWIPE_NAV_CONFIG.minDistPx) return 0;
  if (elapsed < 0 || elapsed > SWIPE_NAV_CONFIG.maxDurationMs) return 0;
  if (absY > absX * SWIPE_NAV_CONFIG.maxOffAxisRatio) return 0;

  return dx < 0 ? 1 : -1;
}

/**
 * Calcula o próximo índice de foco espacial 2D dado retângulos dos itens focáveis.
 */
export function findNextDirectionalFocus(items, currentIndex, direction) {
  if (!Array.isArray(items) || items.length === 0) return -1;
  if (items.length === 1) return 0;

  const curIdx = currentIndex >= 0 && currentIndex < items.length ? currentIndex : 0;
  const getCenter = (entry) => {
    const r = entry?.rect || entry;
    const left = Number(r?.left) || 0;
    const top = Number(r?.top) || 0;
    const width = Number(r?.width) || 0;
    const height = Number(r?.height) || 0;
    return { x: left + width * 0.5, y: top + height * 0.5 };
  };

  const origin = getCenter(items[curIdx]);
  let bestIdx = -1;
  let bestScore = Infinity;

  for (let i = 0; i < items.length; i++) {
    if (i === curIdx) continue;
    const c = getCenter(items[i]);
    const dx = c.x - origin.x;
    const dy = c.y - origin.y;

    let primary = 0;
    let cross = 0;
    if (direction === 'right') {
      if (dx <= 2) continue;
      primary = dx;
      cross = Math.abs(dy);
    } else if (direction === 'left') {
      if (dx >= -2) continue;
      primary = -dx;
      cross = Math.abs(dy);
    } else if (direction === 'down') {
      if (dy <= 2) continue;
      primary = dy;
      cross = Math.abs(dx);
    } else if (direction === 'up') {
      if (dy >= -2) continue;
      primary = -dy;
      cross = Math.abs(dx);
    } else {
      continue;
    }

    const score = primary + cross * 2.4;
    if (score < bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  if (bestIdx !== -1) return bestIdx;

  // Fallback cíclico 1D para manter a navegação previsível nos extremos
  if (direction === 'right' || direction === 'down') {
    return cycleIndex(curIdx, items.length, 1, true);
  }
  if (direction === 'left' || direction === 'up') {
    return cycleIndex(curIdx, items.length, -1, true);
  }
  return curIdx;
}

function isInteractiveInputTarget(target) {
  if (!target) return false;
  const tag = String(target.tagName || '').toLowerCase();
  if (tag === 'textarea' || tag === 'select') return true;
  if (tag === 'input') return true;
  if (target.isContentEditable) return true;
  if (typeof target.closest === 'function') {
    return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
  }
  return false;
}

function isElementVisibleFocusable(el) {
  if (!el || el.disabled) return false;
  if (typeof el.getAttribute === 'function') {
    if (el.getAttribute('aria-hidden') === 'true') return false;
    if (el.getAttribute('tabindex') === '-1') return false;
  }
  if (el.style && el.style.display === 'none') return false;
  if (typeof el.getBoundingClientRect === 'function') {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
  }
  if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0) {
    return false;
  }
  return true;
}

const FOCUSABLE_SELECTOR = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export class MenuNavigationController {
  constructor(options = {}) {
    this.getActiveContext = options.getActiveContext || (() => 'home');
    this.getContainerForContext = options.getContainerForContext || (() => null);
    this.handlers = options.handlers || {};
    this._focusStack = [];
    this._swipeCleanups = [];
  }

  getFocusableElements(container) {
    if (!container || typeof container.querySelectorAll !== 'function') return [];
    const raw = Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));
    return raw.filter((el) => isElementVisibleFocusable(el));
  }

  onContextOpened(containerEl, preferredEl = null) {
    const prev = typeof document !== 'undefined' ? document.activeElement : null;
    this._focusStack.push(prev);
    const target = preferredEl && isElementVisibleFocusable(preferredEl)
      ? preferredEl
      : this.getFocusableElements(containerEl)[0];
    this._safeFocus(target);
  }

  onContextClosed() {
    const prev = this._focusStack.pop();
    if (prev && isElementVisibleFocusable(prev)) {
      this._safeFocus(prev);
      return true;
    }
    return false;
  }

  clearFocusStack() {
    this._focusStack.length = 0;
  }

  _safeFocus(el) {
    if (!el || typeof el.focus !== 'function') return;
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
  }

  bindSwipeContainer(el, onSwipeStep) {
    if (!el || typeof el.addEventListener !== 'function' || typeof onSwipeStep !== 'function') {
      return () => {};
    }
    let start = null;

    const onDown = (e) => {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      start = {
        id: e.pointerId ?? 'mouse',
        x: e.clientX,
        y: e.clientY,
        at: typeof performance !== 'undefined' ? performance.now() : Date.now(),
        blocked: isInteractiveInputTarget(e.target),
      };
    };

    const onUp = (e) => {
      if (!start) return;
      const pid = e.pointerId ?? 'mouse';
      if (pid !== start.id) return;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const step = classifyMenuHorizontalSwipe({
        startX: start.x,
        startY: start.y,
        endX: e.clientX,
        endY: e.clientY,
        durationMs: now - start.at,
        isInteractiveSliderOrInput: start.blocked,
      });
      start = null;
      if (step !== 0) {
        onSwipeStep(step);
      }
    };

    const onCancel = () => {
      start = null;
    };

    el.addEventListener('pointerdown', onDown, { passive: true });
    el.addEventListener('pointerup', onUp, { passive: true });
    el.addEventListener('pointercancel', onCancel, { passive: true });

    const cleanup = () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onCancel);
    };
    this._swipeCleanups.push(cleanup);
    return cleanup;
  }

  _trapTab(container, activeEl, shiftKey) {
    const focusables = this.getFocusableElements(container);
    if (focusables.length === 0) return false;
    const idx = focusables.indexOf(activeEl);
    if (shiftKey) {
      const next = idx <= 0 ? focusables[focusables.length - 1] : focusables[idx - 1];
      this._safeFocus(next);
    } else {
      const next = idx === -1 || idx >= focusables.length - 1 ? focusables[0] : focusables[idx + 1];
      this._safeFocus(next);
    }
    return true;
  }

  _moveDirectionalFocus(container, activeEl, direction) {
    const focusables = this.getFocusableElements(container);
    if (focusables.length === 0) return false;
    const currentIndex = focusables.indexOf(activeEl);
    const items = focusables.map((el) => ({
      el,
      rect: typeof el.getBoundingClientRect === 'function'
        ? el.getBoundingClientRect()
        : { left: 0, top: 0, width: 1, height: 1 },
    }));
    const nextIdx = findNextDirectionalFocus(items, currentIndex, direction);
    if (nextIdx >= 0 && items[nextIdx]?.el) {
      this._safeFocus(items[nextIdx].el);
      return true;
    }
    return false;
  }

  handleKeyDown(e) {
    if (!e || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return false;
    const ctx = this.getActiveContext();
    const code = e.code || e.key;
    const activeEl = e.activeElement || (typeof document !== 'undefined' ? document.activeElement : null);

    // Em gameplay, delega apenas pausa por Esc/P
    if (ctx === 'playing') {
      if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault?.();
        this.handlers.onPause?.();
        return true;
      }
      return false;
    }

    const activeTag = String(activeEl?.tagName || '').toLowerCase();
    const activeType = String(activeEl?.type || '').toLowerCase();
    const isTextInput = activeTag === 'textarea' || (activeTag === 'input' && activeType !== 'range' && activeType !== 'button');
    const isRangeInput = activeTag === 'input' && activeType === 'range';

    // Campo de busca na enciclopédia
    if (isTextInput) {
      if (code === 'Escape') {
        if (activeEl.value && ctx === 'lore' && this.handlers.onClearLoreSearch) {
          e.preventDefault?.();
          this.handlers.onClearLoreSearch();
          return true;
        }
        e.preventDefault?.();
        this.handlers.onBack?.(ctx);
        return true;
      }
      if (code === 'ArrowDown' && ctx === 'lore') {
        const container = this.getContainerForContext(ctx);
        const firstTab = container?.querySelector?.('.lore-tab-btn.active') || container?.querySelector?.('.lore-tab-btn');
        if (firstTab) {
          e.preventDefault?.();
          this._safeFocus(firstTab);
          return true;
        }
      }
      return false;
    }

    // Sliders de volume em dB preservam ArrowLeft/ArrowRight nativos
    if (isRangeInput && (code === 'ArrowLeft' || code === 'ArrowRight')) {
      return false;
    }

    const container = this.getContainerForContext(ctx);

    if (code === 'Tab' && container && ctx !== 'home') {
      e.preventDefault?.();
      return this._trapTab(container, activeEl, Boolean(e.shiftKey));
    }

    if (code === 'Escape' || (code === 'Backspace' && !isTextInput)) {
      if (ctx === 'home') return false;
      e.preventDefault?.();
      this.handlers.onBack?.(ctx);
      return true;
    }

    if (code === 'KeyP' && ctx === 'pause') {
      e.preventDefault?.();
      this.handlers.onBack?.(ctx);
      return true;
    }

    if (code === 'KeyM' && ctx === 'home') {
      e.preventDefault?.();
      this.handlers.onToggleTopMenu?.();
      return true;
    }

    // Atalhos de página/seção para abas, fases e categorias
    const isPrevGroupKey = code === 'PageUp' || code === 'BracketLeft';
    const isNextGroupKey = code === 'PageDown' || code === 'BracketRight';
    if (isPrevGroupKey || isNextGroupKey) {
      const delta = isNextGroupKey ? 1 : -1;
      if (ctx === 'topMenu' && this.handlers.onStepTopMenuTab) {
        e.preventDefault?.();
        this.handlers.onStepTopMenuTab(delta, false);
        return true;
      }
      if (ctx === 'phaseLevels' && this.handlers.onStepPhase) {
        e.preventDefault?.();
        this.handlers.onStepPhase(delta, false);
        return true;
      }
      if (ctx === 'lore' && this.handlers.onStepLoreCategory) {
        e.preventDefault?.();
        this.handlers.onStepLoreCategory(delta, false);
        return true;
      }
    }

    // Setas direcionais em contextos de menu
    const dirMap = {
      ArrowLeft: 'left',
      ArrowRight: 'right',
      ArrowUp: 'up',
      ArrowDown: 'down',
    };
    const dir = dirMap[code];
    if (dir) {
      const cls = activeEl?.classList;
      const inTabBar = cls?.contains?.('btn-tab');
      const inPhasePills = cls?.contains?.('home-phase-pill');
      const inLoreTabs = cls?.contains?.('lore-tab-btn');

      if (ctx === 'topMenu' && inTabBar && (dir === 'left' || dir === 'right')) {
        e.preventDefault?.();
        this.handlers.onStepTopMenuTab?.(dir === 'right' ? 1 : -1, true);
        return true;
      }
      if (ctx === 'phaseLevels' && inPhasePills && (dir === 'left' || dir === 'right')) {
        e.preventDefault?.();
        this.handlers.onStepPhase?.(dir === 'right' ? 1 : -1, true);
        return true;
      }
      if (ctx === 'lore' && inLoreTabs && (dir === 'left' || dir === 'right')) {
        e.preventDefault?.();
        this.handlers.onStepLoreCategory?.(dir === 'right' ? 1 : -1, true);
        return true;
      }

      if (ctx === 'lore' && (dir === 'up' || dir === 'down') && !inLoreTabs) {
        const body = this.handlers.getLoreBody?.();
        if (body && typeof body.scrollBy === 'function') {
          e.preventDefault?.();
          body.scrollBy({ top: dir === 'down' ? 110 : -110, behavior: 'smooth' });
          return true;
        }
      }

      if (container) {
        const moved = this._moveDirectionalFocus(container, activeEl, dir);
        if (moved) {
          e.preventDefault?.();
          if (ctx === 'phaseLevels') {
            const focused = typeof document !== 'undefined' ? document.activeElement : null;
            if (focused?.classList?.contains?.('lvl-btn') && !focused.disabled) {
              focused.click?.();
            }
          }
          return true;
        }
      }
      return false;
    }

    if (code === 'Enter' || code === 'Space') {
      if (activeEl && activeTag === 'button' && !activeEl.disabled) {
        // Deixa o navegador disparar o clique natural no botão focado
        return false;
      }
      if (ctx === 'home' || ctx === 'gameOver') {
        e.preventDefault?.();
        this.handlers.onPrimaryAction?.(ctx);
        return true;
      }
    }

    return false;
  }

  dispose() {
    for (const cleanup of this._swipeCleanups) {
      cleanup();
    }
    this._swipeCleanups.length = 0;
    this._focusStack.length = 0;
  }
}
