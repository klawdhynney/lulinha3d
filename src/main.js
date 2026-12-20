import { GameEngine } from './core/GameEngine.js';
import { FollowCamera } from './core/FollowCamera.js';
import { SertaoWorld } from './world/SertaoWorld.js';
import { ObstacleManager } from './world/ObstacleManager.js';
import { LulinhaGLB } from './entities/LulinhaGLB.js';
import { LulinhaController } from './entities/LulinhaController.js';
import { TouchControls } from './input/TouchControls.js';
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
const MUTED_KEY = 'run3d_muted';

function safeGetStorage(key, fallback = null) {
  try {
    const val = localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
}

function safeSetStorage(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Ignora erros de storage em navegação privada/restrita
  }
}

let bestDistance = Number(safeGetStorage(RECORD_KEY, 0));
let bestCoins = Number(safeGetStorage(BEST_COINS_KEY, 0));
let bestLevel = Number(safeGetStorage(BEST_LEVEL_KEY, 1));
let totalRuns = Number(safeGetStorage(TOTAL_RUNS_KEY, 0));

let coinsCount = 0;
let distance = 0;
let lastDifficultyTier = 1;
let milestoneTimer = 0;
let birdTimer = 3.0;
let gameState = 'menu'; // 'menu' | 'playing' | 'paused' | 'gameover'
let isMuted = safeGetStorage(MUTED_KEY, '0') === '1';
sfx.setMuted(isMuted);
let isTopMenuOpen = false;
let showOnboardingHint = false;
let lastControlsEnabled = null;
let lastHudDist = -1;
let lastHudTier = -1;
let lastHudCoins = -1;

const splashScreen = document.getElementById('splashScreen');
const scoreBadge = document.getElementById('scoreBadge');
const onboardingHint = document.getElementById('onboardingHint');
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
const finalStats = document.getElementById('finalStats');
const finalRecord = document.getElementById('finalRecord');
const installBtn = document.getElementById('installBtn');
const installHint = document.getElementById('installHint');

function refreshRecordStats() {
  if (statBestDist) statBestDist.textContent = `${bestDistance}m`;
  if (statBestCoins) statBestCoins.textContent = String(bestCoins);
  if (statBestLevel) statBestLevel.textContent = `Nv ${bestLevel}`;
  if (statTotalRuns) statTotalRuns.textContent = String(totalRuns);
}

refreshRecordStats();

function setDisplay(el, value) {
  if (el && el.style.display !== value) {
    el.style.display = value;
  }
}

function setTopMenuTab(tab) {
  const showRecords = tab === 'records';
  tabRecordsBtn?.classList.toggle('active', showRecords);
  tabAboutBtn?.classList.toggle('active', !showRecords);
  tabRecordsBtn?.setAttribute('aria-selected', showRecords ? 'true' : 'false');
  tabAboutBtn?.setAttribute('aria-selected', showRecords ? 'false' : 'true');
  setDisplay(panelRecords, showRecords ? 'block' : 'none');
  setDisplay(panelAbout, showRecords ? 'none' : 'block');
}

function setTopMenuOpen(open) {
  isTopMenuOpen = Boolean(open);
  if (isTopMenuOpen) {
    refreshRecordStats();
    setDisplay(installHint, 'none');
  }
  setDisplay(topMenuModal, isTopMenuOpen ? 'flex' : 'none');
  syncOverlays();
  if (gameState === 'gameover') {
    if (isTopMenuOpen) {
      game.pauseRendering({ renderOnce: true });
    } else {
      game.resumeRendering();
    }
  }
}

topMenuBtn?.addEventListener('click', () => setTopMenuOpen(true));
closeTopMenuBtn?.addEventListener('click', () => setTopMenuOpen(false));
topMenuModal?.addEventListener('click', (e) => {
  if (e.target === topMenuModal) setTopMenuOpen(false);
});
tabRecordsBtn?.addEventListener('click', () => setTopMenuTab('records'));
tabAboutBtn?.addEventListener('click', () => setTopMenuTab('about'));

if (muteBtn) {
  muteBtn.textContent = isMuted ? '🔇 Som: Mudo' : '🔊 Som: Ligado';
}

muteBtn?.addEventListener('click', () => {
  isMuted = !isMuted;
  sfx.setMuted(isMuted);
  safeSetStorage(MUTED_KEY, isMuted ? '1' : '0');
  if (!isMuted) {
    sfx.unlock();
  }
  muteBtn.textContent = isMuted ? '🔇 Som: Mudo' : '🔊 Som: Ligado';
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
    if (controller.jump()) {
      sfx.playJump();
    }
  },
  onSlide: () => {
    sfx.unlock();
    if (controller.slide()) {
      sfx.playSlide();
    }
  },
});

