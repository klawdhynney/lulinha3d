import { GameEngine } from './core/GameEngine.js';
import { FollowCamera } from './core/FollowCamera.js';
import { SertaoWorld } from './world/SertaoWorld.js';
import { ObstacleManager } from './world/ObstacleManager.js';
import { LulinhaGLB } from './entities/LulinhaGLB.js';
import { LulinhaController } from './entities/LulinhaController.js';
import { TouchControls } from './input/TouchControls.js';
import { CharacterViewer360 } from './ui/CharacterViewer360.js';
import { SoundFX } from './audio/SoundFX.js';

const canvas = document.getElementById('renderCanvas');
const game = new GameEngine(canvas);
const followCamera = new FollowCamera(game.camera, game.engine);

const world = new SertaoWorld(game.scene);
const obstacles = new ObstacleManager(game.scene);
const sfx = new SoundFX();
const lulinha = new LulinhaGLB(game.scene);
const controller = new LulinhaController(lulinha);

const RECORD_KEY = 'run3d_best_distance';
const BEST_COINS_KEY = 'run3d_best_coins';
const BEST_LEVEL_KEY = 'run3d_best_level';
const TOTAL_RUNS_KEY = 'run3d_total_runs';

let bestDistance = Number(localStorage.getItem(RECORD_KEY) || 0);
let bestCoins = Number(localStorage.getItem(BEST_COINS_KEY) || 0);
let bestLevel = Number(localStorage.getItem(BEST_LEVEL_KEY) || 1);
let totalRuns = Number(localStorage.getItem(TOTAL_RUNS_KEY) || 0);

let coinsCount = 0;
let distance = 0;
let lastDifficultyTier = 1;
let milestoneTimer = 0;
let birdTimer = 3.0;
let gameState = 'menu'; // 'menu' | 'playing' | 'paused' | 'gameover'
let isMuted = false;
let isTopMenuOpen = false;

const scoreBadge = document.getElementById('scoreBadge');
const milestoneToast = document.getElementById('milestoneToast');
const topMenuBtn = document.getElementById('topMenuBtn');
const topMenuModal = document.getElementById('topMenuModal');
const closeTopMenuBtn = document.getElementById('closeTopMenuBtn');
const tabRecordsBtn = document.getElementById('tabRecordsBtn');
const tabAboutBtn = document.getElementById('tabAboutBtn');
const panelRecords = document.getElementById('panelRecords');
const panelAbout = document.getElementById('panelAbout');
const statBestDist = document.getElementById('statBestDist');
const statBestCoins = document.getElementById('statBestCoins');
const statBestLevel = document.getElementById('statBestLevel');
const statTotalRuns = document.getElementById('statTotalRuns');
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

function refreshRecordStats() {
  menuRecord.textContent = `Recorde: ${bestDistance}m`;
  if (statBestDist) statBestDist.textContent = `${bestDistance}m`;
  if (statBestCoins) statBestCoins.textContent = String(bestCoins);
  if (statBestLevel) statBestLevel.textContent = `Nv ${bestLevel}`;
  if (statTotalRuns) statTotalRuns.textContent = String(totalRuns);
}

refreshRecordStats();

function setTopMenuTab(tab) {
  const showRecords = tab === 'records';
  tabRecordsBtn?.classList.toggle('active', showRecords);
  tabAboutBtn?.classList.toggle('active', !showRecords);
  if (panelRecords) panelRecords.style.display = showRecords ? 'block' : 'none';
  if (panelAbout) panelAbout.style.display = showRecords ? 'none' : 'block';
}

function setTopMenuOpen(open) {
  isTopMenuOpen = Boolean(open);
  if (isTopMenuOpen) {
    refreshRecordStats();
  }
  if (topMenuModal) {
    topMenuModal.style.display = isTopMenuOpen ? 'flex' : 'none';
  }
  syncOverlays(viewer360.isActive);
}

topMenuBtn?.addEventListener('click', () => setTopMenuOpen(true));
closeTopMenuBtn?.addEventListener('click', () => setTopMenuOpen(false));
topMenuModal?.addEventListener('click', (e) => {
  if (e.target === topMenuModal) setTopMenuOpen(false);
});
tabRecordsBtn?.addEventListener('click', () => setTopMenuTab('records'));
tabAboutBtn?.addEventListener('click', () => setTopMenuTab('about'));

