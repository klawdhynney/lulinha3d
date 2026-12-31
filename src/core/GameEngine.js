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
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression.js';
import '@babylonjs/loaders/glTF/2.0/Extensions/EXT_meshopt_compression.js';
import '@babylonjs/loaders/glTF/2.0/Extensions/KHR_mesh_quantization.js';
import '@babylonjs/loaders/glTF/2.0/Extensions/EXT_texture_webp.js';

MeshoptCompression.Configuration = {
  decoder: {
    url: './meshopt_decoder.js',
  },
};

const _WARM_FOG_TARGET = new Color3(0.88, 0.77, 0.65);
const _OVERCAST_CLEAR = new Color4(0.54, 0.62, 0.72, 1.0);
const _OVERCAST_FOG = new Color3(0.64, 0.70, 0.78);
const _RAIN_CLEAR = new Color4(0.30, 0.38, 0.50, 1.0);
const _RAIN_FOG = new Color3(0.42, 0.48, 0.58);

const SERTAO_STAGES = [
  {
    name: 'Manhã no Sertão',
    clear: new Color4(0.45, 0.76, 0.96, 1.0),
    fog: new Color3(0.75, 0.85, 0.94),
    hemiDiffuse: new Color3(0.98, 0.99, 1.0),
    hemiGround: new Color3(0.46, 0.30, 0.17),
    hemiIntensity: 0.68,
    sunDiffuse: new Color3(1.0, 0.96, 0.87),
    sunIntensity: 0.90,
    sunDir: new Vector3(-0.35, -0.75, 0.55),
    fillIntensity: 0.45,
    envIntensity: 1.05,
  },
  {
    name: 'Sol a Pino',
    clear: new Color4(0.30, 0.68, 0.98, 1.0),
    fog: new Color3(0.78, 0.86, 0.92),
    hemiDiffuse: new Color3(1.0, 0.99, 0.96),
    hemiGround: new Color3(0.54, 0.36, 0.20),
    hemiIntensity: 0.74,
    sunDiffuse: new Color3(1.0, 0.98, 0.90),
    sunIntensity: 1.02,
    sunDir: new Vector3(-0.10, -0.92, 0.38),
    fillIntensity: 0.42,
    envIntensity: 1.12,
  },
  {
    name: 'Pôr do Sol no Sertão',
    clear: new Color4(0.90, 0.50, 0.32, 1.0),
    fog: new Color3(0.93, 0.65, 0.44),
    hemiDiffuse: new Color3(1.0, 0.82, 0.66),
    hemiGround: new Color3(0.48, 0.25, 0.14),
    hemiIntensity: 0.66,
    sunDiffuse: new Color3(1.0, 0.68, 0.38),
    sunIntensity: 0.98,
    sunDir: new Vector3(0.42, -0.42, 0.80),
    fillIntensity: 0.46,
    envIntensity: 0.98,
  },
  {
    name: 'Luar do Sertão',
    clear: new Color4(0.17, 0.24, 0.46, 1.0),
    fog: new Color3(0.28, 0.34, 0.56),
    hemiDiffuse: new Color3(0.76, 0.84, 1.0),
    hemiGround: new Color3(0.26, 0.20, 0.24),
    hemiIntensity: 0.68,
    sunDiffuse: new Color3(0.84, 0.90, 1.0),
    sunIntensity: 0.80,
    sunDir: new Vector3(0.28, -0.68, 0.68),
    fillIntensity: 0.54,
    envIntensity: 0.92,
  },
];

/**
 * Gerencia o motor Babylon.js, iluminação PBR equilibrada (sem estourar a estrada),
 * ciclo atmosférico do Sertão e câmera vertical (retrato).
 */