let deferredInstallPrompt = null;

function syncOverlays() {
  const isMenu = gameState === 'menu';
  const isPlaying = gameState === 'playing';
  const isOver = gameState === 'gameover';

  setDisplay(splashScreen, isMenu ? 'flex' : 'none');
  setDisplay(menuOverlay, isMenu && !isTopMenuOpen ? 'flex' : 'none');
  setDisplay(pauseOverlay, gameState === 'paused' ? 'flex' : 'none');
  setDisplay(gameOverOverlay, isOver && !isTopMenuOpen ? 'flex' : 'none');
  setDisplay(pauseBtn, isPlaying ? 'inline-flex' : 'none');

  // Ícone do Lulinha no topo serve como Menu na tela inicial e fim de corrida
  setDisplay(topMenuBtn, (isMenu || isOver) ? 'inline-flex' : 'none');
  setDisplay(scoreBadge, isPlaying || gameState === 'paused' ? 'block' : 'none');
  setDisplay(onboardingHint, isPlaying && showOnboardingHint ? 'block' : 'none');

  const canControl = isPlaying && !isTopMenuOpen;
  if (lastControlsEnabled !== canControl) {
    lastControlsEnabled = canControl;
    controls.setEnabled(canControl);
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
  if (installBtn) {
    installBtn.textContent = '📲 Instalar App';
  }
});

installBtn?.addEventListener('click', async () => {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    if (installHint) installHint.style.display = 'none';
    return;
  }
  if (installHint) {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    installHint.textContent = isStandalone
      ? 'O app LULINHA 3D já está instalado neste dispositivo!'
      : 'No celular, toque em Compartilhar (iPhone) ou no menu ⋮ do navegador (Android) e escolha "Adicionar à tela inicial".';
    installHint.style.display = 'block';
  }
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  if (installHint) {
    installHint.textContent = 'App instalado com sucesso!';
    installHint.style.display = 'block';
  }
});

function setGameState(nextState) {
  gameState = nextState;
  if (nextState !== 'playing') {
    showOnboardingHint = false;
  }
  syncOverlays();

  if (nextState === 'menu') {
    lulinha.setPaused(false);
    lulinha.setState('idle');
    lulinha.root.rotation.y = Math.PI;
    followCamera.update(1, lulinha, true);
    game.pauseRendering({ renderOnce: true });
  } else if (nextState === 'paused') {
    lulinha.setPaused(true);
    game.pauseRendering({ renderOnce: true });
  } else if (nextState === 'playing') {
    document.activeElement?.blur?.();
    lulinha.setPaused(false);
    game.resumeRendering();
  } else if (nextState === 'gameover') {
    lulinha.setPaused(false);
    if (!isTopMenuOpen) {
      game.resumeRendering();
    }
  }
}

function goToMenu() {
  setTopMenuOpen(false);
  world.reset?.();
  obstacles.reset();
  controller.resetPosition();
  lulinha.root.rotation.y = Math.PI;
  setGameState('menu');
}

function showMilestone(distMilestone, tier) {
  if (!milestoneToast) return;
  milestoneToast.textContent = `${distMilestone}m • Nível ${tier} • Sertão mais rápido!`;
  setDisplay(milestoneToast, 'block');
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

  const isFirstRun = totalRuns === 0;
  totalRuns += 1;
  safeSetStorage(TOTAL_RUNS_KEY, totalRuns);
  setDisplay(milestoneToast, 'none');

  showOnboardingHint = isFirstRun;
  if (isFirstRun && onboardingHint) {
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches;
    onboardingHint.textContent = isTouch
      ? 'Deslize ← → para trocar de pista • ↑ pula • ↓ escorrega'
      : 'Use Setas / WASD / Espaço para desviar • Esc ou P pausa';
  }

  world.speed = 16.0;
  world.reset?.();
  lulinha.setLoopPreview(false);
  lulinha.setRunSpeed(world.speed);
  obstacles.reset();
  controller.resetPosition();
  lulinha.setState('run');
  lastHudDist = 0;
  lastHudTier = 1;
  lastHudCoins = 0;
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

window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Escape') {
    if (isTopMenuOpen) {
      e.preventDefault();
      setTopMenuOpen(false);
    } else if (gameState === 'playing') {
      e.preventDefault();
      setGameState('paused');
    } else if (gameState === 'paused') {
      e.preventDefault();
      setGameState('playing');
    }
  } else if (e.code === 'KeyP' && !isTopMenuOpen) {
    if (gameState === 'playing') {
      e.preventDefault();
      setGameState('paused');
    } else if (gameState === 'paused') {
      e.preventDefault();
      setGameState('playing');
    }
  } else if ((e.code === 'Enter' || e.code === 'Space') && !isTopMenuOpen) {
    if (gameState === 'menu' || gameState === 'gameover') {
      e.preventDefault();
      startNewRun();
    }
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && gameState === 'playing') {
    setGameState('paused');
  }
});

