import { GLTF2Export } from '@babylonjs/serializers/glTF';

/**
 * Modo de visualização 360° do personagem Lulinha, separado da jogabilidade.
 * - Permite girar livremente 360° por toque ou mouse.
 * - Oferece pré-visualização das animações naturais (Parado, Correr, Pular, Escorregar).
 */
export class CharacterViewer360 {
  constructor(canvas, lulinha, { toggleBtn, resetBtn, exportBtn, hintEl, actionBar, sfx }) {
    this.canvas = canvas;
    this.lulinha = lulinha;
    this.toggleBtn = toggleBtn;
    this.resetBtn = resetBtn;
    this.exportBtn = exportBtn;
    this.hintEl = hintEl;
    this.actionBar = actionBar;
    this.sfx = sfx;

    this.isActive = false;
    this.previewState = 'idle';
    this._isDragging = false;
    this._lastX = 0;
    this._frontRotationY = Math.PI; // Olhando de frente para a câmera (que está em -Z)
    this._targetRotationY = 0;
    this._currentRotationY = 0;

    this._bindEvents();
    this._updateUI();
  }

  _setPreviewState(stateName) {
    this.previewState = stateName;
    if (this.lulinha.replayState) {
      this.lulinha.replayState(stateName);
    } else {
      this.lulinha.setState(stateName);
    }

    if (this.actionBar) {
      this.actionBar.querySelectorAll('[data-anim]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.anim === stateName);
      });
    }

    if (stateName === 'jump') {
      this.sfx?.unlock();
      this.sfx?.playJump();
    } else if (stateName === 'slide') {
      this.sfx?.unlock();
      this.sfx?.playSlide();
    }
  }

  _bindEvents() {
    this.toggleBtn.addEventListener('click', () => {
      this.sfx?.unlock();
      this.setActive(!this.isActive);
    });

    this.resetBtn.addEventListener('click', () => {
      this._targetRotationY = this._frontRotationY;
    });

    if (this.actionBar) {
      this.actionBar.querySelectorAll('[data-anim]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this._setPreviewState(btn.dataset.anim);
        });
      });
    }

    if (this.exportBtn) {
      this.exportBtn.addEventListener('click', async () => {
        if (this.lulinha.glbUrl) {
          const link = document.createElement('a');
          link.href = this.lulinha.glbUrl;
          link.download = 'lulinha.glb';
          link.click();
          return;
        }
        const rootMeshes = new Set(this.lulinha.root.getChildMeshes());
        const glb = await GLTF2Export.GLBAsync(this.lulinha.scene, 'lulinha', {
          shouldExportNode: (node) =>
            node === this.lulinha.root || rootMeshes.has(node) || node.parent === this.lulinha.root,
        });
        glb.downloadFiles();
      });
    }

    const handleStart = (x) => {
      if (!this.isActive) return;
      this._isDragging = true;
      this._lastX = x;
    };

    const handleMove = (x) => {
      if (!this.isActive || !this._isDragging) return;
      const deltaX = x - this._lastX;
      this._lastX = x;
      this._targetRotationY -= deltaX * 0.012;
    };

    const handleEnd = () => {
      this._isDragging = false;
    };

    this.canvas.addEventListener('touchstart', (e) => {
      if (!this.isActive || e.touches.length === 0) return;
      e.preventDefault();
      handleStart(e.touches[0].clientX);
    }, { passive: false });

    this.canvas.addEventListener('touchmove', (e) => {
      if (!this.isActive || e.touches.length === 0) return;
      e.preventDefault();
      handleMove(e.touches[0].clientX);
    }, { passive: false });

    this.canvas.addEventListener('touchend', handleEnd, { passive: true });
    this.canvas.addEventListener('touchcancel', handleEnd, { passive: true });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      handleStart(e.clientX);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      handleMove(e.clientX);
    });
    this.canvas.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') return;
      handleEnd();
    });
  }

  setActive(active) {
    this.isActive = active;
    this._isDragging = false;
    this.lulinha.setLoopPreview?.(active);

    if (active) {
      this._targetRotationY = this._frontRotationY;
      this._setPreviewState('idle');
    } else {
      this._targetRotationY = 0;
      this.previewState = 'idle';
      this.lulinha.setState('idle');
    }

    this._updateUI();
  }

  _updateUI() {
    this.toggleBtn.textContent = this.isActive ? 'Voltar ao Jogo' : 'Visualizar 360°';
    this.resetBtn.style.display = this.isActive ? 'inline-flex' : 'none';
    if (this.actionBar) {
      this.actionBar.style.display = this.isActive ? 'flex' : 'none';
    }
    if (this.exportBtn) {
      this.exportBtn.style.display = this.isActive ? 'inline-flex' : 'none';
    }
    if (this.hintEl) {
      this.hintEl.style.display = this.isActive ? 'block' : 'none';
    }
  }

  update(deltaTime) {
    const lerpFactor = Math.min(1, deltaTime * 12);
    this._currentRotationY += (this._targetRotationY - this._currentRotationY) * lerpFactor;
    this.lulinha.root.rotation.y = this._currentRotationY;
  }
}
