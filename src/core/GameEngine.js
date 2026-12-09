import {
  Engine,
  Constants,
  Scene,
  Vector3,
  Color4,
  Color3,
  HemisphericLight,
  DirectionalLight,
  FreeCamera,
  RawCubeTexture,
  Texture,
} from '@babylonjs/core';

/**
 * Gerencia o motor Babylon.js, iluminação PBR equilibrada (sem estourar a estrada)
 * e câmera vertical (retrato).
 */
export class GameEngine {
  constructor(canvas) {
    this.canvas = canvas;

    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    this.engine = new Engine(this.canvas, !isMobile, {
      preserveDrawingBuffer: false,
      stencil: false,
      powerPreference: isMobile ? 'default' : 'high-performance',
      failIfMajorPerformanceCaveat: false,
    });

    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    this.engine.setHardwareScalingLevel(1 / dpr);

    this.scene = new Scene(this.engine);
    // Céu azul claro ensolarado do Nordeste
    this.scene.clearColor = new Color4(0.45, 0.76, 0.96, 1.0);

    this.camera = this._createVerticalCamera();
    this._createEnvironmentIBL();
    this._createLighting();

    this._handleResize = () => this.engine.resize();
    window.addEventListener('resize', this._handleResize);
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

  start(onUpdate) {
    this.engine.runRenderLoop(() => {
      const deltaTime = this.engine.getDeltaTime() / 1000;
      if (onUpdate) {
        onUpdate(deltaTime);
      }
      this.scene.render();
    });
  }

  dispose() {
    window.removeEventListener('resize', this._handleResize);
    this.scene.dispose();
    this.engine.dispose();
  }
}