muteBtn.addEventListener('click', () => {
  sfx.unlock();
  isMuted = !isMuted;
  sfx.setMuted(isMuted);
  muteBtn.textContent = isMuted ? '🔇' : '🔊';
});

const appEl = document.getElementById('app') || canvas;
const controls = new TouchControls(appEl, {
  onLeft: () => {
    sfx.unlock();
    controller.moveLeft();
  },
  onRight: () => {
    sfx.unlock();
    controller.moveRight();
  },
  onJump: () => {
    sfx.unlock();
    const wasGrounded = controller._isGrounded;
    controller.jump();
    if (wasGrounded) {
      sfx.playJump();
    }
  },
  onSlide: () => {
    sfx.unlock();
    controller.slide();
    sfx.playSlide();
  },
});

const viewer360 = new CharacterViewer360(canvas, lulinha, {
  toggleBtn: document.getElementById('toggleViewerBtn'),
  resetBtn: document.getElementById('resetFrontBtn'),
  exportBtn: document.getElementById('exportGlbBtn'),
  hintEl: document.getElementById('viewerHint'),
  actionBar: document.getElementById('viewerActionBar'),
  sfx,
});

let deferredInstallPrompt = null;

function syncOverlays(inViewer) {
  const showMenu = !inViewer && gameState === 'menu' && !isTopMenuOpen;
  menuOverlay.style.display = showMenu ? 'flex' : 'none';
  pauseOverlay.style.display = !inViewer && gameState === 'paused' ? 'flex' : 'none';
  gameOverOverlay.style.display = !inViewer && gameState === 'gameover' && !isTopMenuOpen ? 'flex' : 'none';
  pauseBtn.style.display = !inViewer && gameState === 'playing' ? 'inline-flex' : 'none';

  const onMenuOrOver = !inViewer && (gameState === 'menu' || gameState === 'gameover');
  if (topMenuBtn) {
    topMenuBtn.style.display = onMenuOrOver ? 'inline-flex' : 'none';
  }
  if (scoreBadge) {
    scoreBadge.style.display = !onMenuOrOver ? 'block' : 'none';
  }

  viewerControls.style.display =
    !isTopMenuOpen && (inViewer || gameState === 'menu' || gameState === 'gameover') ? 'flex' : 'none';
  if (installBtn) {
    installBtn.style.display =
      !inViewer && !isTopMenuOpen && deferredInstallPrompt && (gameState === 'menu' || gameState === 'gameover')
        ? 'inline-flex'
        : 'none';
  }
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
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

function goToMenu() {
  setTopMenuOpen(false);
  obstacles.reset();
  controller.resetPosition();
  lulinha.root.rotation.y = Math.PI;
  setGameState('menu');
}

function showMilestone(distMilestone, tier) {
  if (!milestoneToast) return;
  milestoneToast.textContent = `${distMilestone}m • Nível ${tier} • Sertão mais rápido!`;
  milestoneToast.style.display = 'block';
  milestoneTimer = 2.4;
}

function startNewRun() {
  sfx.unlock();
  setTopMenuOpen(false);
  coinsCount = 0;
  distance = 0;
  lastDifficultyTier = 1;
  milestoneTimer = 0;
  birdTimer = 2.8;
  totalRuns += 1;
  localStorage.setItem(TOTAL_RUNS_KEY, String(totalRuns));
  if (milestoneToast) milestoneToast.style.display = 'none';

  world.speed = 16.0;
  lulinha.setLoopPreview(false);
  lulinha.setRunSpeed(world.speed);
  obstacles.reset();
  controller.resetPosition();
  lulinha.setState('run');
  scoreBadge.textContent = 'Distância: 0m • Nv 1 • Moedas: 0';
  setGameState('playing');
  sfx.playBirdCall('bem_te_vi');
}

document.getElementById('playBtn').addEventListener('click', startNewRun);
document.getElementById('restartBtn').addEventListener('click', startNewRun);
document.getElementById('restartPauseBtn').addEventListener('click', startNewRun);
document.getElementById('backMenuPauseBtn')?.addEventListener('click', goToMenu);
document.getElementById('backMenuOverBtn')?.addEventListener('click', goToMenu);
pauseBtn.addEventListener('click', () => setGameState('paused'));
document.getElementById('resumeBtn').addEventListener('click', () => setGameState('playing'));

setGameState('menu');

game.start((deltaTime) => {
  const inViewer = viewer360.isActive;
  const isPlaying = gameState === 'playing' && !inViewer && !isTopMenuOpen;
  syncOverlays(inViewer);
  controls.setEnabled(isPlaying);

  if (milestoneTimer > 0) {
    milestoneTimer -= deltaTime;
    if (milestoneTimer <= 0 && milestoneToast) {
      milestoneToast.style.display = 'none';
    }
  }

  if (isPlaying) {
    distance += world.speed * deltaTime;
    const tier = Math.floor(distance / 500) + 1;
    const tierFrac = (distance % 500) / 500;
    world.speed = Math.min(34, 16.0 + (tier - 1) * 2.6 + tierFrac * 1.4);
    lulinha.setRunSpeed(world.speed);

    if (tier > lastDifficultyTier) {
      lastDifficultyTier = tier;
      sfx.playMilestone();
      showMilestone((tier - 1) * 500, tier);
    }

    birdTimer -= deltaTime;
    if (birdTimer <= 0) {
      sfx.playBirdCall('random');
      birdTimer = 4.5 + Math.random() * 3.2;
    }

    world.update(deltaTime, sfx);
    controller.update(deltaTime, (landX) => {
      sfx.playLand();
      obstacles.emitSlideDust(landX, -0.05);
    });

    obstacles.update(
      deltaTime,
      world.speed,
      distance,
      lulinha,
      sfx,
      () => {
        coinsCount += 1;
        sfx.playCoin();
      },
      (obsType) => {
        sfx.playHit();
        sfx.playAnimalCollision(obsType);
        navigator.vibrate?.(60);

        const distInt = Math.floor(distance);
        const isNewRecord = distInt > bestDistance;
        if (isNewRecord) {
          bestDistance = distInt;
          localStorage.setItem(RECORD_KEY, String(bestDistance));
        }
        if (coinsCount > bestCoins) {
          bestCoins = coinsCount;
          localStorage.setItem(BEST_COINS_KEY, String(bestCoins));
        }
        if (tier > bestLevel) {
          bestLevel = tier;
          localStorage.setItem(BEST_LEVEL_KEY, String(bestLevel));
        }
        refreshRecordStats();

        lulinha.setState('fall');
        scoreBadge.textContent = `Distância: ${distInt}m • Nv ${tier} • Moedas: ${coinsCount}`;
        finalStats.textContent = `Distância: ${distInt}m • Moedas: ${coinsCount}`;
        finalRecord.textContent = isNewRecord
          ? `Novo Recorde: ${bestDistance}m!`
          : `Recorde: ${bestDistance}m`;
        setGameState('gameover');
      },
      () => {
        lulinha.triggerNearMiss();
        sfx.playNearMiss();
        navigator.vibrate?.(25);
      }
    );

    scoreBadge.textContent = `Distância: ${Math.floor(distance)}m • Nv ${tier} • Moedas: ${coinsCount}`;
  } else if (inViewer) {
    lulinha.root.position.x = 0;
    lulinha.root.position.y = 0;
    lulinha.setLean(0);
    lulinha.setState(viewer360.previewState || 'idle');
  } else if (gameState === 'menu') {
    lulinha.root.rotation.y = Math.PI;
    lulinha.setState('idle');
  } else if (gameState === 'gameover') {
    lulinha.setLean(0);
    lulinha.root.position.y += (0 - lulinha.root.position.y) * Math.min(1, deltaTime * 10);
  }

  lulinha.update(deltaTime);
  followCamera.update(deltaTime, lulinha, inViewer || gameState === 'menu');
  if (inViewer) {
    viewer360.update(deltaTime);
  } else if (gameState !== 'menu') {
    lulinha.root.rotation.y += (0 - lulinha.root.rotation.y) * Math.min(1, deltaTime * 12);
  }
});