export class GameEngine {
  constructor(canvas) {
    this.canvas = canvas;

    this._isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    this._qualityScale = 1.0; // Ajuste adaptativo (1.0 -> 0.85 -> 0.72) para manter ~60 FPS sem aquecimento
    this._avgFrameMs = 16.67;
    this._slowTime = 0;
    this._fastTime = 0;
    this._warmupTime = 1.8;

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
    // Céu azul claro ensolarado do Nordeste + neblina atmosférica cobrindo suavemente antes do fim da pista (z=120)
    this.scene.clearColor = new Color4(0.45, 0.76, 0.96, 1.0);
    this.scene.fogMode = Scene.FOGMODE_LINEAR;
    this.scene.fogColor = new Color3(0.75, 0.85, 0.94);
    this.scene.fogStart = 76;
    this.scene.fogEnd = 128;

    this._hemiLight = null;
    this._sunLight = null;
    this._fillLight = null;
    this._atmoPhase = 0;
    this._weatherCloud = 0;
    this._weatherRain = 0;
    this._biomeWarmth = 0;
    this._biomeWarmTarget = 0;
    this._tunnelDarkness = 0;
    this._tunnelTarget = 0;

    this.camera = this._createVerticalCamera();
    this._createEnvironmentIBL();
    this._configurePostProcessing();
    this._createLighting();
    this._applyAtmosphere(0);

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

    // Respeita o DPR nativo com teto econômico de 1.5x no mobile e 1.75x no desktop
    // para evitar superaquecimento e queda de FPS em telas 3x/4x
    const baseDpr = this._isMobile
      ? Math.min(1.5, Math.max(1.0, nativeDpr))
      : Math.min(1.75, Math.max(1.0, nativeDpr));
    const minDpr = this._qualityScale < 1.0 ? 0.85 : 1.0;
    const targetDpr = Math.max(minDpr, baseDpr * this._qualityScale);

    this.engine.setHardwareScalingLevel(1 / targetDpr);
  }

  _updateAdaptiveQuality(rawFrameMs) {
    // Ignora picos isolados de troca de aba ou pausas; monitora desempenho sustentado
    if (rawFrameMs <= 0 || rawFrameMs > 120) return;
    const dt = rawFrameMs / 1000;
    if (this._warmupTime > 0) {
      this._warmupTime -= dt;
      return;
    }

    this._avgFrameMs = this._avgFrameMs * 0.92 + rawFrameMs * 0.08;
    const tiers = [1.0, 0.85, 0.72, 0.62];
    const currentIdx = tiers.indexOf(this._qualityScale);

    // Reduz a resolução automaticamente quando o FPS sustentado cai abaixo de 50 (> 20 ms/frame)
    if (this._avgFrameMs > 20.0) {
      this._slowTime += dt;
      this._fastTime = 0;
      if (this._slowTime >= 1.6 && currentIdx >= 0 && currentIdx < tiers.length - 1) {
        this._qualityScale = tiers[currentIdx + 1];
        this._slowTime = 0;
        this._applyHighQualityScaling();
        this.engine.resize();
      }
    } else if (this._avgFrameMs < 17.2 && currentIdx > 0) {
      this._fastTime += dt;
      this._slowTime = 0;
      if (this._fastTime >= 4.0) {
        this._qualityScale = tiers[currentIdx - 1];
        this._fastTime = 0;
        this._applyHighQualityScaling();
        this.engine.resize();
      }
    } else {
      this._slowTime = Math.max(0, this._slowTime - dt * 0.5);
      this._fastTime = Math.max(0, this._fastTime - dt * 0.5);
    }
  }

  _createVerticalCamera() {
    const camera = new FreeCamera('mainCamera', new Vector3(0, 3.6, -7.8), this.scene);
    camera.setTarget(new Vector3(0, 1.1, 7.5));
    camera.fov = 0.85;
    return camera;
  }

  _configurePostProcessing() {
    // Pós-processamento integrado ao shader (zero passes extras de framebuffer, ideal para 60 FPS mobile)
    const ip = this.scene.imageProcessingConfiguration;
    if (!ip) return;
    ip.toneMappingEnabled = true;
    ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = 1.06;
    ip.contrast = 1.10;
    ip.vignetteEnabled = true;
    ip.vignetteWeight = 1.10;
    ip.vignetteStretch = 0.25;
    ip.vignetteColor = new Color4(0.06, 0.04, 0.02, 0);
  }

