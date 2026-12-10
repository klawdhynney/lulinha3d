import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Constants } from '@babylonjs/core/Engines/constants.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.pure.js';
import { Color4, Color3 } from '@babylonjs/core/Maths/math.color.pure.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';

/**
 * Gerencia o motor Babylon.js, iluminação PBR equilibrada (sem estourar a estrada)
 * e câmera vertical (retrato).
 */
export class GameEngine {
  constructor(canvas) {
    this.canvas = canvas;

    this._isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    // Antialiasing ativado também no mobile + alta performance para nitidez Full HD+
    this.engine = new Engine(this.canvas, true, {
      preserveDrawingBuffer: false,
      stencil: false,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
      canvasTabIndex: 0,
    }, false);

    this._applyHighQualityScaling();

    this.scene = new Scene(this.engine);
    this.canvas.tabIndex = 0;
    // Céu azul claro ensolarado do Nordeste
    this.scene.clearColor = new Color4(0.45, 0.76, 0.96, 1.0);

    this.camera = this._createVerticalCamera();
    this._createEnvironmentIBL();
    this._createLighting();

    this._onUpdate = null;
    this._isRenderingActive = false;
    this._lastFrameTime = performance.now();

    this._handleResize = () => {
      this._applyHighQualityScaling();
      this.engine.resize();
      if (!this._isRenderingActive && !this.scene.isDisposed) {
        this.scene.render();
      }
    };
    window.addEventListener('resize', this._handleResize);
  }

  _applyHighQualityScaling() {
    const nativeDpr = window.devicePixelRatio || 1;
    const cssW = Math.max(1, this.canvas.clientWidth || window.innerWidth || 390);
    const cssH = Math.max(1, this.canvas.clientHeight || window.innerHeight || 844);
    const shortSide = Math.min(cssW, cssH);
    const longSide = Math.max(cssW, cssH);

    // Garante no mínimo resolução Full HD (1080x1920) em celulares, com teto seguro de 3x DPR
    const minFullHdScale = Math.max(1080 / shortSide, 1920 / longSide);
    const targetDpr = this._isMobile
      ? Math.min(3, Math.max(nativeDpr, minFullHdScale))
      : Math.min(3, Math.max(nativeDpr, Math.min(minFullHdScale, 2.5)));

    this.engine.setHardwareScalingLevel(1 / targetDpr);
  }

  _createVerticalCamera() {
    const camera = new FreeCamera('mainCamera', new Vector3(0, 3.6, -7.8), this.scene);
    camera.setTarget(new Vector3(0, 1.1, 7.5));
    camera.fov = 0.85;
    return camera;
  }

  _createEnvironmentIBL() {
    // Gera uma CubeTexture leve em memória (zero rede) para iluminar materiais PBR do Lulinha 360°
    const makeFace = (r, g, b) => new Uint8Array([r, g, b, 255]);
    const data = [
      makeFace(245, 225, 195), // +X
      makeFace(245, 225, 195), // -X
      makeFace(225, 240, 255), // +Y (céu)
      makeFace(185, 130, 85),  // -Y (terra)
      makeFace(255, 242, 225), // +Z
      makeFace(255, 242, 225), // -Z
    ];
    const envTex = new RawCubeTexture(
      this.scene,
      data,
      1,
      Constants.TEXTUREFORMAT_RGBA,
      Constants.TEXTURETYPE_UNSIGNED_BYTE,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE
    );
    this.scene.environmentTexture = envTex;
    this.scene.environmentIntensity = 1.05;
  }

  _createLighting() {
    // Iluminação balanceada para não estourar a estrada nem deixar o PBR escuro
    const hemiLight = new HemisphericLight('hemiLight', new Vector3(0, 1, 0), this.scene);
    hemiLight.intensity = 0.65;
    hemiLight.groundColor = new Color3(0.42, 0.28, 0.16);

    const sunLight = new DirectionalLight('sunLight', new Vector3(-0.35, -0.75, 0.55), this.scene);
    sunLight.intensity = 0.85;
    sunLight.diffuse = new Color3(1.0, 0.96, 0.88);

    const fillLight = new DirectionalLight('fillLight', new Vector3(0.25, -0.2, -0.85), this.scene);
    fillLight.intensity = 0.45;
    fillLight.diffuse = new Color3(0.96, 0.97, 1.0);
  }

  start(onUpdate, { autoStart = true } = {}) {
    this._onUpdate = onUpdate;
    if (autoStart) {
      this.resumeRendering();
    } else {
      this.scene.executeWhenReady(() => {
        if (!this._isRenderingActive && !this.scene.isDisposed) {
          this.scene.render();
        }
      });
    }
  }

  resumeRendering() {
    if (this._isRenderingActive || !this._onUpdate || this.scene.isDisposed) return;
    this._isRenderingActive = true;
    this._lastFrameTime = performance.now();
    this._applyHighQualityScaling();
    this.engine.resize();
    this.engine.runRenderLoop(() => {
      const now = performance.now();
      const deltaTime = Math.min(0.05, Math.max(0, (now - this._lastFrameTime) / 1000));
      this._lastFrameTime = now;
      this._onUpdate?.(deltaTime);
      this.scene.render();
    });
  }

  pauseRendering({ renderOnce = false } = {}) {
    if (this._isRenderingActive) {
      this.engine.stopRenderLoop();
      this._isRenderingActive = false;
    }
    if (renderOnce && !this.scene.isDisposed) {
      this.scene.render();
    }
  }

  renderOnce() {
    if (!this.scene.isDisposed) {
      this.scene.render();
    }
  }

  dispose() {
    this.pauseRendering();
    window.removeEventListener('resize', this._handleResize);
    this.scene.dispose();
    this.engine.dispose();
  }
}
