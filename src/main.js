import { GameEngine } from './core/GameEngine.js';
import { FollowCamera } from './core/FollowCamera.js';
import { SertaoWorld } from './world/SertaoWorld.js';
import { ObstacleManager } from './world/ObstacleManager.js';
import { LulinhaGLB } from './entities/LulinhaGLB.js';
import { LulinhaController } from './entities/LulinhaController.js';
import { TouchControls } from './input/TouchControls.js';
import { CharacterViewer360 } from './ui/CharacterViewer360.js';
import { SoundFX } from './audio/SoundFX.js';
import { VoiceSystem } from './audio/VoiceSystem.js';

const canvas = document.getElementById('renderCanvas');
const game = new GameEngine(canvas);
const followCamera = new FollowCamera(game.camera, game.engine);

const world = new SertaoWorld(game.scene);
const obstacles = new ObstacleManager(game.scene);
const lulinha = new LulinhaGLB(game.scene);
const controller = new LulinhaController(lulinha);
const sfx = new SoundFX();
const voice = new VoiceSystem();

const RECORD_KEY = 'run3d_best_distance';
let bestDistance = Number(localStorage.getItem(RECORD_KEY) || 0);
let coinsCount = 0;
let distance = 0;
let gameState = 'menu'; // 'menu' | 'playing' | 'paused' | 'gameover'
let isMuted = false;

const scoreBadge = document.getElementById('scoreBadge');
const pauseBtn = document.getElementById('pauseBtn');
const muteBtn = document.getElementById('muteBtn');
const menuOverlay = document.getElementById('menuOverlay');
const pauseOverlay = document.getElementById('pauseOverlay');
const gameOverOverlay = document.getElementById('gameOverOverlay');
const menuRecord = document.getElementById('menuRecord');
const finalStats = document.getElementById('finalStats');
const finalRecord = document.getElementById('finalRecord');
const viewerControls = document.getElementById('viewerControls');
const installBtn = document.getElementById('installBtn');

menuRecord.textContent = `Recorde: ${bestDistance}m`;

muteBtn.addEventListener('click', () => {
  isMuted = !isMuted;
  sfx.muted = isMuted;
  voice.setMuted(isMuted);
  muteBtn.textContent = isMuted ? '🔇' : '🔊';
});

const controls = new TouchControls(canvas, {
  onLeft: () => controller.moveLeft(),
  onRight: () => controller.moveRight(),
  onJump: () => {
    controller.jump();
    sfx.playJump();
  },
  onSlide: () => {
    controller.slide();
    sfx.playSlide();
  },
});

const viewer360 = new CharacterViewer360(canvas, lulinha, {
  toggleBtn: document.getElementById('toggleViewerBtn'),
  resetBtn: document.getElementById('resetFrontBtn'),
  exportBtn: document.getElementById('exportGlbBtn'),
  hintEl: document.getElementById('viewerHint'),
});

let deferredInstallPrompt = null;

function syncOverlays(inViewer) {
  menuOverlay.style.display = !inViewer && gameState === 'menu' ? 'flex' : 'none';
  pauseOverlay.style.display = !inViewer && gameState === 'paused' ? 'flex' : 'none';
  gameOverOverlay.style.display = !inViewer && gameState === 'gameover' ? 'flex' : 'none';
  pauseBtn.style.display = !inViewer && gameState === 'playing' ? 'inline-flex' : 'none';
  viewerControls.style.display =
    inViewer || gameState === 'menu' || gameState === 'gameover' ? 'flex' : 'none';
  if (installBtn) {
    installBtn.style.display =
      !inViewer && deferredInstallPrompt && (gameState === 'menu' || gameState === 'gameover')
        ? 'inline-flex'
        : 'none';
  }
}

// Registro do Service Worker e convite de instalação PWA no celular
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  syncOverlays(viewer360.isActive);
});

if (installBtn) {
  installBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    syncOverlays(viewer360.isActive);
  });
}

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  syncOverlays(viewer360.isActive);
});

function setGameState(nextState) {
  gameState = nextState;
  syncOverlays(viewer360.isActive);

  if (nextState === 'menu' && !viewer360.isActive) {
    lulinha.setState('idle');
  }
}

function startNewRun() {
  coinsCount = 0;
  distance = 0;
  world.speed = 14;
  obstacles.reset();
  controller.resetPosition();
  lulinha.setState('run');
  scoreBadge.textContent = 'Distância: 0m • Moedas: 0';
  setGameState('playing');
}

document.getElementById('playBtn').addEventListener('click', startNewRun);
document.getElementById('restartBtn').addEventListener('click', startNewRun);
document.getElementById('restartPauseBtn').addEventListener('click', startNewRun);
pauseBtn.addEventListener('click', () => setGameState('paused'));
document.getElementById('resumeBtn').addEventListener('click', () => setGameState('playing'));

setGameState('menu');

game.start((deltaTime) => {
  const inViewer = viewer360.isActive;
  const isPlaying = gameState === 'playing' && !inViewer;
  syncOverlays(inViewer);
  controls.setEnabled(isPlaying);

  if (isPlaying) {
    distance += world.speed * deltaTime;
    world.speed = Math.min(26, 14 + distance * 0.015);

    world.update(deltaTime);
    controller.update(deltaTime);

    obstacles.update(
      deltaTime,
      world.speed,
      lulinha,
      () => {
        coinsCount += 1;
        sfx.playCoin();
        if (coinsCount > 0 && coinsCount % 5 === 0) {
          voice.speak('coinStreak');
        }
      },
      () => {
        sfx.playHit();
        navigator.vibrate?.(60);
        const distInt = Math.floor(distance);
        const isNewRecord = distInt > bestDistance;
        if (isNewRecord) {
          bestDistance = distInt;
          localStorage.setItem(RECORD_KEY, String(bestDistance));
          lulinha.setState('celebrate');
          voice.speak('newRecord', true);
        } else {
          lulinha.setState('fall');
          voice.speak('gameOver', true);
        }
        finalStats.textContent = `Distância: ${distInt}m • Moedas: ${coinsCount}`;
        finalRecord.textContent = isNewRecord
          ? `Novo Recorde: ${bestDistance}m!`
          : `Recorde: ${bestDistance}m`;
        menuRecord.textContent = `Recorde: ${bestDistance}m`;
        setGameState('gameover');
      },
      () => {
        lulinha.triggerNearMiss();
        navigator.vibrate?.(25);
        voice.speak('nearMiss');
      }
    );

    scoreBadge.textContent = `Distância: ${Math.floor(distance)}m • Moedas: ${coinsCount}`;
  } else if (inViewer) {
    controller.resetPosition();
    lulinha.setState('idle');
  } else if (gameState === 'menu') {
    lulinha.root.rotation.y = Math.PI; // De frente sorrindo para o jogador no menu
    lulinha.setState('idle');
  }

  lulinha.update(deltaTime);
  followCamera.update(deltaTime, lulinha, inViewer || gameState === 'menu');
  if (inViewer) {
    viewer360.update(deltaTime);
  } else if (gameState !== 'menu') {
    lulinha.root.rotation.y += (0 - lulinha.root.rotation.y) * Math.min(1, deltaTime * 12);
  }
});