  _createEnvironmentIBL() {
    // Gera uma CubeTexture 16x16 procedural em memória (céu azul, horizonte dourado, bounce de terra)
    const size = 16;
    const makeGradientFace = (topRgb, bottomRgb) => {
      const buf = new Uint8Array(size * size * 4);
      for (let y = 0; y < size; y++) {
        const t = y / (size - 1);
        const r = Math.round(topRgb[0] + (bottomRgb[0] - topRgb[0]) * t);
        const g = Math.round(topRgb[1] + (bottomRgb[1] - topRgb[1]) * t);
        const b = Math.round(topRgb[2] + (bottomRgb[2] - topRgb[2]) * t);
        for (let x = 0; x < size; x++) {
          const idx = (y * size + x) * 4;
          buf[idx] = r;
          buf[idx + 1] = g;
          buf[idx + 2] = b;
          buf[idx + 3] = 255;
        }
      }
      return buf;
    };
    const skyRgb = [185, 224, 255];
    const horizonRgb = [255, 236, 206];
    const groundRgb = [178, 120, 74];
    const data = [
      makeGradientFace(skyRgb, groundRgb),     // +X
      makeGradientFace(skyRgb, groundRgb),     // -X
      makeGradientFace(skyRgb, [215, 238, 255]), // +Y (céu)
      makeGradientFace([195, 138, 90], groundRgb), // -Y (terra)
      makeGradientFace(skyRgb, horizonRgb),    // +Z
      makeGradientFace(skyRgb, horizonRgb),    // -Z
    ];
    const envTex = new RawCubeTexture(
      this.scene,
      data,
      size,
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
    hemiLight.intensity = 0.68;
    hemiLight.diffuse = new Color3(0.98, 0.99, 1.0);
    hemiLight.groundColor = new Color3(0.46, 0.30, 0.17);
    this._hemiLight = hemiLight;

    const sunLight = new DirectionalLight('sunLight', new Vector3(-0.35, -0.75, 0.55), this.scene);
    sunLight.intensity = 0.90;
    sunLight.diffuse = new Color3(1.0, 0.96, 0.87);
    this._sunLight = sunLight;

    const fillLight = new DirectionalLight('fillLight', new Vector3(0.25, -0.2, -0.85), this.scene);
    fillLight.intensity = 0.45;
    fillLight.diffuse = new Color3(0.96, 0.97, 1.0);
    this._fillLight = fillLight;
  }

  getStageName(tier) {
    const idx = Math.max(0, (tier - 1) % SERTAO_STAGES.length);
    return SERTAO_STAGES[idx].name;
  }

  _applyAtmosphere(phase) {
    const count = SERTAO_STAGES.length;
    const wrapped = ((phase % count) + count) % count;
    const i0 = Math.floor(wrapped) % count;
    const i1 = (i0 + 1) % count;
    const t = wrapped - Math.floor(wrapped);
    const smooth = t * t * (3 - 2 * t);

    const a = SERTAO_STAGES[i0];
    const b = SERTAO_STAGES[i1];

    Color4.LerpToRef(a.clear, b.clear, smooth, this.scene.clearColor);
    Color3.LerpToRef(a.fog, b.fog, smooth, this.scene.fogColor);
    this.scene.environmentIntensity = a.envIntensity + (b.envIntensity - a.envIntensity) * smooth;

    const warmMix = Math.max(0, Math.min(1, this._biomeWarmth || 0));
    if (warmMix > 0.01 && Math.floor(wrapped) !== 3) {
      // Leve calor dourado no horizonte quando na Estrada do Sertão Nordestino
      Color3.LerpToRef(this.scene.fogColor, _WARM_FOG_TARGET, warmMix * 0.28, this.scene.fogColor);
    }

    const cloudMix = Math.max(0, Math.min(1, this._weatherCloud || 0));
    const rainMix = Math.max(0, Math.min(1, this._weatherRain || 0));
    if (cloudMix > 0 || rainMix > 0) {
      if (cloudMix > 0) {
        Color4.LerpToRef(this.scene.clearColor, _OVERCAST_CLEAR, cloudMix * 0.55, this.scene.clearColor);
        Color3.LerpToRef(this.scene.fogColor, _OVERCAST_FOG, cloudMix * 0.55, this.scene.fogColor);
      }
      if (rainMix > 0) {
        Color4.LerpToRef(this.scene.clearColor, _RAIN_CLEAR, rainMix * 0.70, this.scene.clearColor);
        Color3.LerpToRef(this.scene.fogColor, _RAIN_FOG, rainMix * 0.70, this.scene.fogColor);
      }
    }

    const tunnelMix = Math.max(0, Math.min(1, this._tunnelDarkness || 0));
    const sunDim = (1 - cloudMix * 0.25 - rainMix * 0.42) * (1 - tunnelMix * 0.52);
    this.scene.fogStart = 76 - tunnelMix * 28;
    this.scene.fogEnd = 128 - tunnelMix * 24;
    if (this._hemiLight) {
      Color3.LerpToRef(a.hemiDiffuse, b.hemiDiffuse, smooth, this._hemiLight.diffuse);
      Color3.LerpToRef(a.hemiGround, b.hemiGround, smooth, this._hemiLight.groundColor);
      this._hemiLight.intensity = (a.hemiIntensity + (b.hemiIntensity - a.hemiIntensity) * smooth) * (1 - rainMix * 0.18) * (1 - tunnelMix * 0.22);
    }
    if (this._sunLight) {
      Color3.LerpToRef(a.sunDiffuse, b.sunDiffuse, smooth, this._sunLight.diffuse);
      Vector3.LerpToRef(a.sunDir, b.sunDir, smooth, this._sunLight.direction);
      this._sunLight.intensity = (a.sunIntensity + (b.sunIntensity - a.sunIntensity) * smooth) * Math.max(0.25, sunDim);
    }
    if (this._fillLight) {
      this._fillLight.intensity = a.fillIntensity + (b.fillIntensity - a.fillIntensity) * smooth;
    }
  }

  setWeatherModifier({ cloudiness = 0, rain = 0 } = {}) {
    this._weatherCloud = Math.max(0, Math.min(1, cloudiness));
    this._weatherRain = Math.max(0, Math.min(1, rain));
    this._applyAtmosphere(this._atmoPhase);
  }

  setAtmosphereImmediate(stageIndex = 0) {
    this._atmoPhase = Math.max(0, stageIndex);
    this._applyAtmosphere(this._atmoPhase);
  }

  setBiomeWarmth(active = false, immediate = false) {
    this._biomeWarmTarget = active ? 1 : 0;
    if (immediate) {
      this._biomeWarmth = this._biomeWarmTarget;
      this._applyAtmosphere(this._atmoPhase);
    }
  }

  setTunnelDarkening(active = false, immediate = false) {
    this._tunnelTarget = active ? 1 : 0;
    if (immediate) {
      this._tunnelDarkness = this._tunnelTarget;
      this._applyAtmosphere(this._atmoPhase);
    }
  }

  updateAtmosphere(deltaTime, targetStageIndex) {
    const target = Math.max(0, targetStageIndex);
    let dirty = false;
    if (Math.abs(this._tunnelTarget - this._tunnelDarkness) > 0.002) {
      const tStep = Math.min(Math.abs(this._tunnelTarget - this._tunnelDarkness), deltaTime * 3.4);
      this._tunnelDarkness += Math.sign(this._tunnelTarget - this._tunnelDarkness) * tStep;
      dirty = true;
    }
    if (Math.abs(this._biomeWarmTarget - this._biomeWarmth) > 0.002) {
      const wStep = Math.min(Math.abs(this._biomeWarmTarget - this._biomeWarmth), deltaTime * 0.42);
      this._biomeWarmth += Math.sign(this._biomeWarmTarget - this._biomeWarmth) * wStep;
      dirty = true;
    }
    if (Math.abs(target - this._atmoPhase) >= 0.0005) {
      // Transição suave (~3.5s) ao cruzar cada marco de 500m
      const step = Math.min(Math.abs(target - this._atmoPhase), deltaTime * 0.30);
      this._atmoPhase += Math.sign(target - this._atmoPhase) * step;
      dirty = true;
    }
    if (dirty) {
      this._applyAtmosphere(this._atmoPhase);
    }
    return this._atmoPhase;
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
    this._warmupTime = 1.5;
    this._applyHighQualityScaling();
    this.engine.resize();
    this.engine.runRenderLoop(() => {
      const now = performance.now();
      const rawMs = now - this._lastFrameTime;
      const deltaTime = Math.min(0.05, Math.max(0, rawMs / 1000));
      this._lastFrameTime = now;
      this._updateAdaptiveQuality(rawMs);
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