lulinha.ready.then(() => {
  if (gameState === 'menu') {
    lulinha.root.rotation.y = Math.PI;
    lulinha.update(0.016);
    followCamera.update(1, lulinha, true);
    game.renderOnce();
  }
});

game.start((deltaTime) => {
  const isPlaying = gameState === 'playing' && !isTopMenuOpen;

  if (milestoneTimer > 0) {
    milestoneTimer -= deltaTime;
    if (milestoneTimer <= 0) {
      setDisplay(milestoneToast, 'none');
    }
  }

  if (isPlaying) {
    distance += world.speed * deltaTime;
    if (showOnboardingHint && distance >= 75) {
      showOnboardingHint = false;
      setDisplay(onboardingHint, 'none');
    }

    const tier = Math.floor(distance / 500) + 1;
    const tierFrac = (distance % 500) / 500;
    world.speed = Math.min(34, 16.0 + (tier - 1) * 2.6 + tierFrac * 1.4);
    lulinha.setRunSpeed(world.speed);

    if (tier > lastDifficultyTier) {
      lastDifficultyTier = tier;
      sfx.playMilestone();
      lulinha.triggerCelebration(1.0);
      showMilestone((tier - 1) * 500, tier);
    }

    birdTimer -= deltaTime;
    if (birdTimer <= 0) {
      sfx.playBirdCall('random');
      birdTimer = 4.5 + Math.random() * 3.2;
    }

    world.update(deltaTime, sfx);
    controller.update(deltaTime, {
      onLand: (landX) => {
        sfx.playLand();
        obstacles.emitSlideDust(landX, -0.05);
      },
      onJump: () => {
        sfx.playJump();
      },
      onSlide: () => {
        sfx.playSlide();
      },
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
        lulinha.triggerCelebration(0.45);
      },
      (obsType) => {
        sfx.playHit();
        sfx.playAnimalCollision(obsType);
        navigator.vibrate?.(60);

        const distInt = Math.floor(distance);
        const isNewRecord = distInt > bestDistance;
        if (isNewRecord) {
          bestDistance = distInt;
          safeSetStorage(RECORD_KEY, bestDistance);
        }
        if (coinsCount > bestCoins) {
          bestCoins = coinsCount;
          safeSetStorage(BEST_COINS_KEY, bestCoins);
        }
        if (tier > bestLevel) {
          bestLevel = tier;
          safeSetStorage(BEST_LEVEL_KEY, bestLevel);
        }
        refreshRecordStats();

        lulinha.setState('fall');
        lastHudDist = distInt;
        lastHudTier = tier;
        lastHudCoins = coinsCount;
        scoreBadge.textContent = `Distância: ${distInt}m • Nv ${tier} • Moedas: ${coinsCount}`;
        finalStats.textContent = `Distância: ${distInt}m • Moedas: ${coinsCount}`;
        finalRecord.textContent = isNewRecord
          ? `Novo Recorde: ${bestDistance}m!`
          : `Recorde: ${bestDistance}m`;
        setGameState('gameover');
      },
      (nearDir) => {
        lulinha.triggerNearMiss(nearDir);
        sfx.playNearMiss();
        navigator.vibrate?.(25);
      }
    );

    const distInt = Math.floor(distance);
    if (distInt !== lastHudDist || tier !== lastHudTier || coinsCount !== lastHudCoins) {
      lastHudDist = distInt;
      lastHudTier = tier;
      lastHudCoins = coinsCount;
      scoreBadge.textContent = `Distância: ${distInt}m • Nv ${tier} • Moedas: ${coinsCount}`;
    }
  } else if (gameState === 'menu') {
    lulinha.root.rotation.y = Math.PI;
    lulinha.setState('idle');
  } else if (gameState === 'gameover') {
    lulinha.setLean(0);
    lulinha.root.position.y += (0 - lulinha.root.position.y) * Math.min(1, deltaTime * 10);
  }

  lulinha.update(deltaTime);
  followCamera.update(deltaTime, lulinha, gameState === 'menu');
  if (gameState !== 'menu') {
    lulinha.root.rotation.y += (0 - lulinha.root.rotation.y) * Math.min(1, deltaTime * 12);
  }
}, { autoStart: false });

setGameState('menu');
