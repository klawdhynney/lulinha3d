import { GameEngine } from './core/GameEngine.js';
import { FollowCamera } from './core/FollowCamera.js';
import { SertaoWorld } from './world/SertaoWorld.js';
import { ObstacleManager } from './world/ObstacleManager.js';
import { LulinhaGLB } from './entities/LulinhaGLB.js';
import { LulinhaController } from './entities/LulinhaController.js';
import { TouchControls } from './input/TouchControls.js';
import { SoundFX, dbToSlider, sliderToDb } from './audio/SoundFX.js';
import { MenuNavigationController, cycleIndex } from './ui/MenuNavigation.js';
import { PointerEventTypes } from '@babylonjs/core/Events/pointerEvents.js';
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector.pure.js';
import '@babylonjs/core/Culling/ray.js';
import {
  SERTAO_ARCHETYPES,
  SERTAO_DEFAULT_SPAN_CHUNKS,
  SERTAO_REGIONS,
  SERTAO_TOTAL_TARGET_METERS,
} from './world/TrackBiomes.js';
import {
  PHASES,
  LEVELS_PER_PHASE,
  TOTAL_LEVELS,
  getStageLevel,
  getPhaseInfo,
  getRewardItemLabel,
} from './progression/StageConfig.js';
import {
  PEDRINHO_STORY,
  LORE_CATEGORIES,
  LORE_ENTRIES,
} from './lore/SertaoLoreData.js';
import {
  TUTORIAL_TARGET_DIST,
  TUTORIAL_BASE_SPEED,
  TUTORIAL_FIRST_REWARD_COINS,
  TUTORIAL_SPAWN_Z,
  TUTORIAL_SCRIPT,
  getTutorialGestureState,
} from './progression/TutorialConfig.js';

const canvas = document.getElementById('renderCanvas');
const game = new GameEngine(canvas);
const followCamera = new FollowCamera(game.camera, game.engine);

const world = new SertaoWorld(game.scene);
const obstacles = new ObstacleManager(game.scene);
const sfx = new SoundFX();
const VARIANT_KEY = 'run3d_lulinha_variant_v2';
const lulinhaVariant = (() => {
  try {
    return localStorage.getItem(VARIANT_KEY) === 'classic' ? 'classic' : 'v2';
  } catch {
    return 'v2';
  }
})();
const lulinha = new LulinhaGLB(game.scene, lulinhaVariant);
const controller = new LulinhaController(lulinha);

const RECORD_KEY = 'run3d_best_distance';
const BEST_COINS_KEY = 'run3d_best_coins';
const BEST_LEVEL_KEY = 'run3d_best_level';
const TOTAL_RUNS_KEY = 'run3d_total_runs';
const WALLET_COINS_KEY = 'run3d_wallet_coins';
const PLAYER_LEVEL_KEY = 'run3d_player_level';
const PLAYER_XP_KEY = 'run3d_player_xp';
const STOCK_KEY = 'run3d_stock_v1';
const MISSION_KEY = 'run3d_mission_v1';
const CAMPAIGN_KEY = 'run3d_campaign_v1';
const TUTORIAL_DONE_KEY = 'run3d_tutorial_done_v1';
const MUTED_KEY = 'run3d_muted';
const MUSIC_MUTED_KEY = 'run3d_music_muted';
const VOL_MASTER_DB_KEY = 'run3d_vol_master_db';
const VOL_SFX_DB_KEY = 'run3d_vol_sfx_db';
const VOL_MUSIC_DB_KEY = 'run3d_vol_music_db';
const SHAKE_STRENGTH_KEY = 'run3d_shake_strength';

const urlParams = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
const testModeParam = (urlParams.get('testMode') || '').trim().toLowerCase();
const isTestMode =
  testModeParam === 'sertao' ||
  testModeParam === 'alternating' ||
  testModeParam === 'classic' ||
  testModeParam === '1' ||
  testModeParam === 'true';
let testTrackMode =
  testModeParam === 'alternating'
    ? 'alternating'
    : testModeParam === 'classic'
      ? 'classic_only'
      : 'sertao_only';
const testInitialDistParam = Math.max(0, Number(urlParams.get('dist') || 0) || 0);
const testRegionParam = Math.max(0, Math.floor(Number(urlParams.get('region') || urlParams.get('stage') || 0) || 0));
let testFeatureIdx = 0;
let testStageJumpIdx = 0;
let lastActiveBiomeId = 'classic';

const SHIELD_DURATION = 12.0;
const MAGNET_DURATION = 8.0;
const TURBO_DURATION = 6.0;
const MILK_DURATION = 7.5;
const MOUNT_DURATION = 9.0;
const CART_DURATION = 11.0;
const DENDE_DURATION = 10.0;
const DOUBLE_JUMP_DURATION = 14.0;
const DOG_DURATION = 16.0;
const INVULN_DURATION = 1.15;

const ITEM_COSTS = {
  shield: 25,
  milk: 35,
  mount: 45,
  dende: 80,
  doubleJump: 30,
};

const RANK_TITLES = [
  'Caminhante do Sertão',
  'Cabra da Peste',
  'Vaqueiro Veloz',
  'Mestre da Caatinga',
  'Rei do Baião',
  'Lenda do Sertão',
];

function safeGetStorage(key, fallback = null) {
  try {
    const val = localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
}

function safeSetStorage(key, value) {
  if (isTestMode) return;
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Ignora erros de storage em navegação privada/restrita
  }
}

function loadStock() {
  const raw = safeGetStorage(STOCK_KEY, null);
  if (!raw) {
    // Kit inicial de sobrevivência para o jogador já poder testar os itens da mochila!
    const starter = { shield: 1, milk: 0, mount: 0, dende: 0, doubleJump: 0, dog: 0 };
    safeSetStorage(STOCK_KEY, JSON.stringify(starter));
    return starter;
  }
  try {
    const parsed = JSON.parse(raw);
    const hasDogKey = parsed && Object.prototype.hasOwnProperty.call(parsed, 'dog');
    const stockObj = {
      shield: Math.max(0, Number(parsed?.shield) || 0),
      milk: Math.max(0, Number(parsed?.milk) || 0),
      mount: Math.max(0, Number(parsed?.mount) || 0),
      dende: Math.max(0, Number(parsed?.dende) || 0),
      doubleJump: Math.max(0, Number(parsed?.doubleJump) || 0),
      dog: hasDogKey ? Math.max(0, Number(parsed?.dog) || 0) : 0,
    };
    if (!hasDogKey) {
      safeSetStorage(STOCK_KEY, JSON.stringify(stockObj));
    }
    return stockObj;
  } catch {
    return { shield: 1, milk: 0, mount: 0, dende: 0, doubleJump: 0, dog: 0 };
  }
}

const MISSION_TEMPLATES = [
  { type: 'dist', label: 'Corra {target}m no Sertão', unit: 'm', base: 300, step: 150 },
  { type: 'coins', label: 'Colete {target} moedas na trilha', unit: '🪙', base: 35, step: 20 },
  { type: 'food', label: 'Coma {target} frutas ou Acarajés', unit: '', base: 3, step: 2 },
  { type: 'dodge', label: 'Dê {target} raspadas ou quebre obstáculos', unit: '', base: 4, step: 2 },
];

function buildMissionForIndex(idx) {
  const tpl = MISSION_TEMPLATES[idx % MISSION_TEMPLATES.length];
  const cycle = Math.floor(idx / MISSION_TEMPLATES.length);
  const target = tpl.base + cycle * tpl.step;
  return { idx, type: tpl.type, target, progress: 0, unit: tpl.unit, label: tpl.label.replace('{target}', String(target)) };
}

function loadMission() {
  const raw = safeGetStorage(MISSION_KEY, null);
  if (raw) {
    try {
      const p = JSON.parse(raw);
      if (p && typeof p.idx === 'number' && typeof p.target === 'number') {
        const tpl = MISSION_TEMPLATES[p.idx % MISSION_TEMPLATES.length];
        return {
          idx: p.idx,
          type: tpl.type,
          target: Math.max(1, Number(p.target) || tpl.base),
          progress: Math.max(0, Number(p.progress) || 0),
          unit: tpl.unit,
          label: tpl.label.replace('{target}', String(Math.max(1, Number(p.target) || tpl.base))),
        };
      }
    } catch { /* fallback abaixo */ }
  }
  const initial = buildMissionForIndex(0);
  safeSetStorage(MISSION_KEY, JSON.stringify(initial));
  return initial;
}

let bestDistance = Number(safeGetStorage(RECORD_KEY, 0));
let bestCoins = Number(safeGetStorage(BEST_COINS_KEY, 0));
let bestLevel = Number(safeGetStorage(BEST_LEVEL_KEY, 1));
let totalRuns = Number(safeGetStorage(TOTAL_RUNS_KEY, 0));
let walletCoins = Number(safeGetStorage(WALLET_COINS_KEY, 0));
let playerLevel = Math.max(1, Number(safeGetStorage(PLAYER_LEVEL_KEY, 1)));
let playerXp = Math.max(0, Number(safeGetStorage(PLAYER_XP_KEY, 0)));
const stock = loadStock();
let activeMission = loadMission();

function loadCampaign() {
  const raw = safeGetStorage(CAMPAIGN_KEY, null);
  if (raw) {
    try {
      const p = JSON.parse(raw);
      const highestUnlocked = Math.max(1, Math.min(TOTAL_LEVELS, Number(p?.highestUnlocked) || 1));
      const selectedLevel = Math.max(1, Math.min(highestUnlocked, Number(p?.selectedLevel) || highestUnlocked));
      return {
        highestUnlocked,
        selectedLevel,
        activePhaseView: Math.floor((selectedLevel - 1) / LEVELS_PER_PHASE),
      };
    } catch { /* fallback abaixo */ }
  }
  const initial = { highestUnlocked: 1, selectedLevel: 1, activePhaseView: 0 };
  safeSetStorage(CAMPAIGN_KEY, JSON.stringify(initial));
  return initial;
}

const campaign = loadCampaign();
let tutorialCompleted = safeGetStorage(TUTORIAL_DONE_KEY, '0') === '1';
let tutorialMistakes = 0;
let tutorialHitType = null;
let tutorialHitTimer = 0;
let lastGestureDir = '';
let lastGestureUrgent = false;
let runMode = tutorialCompleted ? 'campaign' : 'tutorial'; // 'tutorial' | 'campaign' | 'endless'
let activeStageLevel = getStageLevel(campaign.selectedLevel);

function saveCampaign() {
  if (isTestMode) return;
  safeSetStorage(CAMPAIGN_KEY, JSON.stringify({
    highestUnlocked: campaign.highestUnlocked,
    selectedLevel: campaign.selectedLevel,
  }));
}

let coinsCount = 0;
let runCoinsCredited = 0;
let runXpEarned = 0;
let fruitsEatenInRun = 0;
let playerEnergy = 25;
let lastXpDistBucket = 0;
let distance = 0;
let lastDifficultyTier = 1;
let milestoneTimer = 0;
let bonusTimer = 0;
let birdTimer = 3.0;
let hitStopTimer = 0;
const FIXED_PHYSICS_DT = 1 / 60;
const MAX_PHYSICS_SUBSTEPS = 4;
let physicsAccumulator = 0;
function triggerHitStop(duration = 0.04) {
  if (duration > 0) {
    hitStopTimer = Math.max(hitStopTimer, duration);
  }
}

let shakeStrengthPref = Math.max(0, Math.min(1, parseFloat(safeGetStorage(SHAKE_STRENGTH_KEY, '1')) || (safeGetStorage(SHAKE_STRENGTH_KEY, '1') === '0' ? 0 : 1)));
followCamera.setShakeStrength(shakeStrengthPref);

function triggerVibrate(pattern) {
  if (shakeStrengthPref <= 0) return;
  navigator.vibrate?.(pattern);
}

function emitFeedbackTier(tier = 'small', dirX = 0) {
  if (tier === 'large') {
    triggerHitStop(0.06);
    followCamera.addTrauma(0.85);
    lulinha.triggerKnockback(dirX, 1.25);
    triggerVibrate(65);
  } else if (tier === 'medium') {
    triggerHitStop(0.045);
    followCamera.addTrauma(0.42);
    lulinha.triggerKnockback(dirX, 0.85);
    triggerVibrate(35);
  } else {
    followCamera.addTrauma(0.18);
    triggerVibrate(22);
  }
}
let shieldTimer = 0;
let magnetTimer = 0;
let turboTimer = 0;
let milkTimer = 0;
let mountTimer = 0;
let cartTimer = 0;
let dendeTimer = 0;
let doubleJumpTimer = 0;
let dogTimer = 0;
let dogBarkTimer = 0;
let nextDogArrivalDist = 1200;
let weatherCloudiness = 0;
let weatherRainTimer = 0;
let nextWeatherCheckDist = 380;
let shieldMaxDur = SHIELD_DURATION;
let magnetMaxDur = MAGNET_DURATION;
let turboMaxDur = TURBO_DURATION;
let milkMaxDur = MILK_DURATION;
let mountMaxDur = MOUNT_DURATION;
let cartMaxDur = CART_DURATION;
let dendeMaxDur = DENDE_DURATION;
let doubleJumpMaxDur = DOUBLE_JUMP_DURATION;
let dogMaxDur = DOG_DURATION;
let invulnTimer = 0;
let gameState = 'menu'; // 'menu' | 'playing' | 'paused' | 'gameover'
let isMuted = safeGetStorage(MUTED_KEY, '0') === '1';
let isMusicMuted = safeGetStorage(MUSIC_MUTED_KEY, '0') === '1';
const loadDbPref = (key, fallback) => {
  const raw = parseFloat(safeGetStorage(key, String(fallback)));
  return Number.isFinite(raw) ? raw : fallback;
};
let masterVolDb = loadDbPref(VOL_MASTER_DB_KEY, 0);
let sfxVolDb = loadDbPref(VOL_SFX_DB_KEY, -1.5);
let musicVolDb = loadDbPref(VOL_MUSIC_DB_KEY, -9.5);
sfx.setMasterVolumeDb(masterVolDb);
sfx.setSfxVolumeDb(sfxVolDb);
sfx.setMusicVolumeDb(musicVolDb);
sfx.setMuted(isMuted);
sfx.setMusicMuted(isMusicMuted);
let isTopMenuOpen = false;
let isInitialAssetsReady = false;
let showOnboardingHint = false;
let lastControlsEnabled = null;
let lastHudDist = -1;
let lastHudTier = -1;
let lastHudCoins = -1;

const splashScreen = document.getElementById('splashScreen');
const scoreBadge = document.getElementById('scoreBadge');
const onboardingHint = document.getElementById('onboardingHint');
const milestoneToast = document.getElementById('milestoneToast');
const bonusToast = document.getElementById('bonusToast');
const puBadgeDende = document.getElementById('puBadgeDende');
const puBadgeCart = document.getElementById('puBadgeCart');
const puBadgeMilk = document.getElementById('puBadgeMilk');
const puBadgeMount = document.getElementById('puBadgeMount');
const puBadgeShield = document.getElementById('puBadgeShield');
const puBadgeMagnet = document.getElementById('puBadgeMagnet');
const puBadgeTurbo = document.getElementById('puBadgeTurbo');
const puBadgeDoubleJump = document.getElementById('puBadgeDoubleJump');
const puBadgeDog = document.getElementById('puBadgeDog');
const puBadgeEnergy = document.getElementById('puBadgeEnergy');
const puBarDende = document.getElementById('puBarDende');
const puBarCart = document.getElementById('puBarCart');
const puBarMilk = document.getElementById('puBarMilk');
const puBarMount = document.getElementById('puBarMount');
const puBarShield = document.getElementById('puBarShield');
const puBarMagnet = document.getElementById('puBarMagnet');
const puBarTurbo = document.getElementById('puBarTurbo');
const puBarDoubleJump = document.getElementById('puBarDoubleJump');
const puBarDog = document.getElementById('puBarDog');
const puBarEnergy = document.getElementById('puBarEnergy');
const puEnergyText = document.getElementById('puEnergyText');
const fruitEnergyPill = document.getElementById('fruitEnergyPill');
const fruitEnergyLabel = document.getElementById('fruitEnergyLabel');
const devTestBar = document.getElementById('devTestBar');
const devTestBiomeLabel = document.getElementById('devTestBiomeLabel');
const devBtnSertao = document.getElementById('devBtnSertao');
const devBtnAlt = document.getElementById('devBtnAlt');
const devBtnStage = document.getElementById('devBtnStage');
const devBtnNextFeat = document.getElementById('devBtnNextFeat');
const devBtnCart = document.getElementById('devBtnCart');
const devBtnAnimal = document.getElementById('devBtnAnimal');
const devBtnTouch = document.getElementById('devBtnTouch');
const devTouchDebugLayer = document.getElementById('devTouchDebugLayer');
const devBtnRestart = document.getElementById('devBtnRestart');
const inventoryBar = document.getElementById('inventoryBar');
const useShieldBtn = document.getElementById('useShieldBtn');
const useMilkBtn = document.getElementById('useMilkBtn');
const useMountBtn = document.getElementById('useMountBtn');
const useDendeBtn = document.getElementById('useDendeBtn');
const useDoubleJumpBtn = document.getElementById('useDoubleJumpBtn');
const useDogBtn = document.getElementById('useDogBtn');
const invCountShield = document.getElementById('invCountShield');
const invCountMilk = document.getElementById('invCountMilk');
const invCountMount = document.getElementById('invCountMount');
const invCountDende = document.getElementById('invCountDende');
const invCountDoubleJump = document.getElementById('invCountDoubleJump');
const invCountDog = document.getElementById('invCountDog');
const missionTitleLabel = document.getElementById('missionTitleLabel');
const missionProgressBar = document.getElementById('missionProgressBar');
const missionProgressLabel = document.getElementById('missionProgressLabel');
const topMenuBtn = document.getElementById('topMenuBtn');
const topMenuModal = document.getElementById('topMenuModal');
const closeTopMenuBtn = document.getElementById('closeTopMenuBtn');
const tabRecordsBtn = document.getElementById('tabRecordsBtn');
const tabBackpackBtn = document.getElementById('tabBackpackBtn');
const tabAboutBtn = document.getElementById('tabAboutBtn');
const panelRecords = document.getElementById('panelRecords');
const panelBackpack = document.getElementById('panelBackpack');
const panelAbout = document.getElementById('panelAbout');
const statPlayerRank = document.getElementById('statPlayerRank');
const statWalletCoins = document.getElementById('statWalletCoins');
const statBestDist = document.getElementById('statBestDist');
const statBestCoins = document.getElementById('statBestCoins');
const statBestLevel = document.getElementById('statBestLevel');
const statTotalRuns = document.getElementById('statTotalRuns');
const playerLevelLabel = document.getElementById('playerLevelLabel');
const backpackWallet = document.getElementById('backpackWallet');
const playerXpBar = document.getElementById('playerXpBar');
const playerXpLabel = document.getElementById('playerXpLabel');
const stockShieldEl = document.getElementById('stockShield');
const stockMilkEl = document.getElementById('stockMilk');
const stockMountEl = document.getElementById('stockMount');
const stockDendeEl = document.getElementById('stockDende');
const stockDoubleJumpEl = document.getElementById('stockDoubleJump');
const buyShieldBtn = document.getElementById('buyShieldBtn');
const buyMilkBtn = document.getElementById('buyMilkBtn');
const buyMountBtn = document.getElementById('buyMountBtn');
const buyDendeBtn = document.getElementById('buyDendeBtn');
const buyDoubleJumpBtn = document.getElementById('buyDoubleJumpBtn');
const pauseBtn = document.getElementById('pauseBtn');
const muteBtn = document.getElementById('muteBtn');
const musicBtn = document.getElementById('musicBtn');
const modelToggleBtn = document.getElementById('modelToggleBtn');
if (modelToggleBtn) {
  modelToggleBtn.textContent = lulinhaVariant === 'v2' ? '🧑 Pedrinho: Novo (v2)' : '🧑 Pedrinho: Clássico';
  modelToggleBtn.addEventListener('click', () => {
    const next = lulinhaVariant === 'v2' ? 'classic' : 'v2';
    safeSetStorage(VARIANT_KEY, next);
    window.location.reload();
  });
}
const menuOverlay = document.getElementById('menuOverlay');
const levelCompleteOverlay = document.getElementById('levelCompleteOverlay');
const levelCompleteTitle = document.getElementById('levelCompleteTitle');
const levelCompleteStats = document.getElementById('levelCompleteStats');
const levelCompleteReward = document.getElementById('levelCompleteReward');
const nextLevelBtn = document.getElementById('nextLevelBtn');
const backMenuWinBtn = document.getElementById('backMenuWinBtn');
const levelGoalPill = document.getElementById('levelGoalPill');
const homeRankEl = document.getElementById('homeRank');
const homeWalletEl = document.getElementById('homeWallet');
const homeRareSummaryEl = document.getElementById('homeRareSummary');
const homePhaseTitle = document.getElementById('homePhaseTitle');
const homePhaseBadge = document.getElementById('homePhaseBadge');
const homeLevelGrid = document.getElementById('homeLevelGrid');
const homeLevelGoal = document.getElementById('homeLevelGoal');
const homeLevelReward = document.getElementById('homeLevelReward');
const phaseLevelsModal = document.getElementById('phaseLevelsModal');
const closePhaseModalBtn = document.getElementById('closePhaseModalBtn');
const playBtnEl = document.getElementById('playBtn');
const playEndlessBtn = document.getElementById('playEndlessBtn');
const openPhasesBtn = document.getElementById('openPhasesBtn');
const storyModeModal = document.getElementById('storyModeModal');
const closeStoryModalBtn = document.getElementById('closeStoryModalBtn');
const storyModeRecordLine = document.getElementById('storyModeRecordLine');
const storyModeStatusBadge = document.getElementById('storyModeStatusBadge');
const storyPlayBtn = document.getElementById('storyPlayBtn');
const storyTutorialBtn = document.getElementById('storyTutorialBtn');
const phaseTutorialBtn = document.getElementById('phaseTutorialBtn');
const menuTutorialBtn = document.getElementById('menuTutorialBtn');
const playStoryFromWinBtn = document.getElementById('playStoryFromWinBtn');
const tutorialProgressHud = document.getElementById('tutorialProgressHud');
const tutorialCoachFill = document.getElementById('tutorialCoachFill');
const tutorialGestureLayer = document.getElementById('tutorialGestureLayer');
const tutorialGestureBox = document.getElementById('tutorialGestureBox');
const homeLoreBtn = document.getElementById('homeLoreBtn');
const aboutOpenLoreBtn = document.getElementById('aboutOpenLoreBtn');
const lorePageOverlay = document.getElementById('lorePageOverlay');
const closeLoreBtn = document.getElementById('closeLoreBtn');
const loreSearchInput = document.getElementById('loreSearchInput');
const loreClearSearchBtn = document.getElementById('loreClearSearchBtn');
const loreTabsEl = document.getElementById('loreTabs');
const loreBodyEl = document.getElementById('loreBody');
let isPhaseModalOpen = false;
let isStoryModalOpen = false;
let isLoreOpen = false;
let activeLoreCategory = 'all';
let loreSearchQuery = '';
const pauseOverlay = document.getElementById('pauseOverlay');
const gameOverOverlay = document.getElementById('gameOverOverlay');
const finalStats = document.getElementById('finalStats');
const finalWallet = document.getElementById('finalWallet');
const finalRecord = document.getElementById('finalRecord');
const installBtn = document.getElementById('installBtn');
const installHint = document.getElementById('installHint');

function getRankTitle(lvl) {
  return RANK_TITLES[Math.min(RANK_TITLES.length - 1, Math.max(0, lvl - 1))];
}

function getXpNeeded(lvl) {
  return 120 + (lvl - 1) * 90;
}

function getPowerDurationMult() {
  const levelBonus = Math.min(0.5, (playerLevel - 1) * 0.08);
  const energyBonus = Math.min(0.45, (Math.max(0, playerEnergy - 25) / 175) * 0.45);
  return 1 + levelBonus + energyBonus;
}

function saveStock() {
  if (isTestMode) return;
  safeSetStorage(STOCK_KEY, JSON.stringify(stock));
}

function saveProgression() {
  safeSetStorage(PLAYER_LEVEL_KEY, playerLevel);
  safeSetStorage(PLAYER_XP_KEY, playerXp);
  saveStock();
}

function addXp(amount) {
  if (amount <= 0 || isTestMode) return;
  const mult = dendeTimer > 0 ? 2 : 1;
  const gained = Math.round(amount * mult);
  playerXp += gained;
  runXpEarned += gained;

  let leveledUp = false;
  let rewardLabel = '';
  while (playerXp >= getXpNeeded(playerLevel)) {
    playerXp -= getXpNeeded(playerLevel);
    playerLevel += 1;
    leveledUp = true;
    const rewardCycle = ['milk', 'mount', 'doubleJump', 'dende', 'shield'];
    const rewardKey = rewardCycle[(playerLevel - 2) % rewardCycle.length];
    stock[rewardKey] = (stock[rewardKey] || 0) + 1;
    rewardLabel =
      rewardKey === 'milk' ? '+1 🥛 Leite'
      : rewardKey === 'mount' ? '+1 🐴 Montaria'
      : rewardKey === 'doubleJump' ? '+1 🚀 Pulo Duplo'
      : rewardKey === 'dende' ? '+1 🍶 Dendê Raro'
      : '+1 👒 Escudo';
  }

  if (leveledUp) {
    saveProgression();
    sfx.playLevelUp();
    lulinha.triggerCelebration(1.0);
    showBonusToast(`⭐ Nível ${playerLevel} (${getRankTitle(playerLevel)})! ${rewardLabel}`, 2.4);
    syncInventoryBar();
    refreshRecordStats();
  }
}

function refreshRecordStats() {
  const rank = getRankTitle(playerLevel);
  const xpNeed = getXpNeeded(playerLevel);
  const bonusPct = Math.round((getPowerDurationMult() - 1) * 100);

  if (statPlayerRank) statPlayerRank.textContent = `⭐ Nv ${playerLevel} • ${rank}`;
  if (statWalletCoins) statWalletCoins.textContent = `🪙 ${walletCoins}`;
  if (statBestDist) statBestDist.textContent = `${bestDistance}m`;
  if (statBestCoins) statBestCoins.textContent = String(bestCoins);
  if (statBestLevel) statBestLevel.textContent = `Nv ${bestLevel}`;
  if (statTotalRuns) statTotalRuns.textContent = String(totalRuns);

  if (playerLevelLabel) playerLevelLabel.textContent = `⭐ Nível ${playerLevel} • ${rank}`;
  if (backpackWallet) backpackWallet.textContent = `🪙 ${walletCoins}`;
  if (playerXpBar) {
    playerXpBar.style.width = `${Math.min(100, Math.round((playerXp / xpNeed) * 100))}%`;
  }
  if (playerXpLabel) {
    playerXpLabel.textContent = `XP: ${playerXp} / ${xpNeed} • Poderes +${bonusPct}%`;
  }

  if (stockShieldEl) stockShieldEl.textContent = `x${stock.shield}`;
  if (stockMilkEl) stockMilkEl.textContent = `x${stock.milk}`;
  if (stockMountEl) stockMountEl.textContent = `x${stock.mount}`;
  if (stockDendeEl) stockDendeEl.textContent = `x${stock.dende}`;
  if (stockDoubleJumpEl) stockDoubleJumpEl.textContent = `x${stock.doubleJump}`;

  if (buyShieldBtn) buyShieldBtn.disabled = walletCoins < ITEM_COSTS.shield;
  if (buyMilkBtn) buyMilkBtn.disabled = walletCoins < ITEM_COSTS.milk;
  if (buyMountBtn) buyMountBtn.disabled = walletCoins < ITEM_COSTS.mount;
  if (buyDendeBtn) buyDendeBtn.disabled = walletCoins < ITEM_COSTS.dende;
  if (buyDoubleJumpBtn) buyDoubleJumpBtn.disabled = walletCoins < ITEM_COSTS.doubleJump;

  if (missionTitleLabel) missionTitleLabel.textContent = `🎯 Missão: ${activeMission.label}`;
  if (missionProgressBar) {
    const pct = Math.min(100, Math.round((activeMission.progress / activeMission.target) * 100));
    missionProgressBar.style.width = `${pct}%`;
  }
  if (missionProgressLabel) {
    const cur = Math.floor(activeMission.progress);
    missionProgressLabel.textContent = `${cur} / ${activeMission.target}${activeMission.unit} • Boca-preta espanta animais (tecla 6) • Estoque: x${stock.dog || 0}`;
  }
  renderHomeCampaign();
}

function renderHomeCampaign() {
  if (homeRankEl) homeRankEl.textContent = `⭐ Nv ${playerLevel} • ${getRankTitle(playerLevel)}`;
  if (homeWalletEl) homeWalletEl.textContent = `🪙 ${walletCoins}`;
  if (homeRareSummaryEl) homeRareSummaryEl.textContent = `🐕 ${stock.dog || 0} • 🍶 ${stock.dende || 0}`;

  const phaseIdx = Math.max(0, Math.min(PHASES.length - 1, campaign.activePhaseView));
  const phaseInfo = getPhaseInfo(phaseIdx);
  if (homePhaseTitle) homePhaseTitle.textContent = phaseInfo.name;
  if (homePhaseBadge) homePhaseBadge.textContent = phaseInfo.badge;

  const homePhaseBarEl = document.getElementById('homePhaseBar');
  if (homePhaseBarEl) {
    for (const btn of homePhaseBarEl.querySelectorAll('.home-phase-pill')) {
      const pIdx = Number(btn.dataset.phase);
      const firstLvlInPhase = pIdx * LEVELS_PER_PHASE + 1;
      const unlocked = firstLvlInPhase <= campaign.highestUnlocked;
      btn.classList.toggle('active', pIdx === phaseIdx);
      btn.classList.toggle('locked', !unlocked);
    }
  }

  if (homeLevelGrid) {
    const keepGridFocus = homeLevelGrid.contains(document.activeElement);
    homeLevelGrid.innerHTML = '';
    let selectedBtnEl = null;
    for (let l = 1; l <= LEVELS_PER_PHASE; l++) {
      const gLvl = phaseIdx * LEVELS_PER_PHASE + l;
      const completed = gLvl < campaign.highestUnlocked;
      const unlocked = gLvl <= campaign.highestUnlocked;
      const selected = gLvl === campaign.selectedLevel;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lvl-btn' + (completed ? ' completed' : '') + (selected ? ' selected' : '') + (!unlocked ? ' locked' : '');
      btn.textContent = unlocked ? String(l) : `🔒`;
      btn.disabled = !unlocked;
      btn.title = unlocked ? `Nível ${l} (${gLvl}/${TOTAL_LEVELS})` : `Complete os níveis anteriores`;
      btn.addEventListener('click', () => {
        campaign.selectedLevel = gLvl;
        activeStageLevel = getStageLevel(gLvl);
        saveCampaign();
        renderHomeCampaign();
      });
      if (selected) selectedBtnEl = btn;
      homeLevelGrid.appendChild(btn);
    }
    if (keepGridFocus && selectedBtnEl && !selectedBtnEl.disabled) {
      selectedBtnEl.focus({ preventScroll: true });
    }
  }

  const sel = getStageLevel(campaign.selectedLevel);
  activeStageLevel = sel;
  if (homeLevelGoal) {
    homeLevelGoal.textContent = `🎯 Nível ${sel.levelInPhase}: ${sel.targetDist}m • ${sel.targetCoins}🪙`;
  }
  if (homeLevelReward) {
    const itemTxt = getRewardItemLabel(sel.rewardItem);
    homeLevelReward.textContent = itemTxt ? `🎁 +${sel.rewardCoins}🪙 ${itemTxt}` : `🎁 +${sel.rewardCoins}🪙`;
  }
  if (playBtnEl) {
    playBtnEl.textContent = tutorialCompleted
      ? `JOGAR NÍVEL ${sel.levelInPhase}`
      : '🔒 FAÇA O TUTORIAL (500m)';
    playBtnEl.classList.toggle('btn-play-locked', !tutorialCompleted);
    playBtnEl.setAttribute('aria-disabled', tutorialCompleted ? 'false' : 'true');
  }
  renderHomeModeLocks();
}

function renderHomeModeLocks() {
  if (storyModeRecordLine) {
    storyModeRecordLine.textContent = `🏆 Recorde: ${bestDistance}m • Climas do Sertão`;
  }
  if (storyModeStatusBadge) {
    storyModeStatusBadge.textContent = tutorialCompleted ? '🔓 Liberado' : '🔒 Tutorial 500m';
  }
  if (storyPlayBtn) {
    storyPlayBtn.classList.toggle('btn-play-locked', !tutorialCompleted);
    storyPlayBtn.setAttribute('aria-disabled', tutorialCompleted ? 'false' : 'true');
    storyPlayBtn.textContent = tutorialCompleted
      ? 'JOGAR MODO HISTÓRIA'
      : '🔒 FAÇA O TUTORIAL (500m)';
  }
  if (menuTutorialBtn) {
    menuTutorialBtn.textContent = tutorialCompleted ? '🎓 Refazer Tutorial' : '🎓 Tutorial 500m';
  }
}

function pulseTutorialBtn(btn) {
  if (!btn) return;
  btn.classList.remove('is-pulsing');
  void btn.offsetWidth;
  btn.classList.add('is-pulsing');
}

function syncTutorialVisualHud(distInt) {
  const clamped = Math.max(0, Math.min(TUTORIAL_TARGET_DIST, Math.floor(distInt)));
  if (tutorialCoachFill) {
    tutorialCoachFill.style.width = `${Math.min(100, Math.round((clamped / TUTORIAL_TARGET_DIST) * 100))}%`;
  }
  const g = getTutorialGestureState({
    distanceMeters: distance,
    laneIndex: controller.laneIndex,
    playerY: lulinha.root.position.y,
    isSliding: lulinha.state === 'slide',
    hasDoubleJump: doubleJumpTimer > 0,
    hitObsType: tutorialHitType,
    hitGestureTimer: tutorialHitTimer,
  });
  const showGesture = gameState === 'playing' && !isTopMenuOpen && runMode === 'tutorial' && Boolean(g.dir);
  setDisplay(tutorialGestureLayer, showGesture ? 'flex' : 'none');
  if (g.dir && tutorialGestureBox && (g.dir !== lastGestureDir || Boolean(g.urgent) !== lastGestureUrgent)) {
    lastGestureDir = g.dir;
    lastGestureUrgent = Boolean(g.urgent);
    tutorialGestureBox.className = `gesture-box dir-${g.dir}${g.urgent ? ' is-urgent' : ''}`;
  } else if (!g.dir) {
    lastGestureDir = '';
    lastGestureUrgent = false;
  }
}

function setStoryModalOpen(open) {
  const wasOpen = isStoryModalOpen;
  isStoryModalOpen = Boolean(open);
  if (isStoryModalOpen) {
    renderHomeModeLocks();
  }
  setDisplay(storyModeModal, isStoryModalOpen ? 'flex' : 'none');
  syncOverlays();
  if (isStoryModalOpen && !wasOpen) {
    const preferred = tutorialCompleted ? storyPlayBtn : storyTutorialBtn;
    menuNav?.onContextOpened(storyModeModal, preferred || storyPlayBtn);
  } else if (!isStoryModalOpen && wasOpen) {
    menuNav?.onContextClosed();
  }
}

closeStoryModalBtn?.addEventListener('click', () => setStoryModalOpen(false));
storyModeModal?.addEventListener('click', (e) => {
  if (e.target === storyModeModal) setStoryModalOpen(false);
});

function selectPhaseInHome(pIdx) {
  const firstLvl = pIdx * LEVELS_PER_PHASE + 1;
  if (firstLvl > campaign.highestUnlocked) {
    showBonusToast(`🔒 Complete a Fase ${pIdx} para desbloquear esta fase!`, 1.6);
    return false;
  }
  campaign.activePhaseView = pIdx;
  if (Math.floor((campaign.selectedLevel - 1) / LEVELS_PER_PHASE) !== pIdx) {
    const maxInPhase = Math.min(campaign.highestUnlocked, (pIdx + 1) * LEVELS_PER_PHASE);
    campaign.selectedLevel = maxInPhase;
    saveCampaign();
  }
  if (gameState === 'menu') {
    const cloud = pIdx === 1 ? 0.35 : 0;
    game.setWeatherModifier({ cloudiness: cloud, rain: 0 });
    world.setWeather({ cloudiness: cloud, rain: 0 });
    game.setAtmosphereImmediate(pIdx);
    world.setAtmospherePhase(pIdx);
    world.setHomeMode(true, {
      phaseIndex: pIdx,
      highestPhaseUnlocked: Math.floor((campaign.highestUnlocked - 1) / LEVELS_PER_PHASE),
    });
  }
  renderHomeCampaign();
  return true;
}

function setPhaseModalOpen(open) {
  const wasOpen = isPhaseModalOpen;
  isPhaseModalOpen = Boolean(open);
  setDisplay(phaseLevelsModal, isPhaseModalOpen ? 'flex' : 'none');
  syncOverlays();
  if (isPhaseModalOpen && !wasOpen) {
    const preferred = tutorialCompleted ? playBtnEl : phaseTutorialBtn;
    menuNav?.onContextOpened(phaseLevelsModal, preferred || playBtnEl);
  } else if (!isPhaseModalOpen && wasOpen) {
    menuNav?.onContextClosed();
  }
}

closePhaseModalBtn?.addEventListener('click', () => setPhaseModalOpen(false));
phaseLevelsModal?.addEventListener('click', (e) => {
  if (e.target === phaseLevelsModal) setPhaseModalOpen(false);
});

let homePlayerRotY = 0.20;
let isDraggingHomePlayer = false;
let lastHomeDragX = 0;

// Gira o Pedrinho 3D na Home passando o dedo ou arrastando o mouse
canvas.addEventListener('pointerdown', (e) => {
  if (gameState !== 'menu' || isTopMenuOpen || isPhaseModalOpen || isStoryModalOpen || isLoreOpen) return;
  isDraggingHomePlayer = true;
  lastHomeDragX = e.clientX;
});
window.addEventListener('pointermove', (e) => {
  if (!isDraggingHomePlayer) return;
  if (gameState !== 'menu' || isTopMenuOpen || isPhaseModalOpen || isStoryModalOpen || isLoreOpen) {
    isDraggingHomePlayer = false;
    return;
  }
  const dx = e.clientX - lastHomeDragX;
  lastHomeDragX = e.clientX;
  homePlayerRotY += dx * 0.014;
  lulinha.root.rotation.y = homePlayerRotY;
});
window.addEventListener('pointerup', () => {
  isDraggingHomePlayer = false;
});
window.addEventListener('pointercancel', () => {
  isDraggingHomePlayer = false;
});

document.getElementById('homePhaseBar')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.home-phase-pill');
  if (!btn) return;
  const pIdx = Number(btn.dataset.phase);
  if (selectPhaseInHome(pIdx)) {
    sfx.unlock();
    sfx.playCoin('gold');
    setPhaseModalOpen(true);
  }
});

function saveMission() {
  safeSetStorage(MISSION_KEY, JSON.stringify(activeMission));
}

function advanceMissionProgress(type, amount) {
  if (amount <= 0 || isTestMode || activeMission.type !== type) return;
  activeMission.progress += amount;
  if (activeMission.progress >= activeMission.target) {
    stock.dog = (stock.dog || 0) + 1;
    saveStock();
    activeMission = buildMissionForIndex(activeMission.idx + 1);
    sfx.playDogBark(true);
    addXp(40);
    showBonusToast('🐕 Missão cumprida! +1 Boca-preta-sertanejo na Mochila!', 2.6);
    syncInventoryBar();
    saveMission();
    refreshRecordStats();
  }
}

function buyBackpackItem(type) {
  const cost = ITEM_COSTS[type];
  if (!cost || walletCoins < cost) return;
  const activeBefore = document.activeElement;
  sfx.unlock();
  walletCoins -= cost;
  stock[type] = (stock[type] || 0) + 1;
  safeSetStorage(WALLET_COINS_KEY, walletCoins);
  saveStock();
  sfx.playCoin();
  refreshRecordStats();
  syncInventoryBar();
  if (activeBefore && activeBefore.disabled) {
    const fallbackBuy = [buyShieldBtn, buyMilkBtn, buyMountBtn, buyDendeBtn, buyDoubleJumpBtn].find((b) => b && !b.disabled);
    (fallbackBuy || tabBackpackBtn)?.focus?.({ preventScroll: true });
  }
}

buyShieldBtn?.addEventListener('click', () => buyBackpackItem('shield'));
buyMilkBtn?.addEventListener('click', () => buyBackpackItem('milk'));
buyMountBtn?.addEventListener('click', () => buyBackpackItem('mount'));
buyDendeBtn?.addEventListener('click', () => buyBackpackItem('dende'));
buyDoubleJumpBtn?.addEventListener('click', () => buyBackpackItem('doubleJump'));

function flushRunCoinsToWallet() {
  if (isTestMode) return;
  const delta = coinsCount - runCoinsCredited;
  if (delta > 0) {
    walletCoins += delta;
    runCoinsCredited = coinsCount;
    safeSetStorage(WALLET_COINS_KEY, walletCoins);
  }
  saveProgression();
  saveMission();
  refreshRecordStats();
}

function showBonusToast(message, duration = 1.35) {
  if (!bonusToast) return;
  bonusToast.textContent = message;
  setDisplay(bonusToast, 'block');
  bonusTimer = duration;
}

function syncInventoryBar() {
  const showBar = gameState === 'playing' && !isTopMenuOpen;
  const anyItem =
    stock.shield > 0 ||
    stock.milk > 0 ||
    stock.mount > 0 ||
    stock.dende > 0 ||
    stock.doubleJump > 0 ||
    stock.dog > 0;
  setDisplay(inventoryBar, showBar && anyItem ? 'flex' : 'none');

  setDisplay(useShieldBtn, stock.shield > 0 ? 'inline-flex' : 'none');
  setDisplay(useMilkBtn, stock.milk > 0 ? 'inline-flex' : 'none');
  setDisplay(useMountBtn, stock.mount > 0 ? 'inline-flex' : 'none');
  setDisplay(useDendeBtn, stock.dende > 0 ? 'inline-flex' : 'none');
  setDisplay(useDoubleJumpBtn, stock.doubleJump > 0 ? 'inline-flex' : 'none');
  setDisplay(useDogBtn, stock.dog > 0 ? 'inline-flex' : 'none');

  if (invCountShield) invCountShield.textContent = String(stock.shield);
  if (invCountMilk) invCountMilk.textContent = String(stock.milk);
  if (invCountMount) invCountMount.textContent = String(stock.mount);
  if (invCountDende) invCountDende.textContent = String(stock.dende);
  if (invCountDoubleJump) invCountDoubleJump.textContent = String(stock.doubleJump);
  if (invCountDog) invCountDog.textContent = String(stock.dog);
}

function activatePowerup(puType, fromInventory = false, fruitInfo = null) {
  const mult = getPowerDurationMult();
  sfx.playPowerup(puType);
  lulinha.triggerCelebration(0.95);
  navigator.vibrate?.(puType === 'dende' ? [40, 20, 40] : 30);

  if (puType === 'shield') {
    if (!fromInventory && shieldTimer > 2.5) {
      stock.shield += 1;
      saveStock();
      showBonusToast('👒 +1 Escudo guardado na Mochila!', 1.5);
    } else {
      shieldMaxDur = SHIELD_DURATION * mult;
      shieldTimer = shieldMaxDur;
      showBonusToast('👒 Chapéu Escudo Ativo!', 1.5);
    }
    addXp(20);
  } else if (puType === 'magnet') {
    magnetMaxDur = MAGNET_DURATION * mult;
    magnetTimer = magnetMaxDur;
    followCamera.triggerFovPulse(0.045);
    showBonusToast('🧲 Ímã Sertanejo Ativo!', 1.5);
    addXp(18);
  } else if (puType === 'turbo') {
    turboMaxDur = TURBO_DURATION * mult;
    turboTimer = turboMaxDur;
    followCamera.triggerFovPulse(0.08);
    showBonusToast('🍊 Caju Turbo • Moedas 2×!', 1.6);
    addXp(20);
  } else if (puType === 'milk') {
    if (!fromInventory && milkTimer > 2.0) {
      stock.milk += 1;
      saveStock();
      showBonusToast('🥛 +1 Leite guardado na Mochila!', 1.5);
    } else {
      milkMaxDur = MILK_DURATION * mult;
      milkTimer = milkMaxDur;
      followCamera.triggerFovPulse(0.07);
      showBonusToast('🥛 Leite do Sertão • Quebre tudo no peito!', 1.9);
    }
    addXp(24);
  } else if (puType === 'mount') {
    if (!fromInventory && mountTimer > 2.0) {
      stock.mount += 1;
      saveStock();
      showBonusToast('🐴 +1 Montaria guardada na Mochila!', 1.5);
    } else {
      mountMaxDur = MOUNT_DURATION * mult;
      mountTimer = mountMaxDur;
      followCamera.triggerFovPulse(0.07);
      showBonusToast('🐴 Montaria Amiga • Saltando barreiras!', 1.9);
    }
    addXp(26);
  } else if (puType === 'cart') {
    if (cartTimer > 0) {
      return;
    }
    mountTimer = 0;
    cartMaxDur = CART_DURATION * mult;
    cartTimer = cartMaxDur;
    followCamera.triggerFovPulse(0.11);
    followCamera.addTrauma(0.36);
    lulinha.triggerCelebration(0.95);
    showBonusToast('🐎 ITEM LENDÁRIO! CARROÇA DO ALAZÃO!', 2.5);
    addXp(75);
  } else if (puType === 'dende') {
    if (!fromInventory && dendeTimer > 2.5) {
      stock.dende += 1;
      saveStock();
      showBonusToast('🍶 +1 Azeite de Dendê guardado na Mochila!', 1.8);
    } else {
      dendeMaxDur = DENDE_DURATION * mult;
      dendeTimer = dendeMaxDur;
      followCamera.triggerFovPulse(0.105);
      followCamera.addTrauma(0.32);
      showBonusToast('🍶 ITEM RARO! AZEITE DE DENDÊ • 3× INVENCÍVEL!', 2.3);
    }
    addXp(60);
  } else if (puType === 'doubleJump') {
    if (!fromInventory && doubleJumpTimer > 2.5) {
      stock.doubleJump += 1;
      saveStock();
      showBonusToast('🚀 +1 Foguete guardado na Mochila!', 1.5);
    } else {
      doubleJumpMaxDur = DOUBLE_JUMP_DURATION * mult;
      doubleJumpTimer = doubleJumpMaxDur;
      followCamera.triggerFovPulse(0.055);
      showBonusToast('🚀 Foguete Ativo! Pulo duplo automático!', 1.9);
    }
    addXp(22);
  } else if (puType === 'dog') {
    if (!fromInventory && dogTimer > 2.5) {
      stock.dog += 1;
      saveStock();
      showBonusToast('🐕 +1 Boca-preta guardado na Mochila!', 1.5);
    } else {
      dogMaxDur = DOG_DURATION * mult;
      dogTimer = dogMaxDur;
      dogBarkTimer = 2.1;
      sfx.playDogBark(true);
      followCamera.triggerFovPulse(0.055);
      showBonusToast('🐕 Boca-preta-sertanejo! Espantando os animais!', 2.0);
    }
    addXp(28);
  } else if (puType === 'water') {
    const prevEnergy = Math.max(10, Math.round(playerEnergy));
    const doubledEnergy = Math.min(200, prevEnergy * 2);
    playerEnergy = doubledEnergy;
    followCamera.triggerFovPulse(0.068);
    addXp(32);
    showBonusToast(`💧 Água Pura! Energia duplicada: ${prevEnergy}% → ${doubledEnergy}%!`, 2.2);
  } else if (puType === 'acaraje') {
    advanceMissionProgress('food', 1);
    const multCoin = dendeTimer > 0 ? 3 : turboTimer > 0 ? 2 : 1;
    const bonusCoins = 8 * multCoin;
    coinsCount += bonusCoins;
    fruitsEatenInRun += 1;
    playerEnergy = Math.min(200, playerEnergy + 30);
    const energyDur = 5.5 * mult;
    turboMaxDur = Math.max(turboMaxDur, energyDur);
    turboTimer = Math.min(TURBO_DURATION * mult * 1.5, Math.max(turboTimer, 0) + energyDur);
    followCamera.triggerFovPulse(0.07);
    addXp(24);
    if (fruitsEatenInRun >= 4) {
      fruitsEatenInRun = 0;
      if (shieldTimer > 2.5) {
        stock.shield += 1;
        saveStock();
        showBonusToast(`🍤 Acarajé! +30%⚡ +${bonusCoins}🪙 +1 👒 na Mochila!`, 2.0);
      } else {
        shieldMaxDur = SHIELD_DURATION * mult;
        shieldTimer = shieldMaxDur;
        showBonusToast(`🍤 Acarajé! +30%⚡ +${bonusCoins}🪙 + 👒 Escudo!`, 2.0);
      }
    } else {
      showBonusToast(`🍤 Acarajé quentinho! +30%⚡ Turbo & +${bonusCoins}🪙`, 1.7);
    }
  } else if (puType === 'fruit') {
    advanceMissionProgress('food', 1);
    const multCoin = dendeTimer > 0 ? 3 : turboTimer > 0 ? 2 : 1;
    const fruitName = fruitInfo?.name || 'Fruta do Sertão';
    const fruitEmoji = fruitInfo?.emoji || '🍈';
    const energyGain = fruitInfo?.energyBoost || 25;
    const beforeE = Math.round(playerEnergy);
    playerEnergy = Math.min(200, playerEnergy + energyGain);
    const afterE = Math.round(playerEnergy);
    const gainedE = Math.max(0, afterE - beforeE);
    const bonusCoins = (fruitInfo?.coins || 6) * multCoin;
    coinsCount += bonusCoins;
    fruitsEatenInRun += 1;
    addXp(fruitInfo?.xp || 20);
    if (fruitsEatenInRun >= 4) {
      fruitsEatenInRun = 0;
      if (shieldTimer > 2.5) {
        stock.shield += 1;
        saveStock();
        showBonusToast(`${fruitEmoji} ${fruitName}! +${gainedE}%⚡ +${bonusCoins}🪙 +1 👒 na Mochila!`, 2.0);
      } else {
        shieldMaxDur = SHIELD_DURATION * mult;
        shieldTimer = shieldMaxDur;
        showBonusToast(`${fruitEmoji} ${fruitName}! +${gainedE}%⚡ +${bonusCoins}🪙 + 👒 Escudo!`, 2.0);
      }
    } else {
      showBonusToast(`${fruitEmoji} ${fruitName}! +${gainedE}%⚡ (${afterE}%) • +${bonusCoins}🪙`, 1.6);
    }
  }

  syncPowerupHud();
  syncInventoryBar();
}

const _lastUseItemAt = {};

function _isPowerupAlreadyStrong(type) {
  if (type === 'shield') return shieldTimer > shieldMaxDur * 0.4;
  if (type === 'milk') return milkTimer > milkMaxDur * 0.4;
  if (type === 'mount') return mountTimer > mountMaxDur * 0.4 || cartTimer > 0;
  if (type === 'dende') return dendeTimer > dendeMaxDur * 0.4;
  if (type === 'doubleJump') return doubleJumpTimer > doubleJumpMaxDur * 0.4;
  if (type === 'dog') return dogTimer > dogMaxDur * 0.4;
  return false;
}

function useInventoryItem(type) {
  if (gameState !== 'playing' || isTopMenuOpen) return;
  if (!stock[type] || stock[type] <= 0) return;
  const now = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  if (_lastUseItemAt[type] && now - _lastUseItemAt[type] < 400) return;
  if (_isPowerupAlreadyStrong(type)) {
    _lastUseItemAt[type] = now;
    showBonusToast('✨ Já está ativo!', 1.0);
    return;
  }
  _lastUseItemAt[type] = now;
  sfx.unlock();
  stock[type] -= 1;
  saveStock();
  activatePowerup(type, true);
}

useShieldBtn?.addEventListener('click', () => useInventoryItem('shield'));
useMilkBtn?.addEventListener('click', () => useInventoryItem('milk'));
useMountBtn?.addEventListener('click', () => useInventoryItem('mount'));
useDendeBtn?.addEventListener('click', () => useInventoryItem('dende'));
useDoubleJumpBtn?.addEventListener('click', () => useInventoryItem('doubleJump'));
useDogBtn?.addEventListener('click', () => useInventoryItem('dog'));

function syncPowerupHud() {
  const showHud = gameState === 'playing' || gameState === 'paused';
  setDisplay(puBadgeCart, showHud && cartTimer > 0 ? 'flex' : 'none');
  setDisplay(puBadgeDende, showHud && dendeTimer > 0 ? 'flex' : 'none');
  setDisplay(puBadgeMilk, showHud && milkTimer > 0 ? 'flex' : 'none');
  setDisplay(puBadgeMount, showHud && mountTimer > 0 ? 'flex' : 'none');
  setDisplay(puBadgeShield, showHud && shieldTimer > 0 ? 'flex' : 'none');
  setDisplay(puBadgeMagnet, showHud && magnetTimer > 0 ? 'flex' : 'none');
  setDisplay(puBadgeTurbo, showHud && turboTimer > 0 ? 'flex' : 'none');
  setDisplay(puBadgeDoubleJump, showHud && doubleJumpTimer > 0 ? 'flex' : 'none');
  setDisplay(puBadgeDog, showHud && dogTimer > 0 ? 'flex' : 'none');
  const showEnergy = showHud && runMode !== 'tutorial' && playerEnergy > 0;
  setDisplay(puBadgeEnergy, showEnergy ? 'flex' : 'none');
  setDisplay(fruitEnergyPill, showHud && fruitsEatenInRun > 0 ? 'flex' : 'none');

  if (puBarCart && cartTimer > 0) {
    puBarCart.style.transform = `scaleX(${Math.max(0, Math.min(1, cartTimer / cartMaxDur)).toFixed(3)})`;
  }
  if (puBarDende && dendeTimer > 0) {
    puBarDende.style.transform = `scaleX(${Math.max(0, Math.min(1, dendeTimer / dendeMaxDur)).toFixed(3)})`;
  }
  if (puBarMilk && milkTimer > 0) {
    puBarMilk.style.transform = `scaleX(${Math.max(0, Math.min(1, milkTimer / milkMaxDur)).toFixed(3)})`;
  }
  if (puBarMount && mountTimer > 0) {
    puBarMount.style.transform = `scaleX(${Math.max(0, Math.min(1, mountTimer / mountMaxDur)).toFixed(3)})`;
  }
  if (puBarShield && shieldTimer > 0) {
    puBarShield.style.transform = `scaleX(${Math.max(0, Math.min(1, shieldTimer / shieldMaxDur)).toFixed(3)})`;
  }
  if (puBarMagnet && magnetTimer > 0) {
    puBarMagnet.style.transform = `scaleX(${Math.max(0, Math.min(1, magnetTimer / magnetMaxDur)).toFixed(3)})`;
  }
  if (puBarTurbo && turboTimer > 0) {
    puBarTurbo.style.transform = `scaleX(${Math.max(0, Math.min(1, turboTimer / turboMaxDur)).toFixed(3)})`;
  }
  if (puBarDoubleJump && doubleJumpTimer > 0) {
    puBarDoubleJump.style.transform = `scaleX(${Math.max(0, Math.min(1, doubleJumpTimer / doubleJumpMaxDur)).toFixed(3)})`;
  }
  if (puBarDog && dogTimer > 0) {
    puBarDog.style.transform = `scaleX(${Math.max(0, Math.min(1, dogTimer / dogMaxDur)).toFixed(3)})`;
  }
  if (showEnergy) {
    const ePct = Math.round(playerEnergy);
    const isSuper = ePct > 100;
    if (puEnergyText) {
      puEnergyText.textContent = isSuper ? `💧 Energia ${ePct}% (2×)` : `⚡ Energia ${ePct}%`;
    }
    if (puBarEnergy) {
      const ratio = isSuper ? ePct / 200 : ePct / 100;
      puBarEnergy.style.transform = `scaleX(${Math.max(0.05, Math.min(1, ratio)).toFixed(3)})`;
    }
    puBadgeEnergy?.classList.toggle('is-super', isSuper);
  }
  if (fruitEnergyLabel && fruitsEatenInRun > 0) {
    fruitEnergyLabel.textContent = `🍈 ${fruitsEatenInRun}/4 → 👒`;
  }
  useShieldBtn?.classList.toggle('is-active', shieldTimer > 0);
  useShieldBtn?.classList.toggle('inv-active', shieldTimer > 0);
  useMilkBtn?.classList.toggle('is-active', milkTimer > 0);
  useMilkBtn?.classList.toggle('inv-active', milkTimer > 0);
  useMountBtn?.classList.toggle('is-active', mountTimer > 0 || cartTimer > 0);
  useMountBtn?.classList.toggle('inv-active', mountTimer > 0 || cartTimer > 0);
  useDendeBtn?.classList.toggle('is-active', dendeTimer > 0);
  useDendeBtn?.classList.toggle('inv-active', dendeTimer > 0);
  useDoubleJumpBtn?.classList.toggle('is-active', doubleJumpTimer > 0);
  useDoubleJumpBtn?.classList.toggle('inv-active', doubleJumpTimer > 0);
  useDogBtn?.classList.toggle('is-active', dogTimer > 0);
  useDogBtn?.classList.toggle('inv-active', dogTimer > 0);
}

refreshRecordStats();

function setDisplay(el, value) {
  if (el && el.style.display !== value) {
    el.style.display = value;
  }
}

const TOP_MENU_TABS = ['records', 'backpack', 'about'];
let activeTopMenuTab = 'records';

function setTopMenuTab(tab) {
  activeTopMenuTab = TOP_MENU_TABS.includes(tab) ? tab : 'records';
  const showRecords = activeTopMenuTab === 'records';
  const showBackpack = activeTopMenuTab === 'backpack';
  const showAbout = activeTopMenuTab === 'about';
  tabRecordsBtn?.classList.toggle('active', showRecords);
  tabBackpackBtn?.classList.toggle('active', showBackpack);
  tabAboutBtn?.classList.toggle('active', showAbout);
  tabRecordsBtn?.setAttribute('aria-selected', showRecords ? 'true' : 'false');
  tabBackpackBtn?.setAttribute('aria-selected', showBackpack ? 'true' : 'false');
  tabAboutBtn?.setAttribute('aria-selected', showAbout ? 'true' : 'false');
  setDisplay(panelRecords, showRecords ? 'block' : 'none');
  setDisplay(panelBackpack, showBackpack ? 'block' : 'none');
  setDisplay(panelAbout, showAbout ? 'block' : 'none');
}

function setTopMenuOpen(open) {
  const wasOpen = isTopMenuOpen;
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
  if (isTopMenuOpen && !wasOpen) {
    const activeTabBtn =
      activeTopMenuTab === 'backpack' ? tabBackpackBtn
        : activeTopMenuTab === 'about' ? tabAboutBtn
          : tabRecordsBtn;
    menuNav?.onContextOpened(topMenuModal, activeTabBtn || closeTopMenuBtn);
  } else if (!isTopMenuOpen && wasOpen) {
    menuNav?.onContextClosed();
  }
}

topMenuBtn?.addEventListener('click', () => setTopMenuOpen(true));
closeTopMenuBtn?.addEventListener('click', () => setTopMenuOpen(false));
topMenuModal?.addEventListener('click', (e) => {
  if (e.target === topMenuModal) setTopMenuOpen(false);
});
tabRecordsBtn?.addEventListener('click', () => setTopMenuTab('records'));
tabBackpackBtn?.addEventListener('click', () => setTopMenuTab('backpack'));
tabAboutBtn?.addEventListener('click', () => setTopMenuTab('about'));

if (muteBtn) {
  muteBtn.textContent = isMuted ? '🔇 Som: Mudo' : '🔊 Som: Ligado';
}
if (musicBtn) {
  musicBtn.textContent = isMusicMuted ? '🎵 Baião: Off' : '🎵 Baião: Ligado';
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

musicBtn?.addEventListener('click', () => {
  isMusicMuted = !isMusicMuted;
  sfx.setMusicMuted(isMusicMuted);
  safeSetStorage(MUSIC_MUTED_KEY, isMusicMuted ? '1' : '0');
  if (!isMusicMuted && !isMuted) {
    sfx.unlock();
  }
  musicBtn.textContent = isMusicMuted ? '🎵 Baião: Off' : '🎵 Baião: Ligado';
});

const reduceShakeBtn = document.getElementById('reduceShakeBtn');
const syncShakeBtnLabel = () => {
  if (!reduceShakeBtn) return;
  reduceShakeBtn.textContent =
    shakeStrengthPref <= 0 ? '📳 Tremor: Off'
      : shakeStrengthPref < 0.8 ? '📳 Tremor: Suave'
        : '📳 Tremor: 100%';
};
syncShakeBtnLabel();
reduceShakeBtn?.addEventListener('click', () => {
  shakeStrengthPref = shakeStrengthPref >= 0.8 ? 0.4 : shakeStrengthPref > 0 ? 0 : 1.0;
  followCamera.setShakeStrength(shakeStrengthPref);
  safeSetStorage(SHAKE_STRENGTH_KEY, String(shakeStrengthPref));
  syncShakeBtnLabel();
});

const formatDbLabel = (prefix, db) => (db <= -59.5 ? `${prefix}: Mudo` : `${prefix}: ${Math.round(db)} dB`);
const bindDbSlider = (sliderId, labelId, prefix, storageKey, initialDb, setter) => {
  const slider = document.getElementById(sliderId);
  const label = document.getElementById(labelId);
  if (slider) {
    slider.value = String(Math.round(dbToSlider(initialDb) * 100));
  }
  if (label) {
    label.textContent = formatDbLabel(prefix, initialDb);
  }
  slider?.addEventListener('input', () => {
    const db = sliderToDb(Number(slider.value) / 100);
    setter(db);
    safeSetStorage(storageKey, db.toFixed(1));
    if (label) {
      label.textContent = formatDbLabel(prefix, db);
    }
    if (!isMuted && db > -59.5) {
      sfx.unlock();
    }
  });
};

bindDbSlider('masterVolSlider', 'masterVolLabel', 'Geral', VOL_MASTER_DB_KEY, masterVolDb, (db) => {
  masterVolDb = db;
  sfx.setMasterVolumeDb(db);
});
bindDbSlider('sfxVolSlider', 'sfxVolLabel', 'Efeitos', VOL_SFX_DB_KEY, sfxVolDb, (db) => {
  sfxVolDb = db;
  sfx.setSfxVolumeDb(db);
});
bindDbSlider('musicVolSlider', 'musicVolLabel', 'Baião', VOL_MUSIC_DB_KEY, musicVolDb, (db) => {
  musicVolDb = db;
  sfx.setMusicVolumeDb(db);
});

const appEl = document.getElementById('app') || canvas;
let touchDebugEnabled = false;

function projectClientToPlayerPlane(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const localX = clientX - rect.left;
  const localY = clientY - rect.top;
  const targetZ = cartTimer > 0 ? -0.9 : lulinha.root.position.z;
  const ray = game.scene.createPickingRay(localX, localY, Matrix.Identity(), game.camera);
  if (!ray || Math.abs(ray.direction.z) < 1e-4) return null;
  const t = (targetZ - ray.origin.z) / ray.direction.z;
  if (t <= 0) return null;
  return {
    x: ray.origin.x + ray.direction.x * t,
    y: ray.origin.y + ray.direction.y * t,
  };
}

function renderTouchDebugPointers(pointers, _dragId, lastGesture = null) {
  if (!devTouchDebugLayer) return;
  if (!isTestMode || !touchDebugEnabled) {
    devTouchDebugLayer.style.display = 'none';
    devTouchDebugLayer.innerHTML = '';
    return;
  }
  devTouchDebugLayer.style.display = 'block';
  const active = pointers[0] || lastGesture;
  const diagHtml = active
    ? `<div class="dev-touch-diag">Gesto: <b>${active.mode}</b> (#${active.id}) • Início (${Math.round(active.startX)},${Math.round(active.startY)}) → Atual (${Math.round(active.x)},${Math.round(active.y)}) • ${active.elapsedMs}ms • ${active.distancePx}px • ${active.velocityPxPerMs} px/ms</div>`
    : `<div class="dev-touch-diag">Toque na tela para diagnosticar gestos (PENDING / SWIPE / DRAG / TAP)</div>`;

  const dotsHtml = pointers
    .map((p) => {
      const cls = p.mode === 'DRAG' ? 'is-drag' : p.mode === 'PENDING' ? 'is-pending' : '';
      return `<div class="dev-touch-dot ${cls}" style="left:${Math.round(p.x)}px;top:${Math.round(p.y)}px;">#${p.id} ${p.mode}</div>`;
    })
    .join('');

  devTouchDebugLayer.innerHTML = diagHtml + dotsHtml;
}

const controls = new TouchControls(appEl, {
  onHitTestPlayer: (clientX, clientY) => {
    const pt = projectClientToPlayerPlane(clientX, clientY);
    if (!pt) return { hit: false };
    const playerX = lulinha.root.position.x;
    const playerY = lulinha.root.position.y;
    const hitRadiusX = cartTimer > 0 ? 1.25 : mountTimer > 0 ? 1.15 : 1.0;
    const minY = playerY - 0.50;
    const maxY = playerY + (cartTimer > 0 || mountTimer > 0 ? 2.55 : 2.30);
    if (Math.abs(pt.x - playerX) <= hitRadiusX && pt.y >= minY && pt.y <= maxY) {
      return { hit: true, grabOffsetX: playerX - pt.x };
    }
    return { hit: false };
  },
  onDragStart: () => {
    sfx.unlock();
  },
  onDragMove: (clientX, clientY, grabOffsetX, sensitivity = 1.0) => {
    const pt = projectClientToPlayerPlane(clientX, clientY);
    if (!pt) return;
    controller.setDragTargetX(pt.x * sensitivity + grabOffsetX);
  },
  onDragEnd: () => {
    controller.endDrag();
  },
  onPointersDebug: (pointers, dragId, lastGesture) => {
    renderTouchDebugPointers(pointers, dragId, lastGesture);
  },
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
  onUseItem: (type) => {
    useInventoryItem(type);
  },
});

let deferredInstallPrompt = null;

function syncOverlays() {
  const isMenu = gameState === 'menu';
  const isPlaying = gameState === 'playing';
  const isOver = gameState === 'gameover';
  const isWin = gameState === 'levelcomplete';
  const showSplash = !isInitialAssetsReady;

  setDisplay(splashScreen, showSplash ? 'flex' : 'none');
  setDisplay(menuOverlay, !showSplash && isMenu && !isTopMenuOpen && !isPhaseModalOpen && !isStoryModalOpen && !isLoreOpen ? 'flex' : 'none');
  setDisplay(storyModeModal, !showSplash && isMenu && isStoryModalOpen && !isTopMenuOpen && !isLoreOpen ? 'flex' : 'none');
  setDisplay(phaseLevelsModal, !showSplash && isMenu && isPhaseModalOpen && !isTopMenuOpen && !isLoreOpen ? 'flex' : 'none');
  setDisplay(lorePageOverlay, isLoreOpen ? 'flex' : 'none');
  setDisplay(pauseOverlay, gameState === 'paused' ? 'flex' : 'none');
  setDisplay(levelCompleteOverlay, isWin && !isTopMenuOpen && !isLoreOpen ? 'flex' : 'none');
  setDisplay(gameOverOverlay, isOver && !isTopMenuOpen && !isLoreOpen ? 'flex' : 'none');
  setDisplay(pauseBtn, !showSplash && isPlaying ? 'inline-flex' : 'none');

  // Ícone do Pedrinho no topo serve como Menu na tela inicial e fim de corrida
  setDisplay(topMenuBtn, !showSplash && !isTestMode && (isMenu || isOver || isWin) && !isLoreOpen ? 'inline-flex' : 'none');
  setDisplay(devTestBar, !showSplash && isTestMode && !isMenu ? 'flex' : 'none');
  setDisplay(scoreBadge, isPlaying || gameState === 'paused' ? 'block' : 'none');
  setDisplay(levelGoalPill, (isPlaying || gameState === 'paused') && runMode === 'campaign' ? 'block' : 'none');
  setDisplay(onboardingHint, isPlaying && showOnboardingHint ? 'block' : 'none');
  setDisplay(tutorialProgressHud, (isPlaying || gameState === 'paused') && runMode === 'tutorial' ? 'block' : 'none');
  setDisplay(tutorialGestureLayer, isPlaying && !isTopMenuOpen && runMode === 'tutorial' && lastGestureDir ? 'flex' : 'none');

  const canControl = isPlaying && !isTopMenuOpen && !isPhaseModalOpen && !isStoryModalOpen && !isLoreOpen;
  if (lastControlsEnabled !== canControl) {
    lastControlsEnabled = canControl;
    controls.setEnabled(canControl);
  }
  syncInventoryBar();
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
      ? 'O app PEDRINHO 3D já está instalado neste dispositivo!'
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
    menuNav?.clearFocusStack();
    sfx.setMusicState({ inMenu: true });
    sfx.stopMusic();
    lulinha.setPaused(false);
    obstacles.setPaused(false);
    lulinha.setState('idle');
    lulinha.root.position.set(0, 0, 0);
    homePlayerRotY = 0.20;
    lulinha.root.rotation.y = homePlayerRotY;
    const pView = Math.max(0, Math.min(PHASES.length - 1, campaign.activePhaseView));
    const cloud = pView === 1 ? 0.35 : 0;
    game.setWeatherModifier({ cloudiness: cloud, rain: 0 });
    world.setWeather({ cloudiness: cloud, rain: 0 });
    game.setAtmosphereImmediate(pView);
    world.setAtmospherePhase(pView);
    world.setHomeMode(true, {
      phaseIndex: pView,
      highestPhaseUnlocked: Math.floor((campaign.highestUnlocked - 1) / LEVELS_PER_PHASE),
    });
    followCamera.resetEffects();
    followCamera.update(1, lulinha, true);
    syncPowerupHud();
    game.resumeRendering();
  } else if (nextState === 'paused') {
    sfx.setMusicState({ inMenu: true });
    sfx.stopMusic();
    flushRunCoinsToWallet();
    lulinha.setPaused(true);
    obstacles.setPaused(true);
    syncPowerupHud();
    game.pauseRendering({ renderOnce: true });
    menuNav?.onContextOpened(pauseOverlay, document.getElementById('resumeBtn'));
  } else if (nextState === 'playing') {
    menuNav?.clearFocusStack();
    document.activeElement?.blur?.();
    lulinha.setPaused(false);
    obstacles.setPaused(false);
    sfx.startMusic();
    syncPowerupHud();
    game.resumeRendering();
  } else if (nextState === 'gameover' || nextState === 'levelcomplete') {
    sfx.stopMusic();
    lulinha.setPaused(false);
    obstacles.setPaused(false);
    syncPowerupHud();
    if (!isTopMenuOpen) {
      game.resumeRendering();
    }
    if (nextState === 'gameover') {
      menuNav?.onContextOpened(gameOverOverlay, document.getElementById('restartBtn'));
    } else {
      menuNav?.onContextOpened(levelCompleteOverlay, nextLevelBtn);
    }
  }
}

function refreshDevTestBar() {
  if (!isTestMode) return;
  if (devTestBiomeLabel) {
    const bio = world.getActiveBiome();
    const feat = world.getCurrentArchetypeLabel();
    if (bio.id === 'sertao_brabo') {
      const reg = world.getCurrentRegionInfo();
      devTestBiomeLabel.textContent = `🧪 TESTE • 🏜️ ${reg.regionBadge} • ${feat}`;
    } else {
      devTestBiomeLabel.textContent = `🧪 TESTE • 🛤️ ${feat}`;
    }
  }
  devBtnSertao?.classList.toggle('is-active', testTrackMode === 'sertao_only');
  devBtnAlt?.classList.toggle('is-active', testTrackMode === 'alternating');
}

const SERTAO_STAGE_MILESTONES = [0, 240, 480, 696, 912];

devBtnSertao?.addEventListener('click', () => {
  if (!isTestMode) return;
  testTrackMode = 'sertao_only';
  testStageJumpIdx = 0;
  startNewRun('endless');
  showBonusToast(`🏜️ Pista do Sertão (${SERTAO_TOTAL_TARGET_METERS}m)!`, 1.6);
});

devBtnAlt?.addEventListener('click', () => {
  if (!isTestMode) return;
  testTrackMode = 'alternating';
  startNewRun('endless');
  showBonusToast('🔁 Alternância: Estrada da Vila <-> Sertão!', 1.6);
});

devBtnStage?.addEventListener('click', () => {
  if (!isTestMode) return;
  testStageJumpIdx = (testStageJumpIdx + 1) % SERTAO_STAGE_MILESTONES.length;
  const targetDist = SERTAO_STAGE_MILESTONES[testStageJumpIdx];
  if (gameState !== 'playing') {
    testTrackMode = 'sertao_only';
    startNewRun('endless');
  }
  obstacles.reset();
  const reg = world.jumpToSertaoRegionMeters(targetDist);
  distance = targetDist;
  lastHudDist = targetDist;
  if (scoreBadge) {
    const t = Math.floor(distance / 500) + 1;
    scoreBadge.textContent = `Distância: ${Math.floor(distance)}m • Nv ${t} • Moedas: ${coinsCount}`;
  }
  showBonusToast(`⏭️ ${reg.badge} (${targetDist}m / ${SERTAO_TOTAL_TARGET_METERS}m)`, 1.8);
  refreshDevTestBar();
});

devBtnNextFeat?.addEventListener('click', () => {
  if (!isTestMode) return;
  const feat = SERTAO_ARCHETYPES[testFeatureIdx % SERTAO_ARCHETYPES.length];
  testFeatureIdx += 1;
  if (gameState !== 'playing') {
    testTrackMode = 'sertao_only';
    startNewRun('endless');
  }
  obstacles.reset();
  world.jumpToSertaoFeature(feat.id);
  showBonusToast(`🏔️ Trecho à frente: ${feat.label}`, 1.7);
  refreshDevTestBar();
});

devBtnCart?.addEventListener('click', () => {
  if (!isTestMode) return;
  if (gameState !== 'playing') {
    testTrackMode = 'sertao_only';
    startNewRun('endless');
  }
  if (cartTimer > 0) {
    cartTimer = 0;
    invulnTimer = Math.max(invulnTimer, 1.2);
    syncPowerupHud();
    showBonusToast('🐎 Carroça encerrada • Gameplay normal restaurado!', 1.5);
  } else {
    obstacles.spawnTestCart(controller.laneIndex + 1, 14);
    showBonusToast('🛒 Carroça Lendária posicionada à frente!', 1.5);
  }
});

const TEST_ANIMAL_TYPES = ['jararaca', 'cascavel', 'escorpiao', 'goat', 'cow', 'donkey', 'jumento_branco', 'carcara_swoop'];
let testAnimalIdx = 0;

devBtnAnimal?.addEventListener('click', () => {
  if (!isTestMode) return;
  if (gameState !== 'playing') {
    testTrackMode = 'sertao_only';
    startNewRun('endless');
  }
  const animalType = TEST_ANIMAL_TYPES[testAnimalIdx % TEST_ANIMAL_TYPES.length];
  testAnimalIdx += 1;
  obstacles.spawnTestAnimal(animalType, controller.laneIndex + 1, 18);
  showBonusToast(`🐾 Animal em teste: ${animalType}`, 1.7);
});

devBtnTouch?.addEventListener('click', () => {
  if (!isTestMode) return;
  touchDebugEnabled = !touchDebugEnabled;
  devBtnTouch.classList.toggle('is-active', touchDebugEnabled);
  renderTouchDebugPointers([]);
  showBonusToast(touchDebugEnabled ? '👆 Debug Multitoque & Arraste 3D ligado!' : '👆 Debug Multitoque desligado', 1.6);
});

devBtnRestart?.addEventListener('click', () => {
  if (!isTestMode) return;
  testFeatureIdx = 0;
  testStageJumpIdx = 0;
  startNewRun('endless');
});

function goToMenu() {
  if (isTestMode) {
    startNewRun('endless');
    return;
  }
  flushRunCoinsToWallet();
  setTopMenuOpen(false);
  shieldTimer = 0;
  magnetTimer = 0;
  turboTimer = 0;
  milkTimer = 0;
  mountTimer = 0;
  cartTimer = 0;
  dendeTimer = 0;
  doubleJumpTimer = 0;
  dogTimer = 0;
  dogBarkTimer = 0;
  nextDogArrivalDist = 1200;
  invulnTimer = 0;
  hitStopTimer = 0;
  physicsAccumulator = 0;
  bonusTimer = 0;
  fruitsEatenInRun = 0;
  playerEnergy = 25;
  setDisplay(bonusToast, 'none');
  setDisplay(milestoneToast, 'none');
  game.setBiomeWarmth(false, true);
  game.setTunnelDarkening(false, true);
  game.setAtmosphereImmediate(0);
  world.setAtmospherePhase(0);
  world.reset({ mode: 'alternating', startBiome: 'classic', classicSpanChunks: 7, sertaoSpanChunks: SERTAO_DEFAULT_SPAN_CHUNKS });
  obstacles.reset();
  controller.resetPosition(0);
  lulinha.root.rotation.y = Math.PI;
  setGameState('menu');
}

function showMilestone(distMilestone, tier) {
  if (!milestoneToast) return;
  const stageName = game.getStageName(tier);
  milestoneToast.textContent = `${distMilestone}m • Nv ${tier} • ${stageName}!`;
  setDisplay(milestoneToast, 'block');
  milestoneTimer = 2.6;
}

function startNewRun(modeOverride = null) {
  const effectiveTutorialOk = tutorialCompleted || isTestMode;
  const targetMode =
    isTestMode
      ? 'endless'
      : modeOverride === 'tutorial' || modeOverride === 'campaign' || modeOverride === 'endless'
        ? modeOverride
        : (effectiveTutorialOk ? runMode : 'tutorial');

  if (!effectiveTutorialOk && targetMode !== 'tutorial') {
    sfx.unlock();
    if (targetMode === 'campaign') {
      pulseTutorialBtn(phaseTutorialBtn);
    } else {
      pulseTutorialBtn(storyTutorialBtn);
    }
    return false;
  }

  runMode = targetMode;
  const isTutorialRun = runMode === 'tutorial';
  isPhaseModalOpen = false;
  isStoryModalOpen = false;
  activeStageLevel = getStageLevel(campaign.selectedLevel);
  sfx.unlock();
  setTopMenuOpen(false);
  coinsCount = 0;
  runCoinsCredited = 0;
  runXpEarned = 0;
  fruitsEatenInRun = 0;
  playerEnergy = isTutorialRun ? 0 : 25;
  lastXpDistBucket = 0;
  distance = 0;
  lastDifficultyTier = 1;
  milestoneTimer = 0;
  bonusTimer = 0;
  birdTimer = 2.8;
  hitStopTimer = 0;
  shieldTimer = 0;
  magnetTimer = 0;
  turboTimer = 0;
  milkTimer = 0;
  mountTimer = 0;
  cartTimer = 0;
  dendeTimer = 0;
  doubleJumpTimer = 0;
  dogTimer = 0;
  dogBarkTimer = 0;
  nextDogArrivalDist = isTutorialRun ? 99999 : 1200;
  invulnTimer = 0;
  tutorialMistakes = 0;
  tutorialHitType = null;
  tutorialHitTimer = 0;
  lastGestureDir = '';
  lastGestureUrgent = false;

  const isFirstRun = totalRuns === 0;
  if (!isTutorialRun && !isTestMode) {
    totalRuns += 1;
    safeSetStorage(TOTAL_RUNS_KEY, totalRuns);
  }
  setDisplay(milestoneToast, 'none');
  setDisplay(bonusToast, 'none');

  showOnboardingHint = !isTutorialRun && isFirstRun;
  if (showOnboardingHint && onboardingHint) {
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches;
    onboardingHint.textContent = isTouch
      ? 'Deslize ← → ↑ ↓ • Toque nos botões embaixo para usar sua Mochila!'
      : 'Setas / WASD / Espaço • Teclas 1–5 usam itens da Mochila!';
  }

  const startAtmo = runMode === 'campaign' ? activeStageLevel.phaseIndex : 0;
  weatherCloudiness = startAtmo === 1 ? 0.32 : 0;
  weatherRainTimer = 0;
  nextWeatherCheckDist = isTutorialRun ? 99999 : 380;
  world.setHomeMode(false);
  game.setWeatherModifier({ cloudiness: weatherCloudiness, rain: 0 });
  world.setWeather({ cloudiness: weatherCloudiness, rain: 0 });
  world.speed = isTutorialRun
    ? TUTORIAL_BASE_SPEED
    : runMode === 'campaign'
      ? activeStageLevel.baseSpeed
      : 16.0;
  game.setAtmosphereImmediate(startAtmo);
  world.setAtmospherePhase(startAtmo);
  followCamera.resetEffects();

  const trackProfile = isTutorialRun
    ? { mode: 'classic_only', startBiome: 'classic', classicSpanChunks: 7, sertaoSpanChunks: SERTAO_DEFAULT_SPAN_CHUNKS }
    : isTestMode
      ? {
          mode: testTrackMode,
          startBiome: testTrackMode === 'classic_only' ? 'classic' : 'sertao_brabo',
          classicSpanChunks: 4,
          sertaoSpanChunks: testTrackMode === 'alternating' ? 10 : SERTAO_DEFAULT_SPAN_CHUNKS,
        }
      : { mode: 'alternating', startBiome: 'classic', classicSpanChunks: 7, sertaoSpanChunks: SERTAO_DEFAULT_SPAN_CHUNKS };

  game.setBiomeWarmth(trackProfile.startBiome === 'sertao_brabo', true);
  game.setTunnelDarkening(false, true);
  world.reset(trackProfile);
  if (isTestMode && trackProfile.startBiome === 'sertao_brabo') {
    let initDist = testInitialDistParam;
    if (!initDist && testRegionParam >= 1) {
      const targetReg = SERTAO_REGIONS[Math.min(SERTAO_REGIONS.length - 1, testRegionParam - 1)];
      initDist = targetReg.startMeters;
    }
    if (initDist > 0) {
      world.jumpToSertaoRegionMeters(initDist);
      distance = initDist;
    }
  }
  lastActiveBiomeId = world.getActiveBiome().id;
  lulinha.setLoopPreview(false);
  lulinha.setRunSpeed(world.speed);
  obstacles.reset();
  const startGroundY = world.getGroundHeightAt(0, 0).y;
  controller.resetPosition(startGroundY);
  lulinha.setGroundContext(0, startGroundY, 0, startGroundY);
  lulinha.setState('run');
  refreshDevTestBar();
  lastHudDist = 0;
  lastHudTier = 1;
  lastHudCoins = 0;
  scoreBadge.textContent = isTutorialRun
    ? `🎓 0/${TUTORIAL_TARGET_DIST}m • 0🪙`
    : runMode === 'campaign'
      ? `${activeStageLevel.phaseShort} • Nv ${activeStageLevel.levelInPhase} • 0m • 0🪙`
      : 'Distância: 0m • Nv 1 • Moedas: 0';
  if (isTutorialRun) {
    syncTutorialVisualHud(0);
  }
  if (levelGoalPill && runMode === 'campaign') {
    levelGoalPill.textContent = `🎯 Meta: 0/${activeStageLevel.targetDist}m • 0/${activeStageLevel.targetCoins}🪙`;
  }
  syncPowerupHud();
  syncInventoryBar();
  setGameState('playing');
  sfx.playBirdCall('bem_te_vi');
  return true;
}

function completeTutorialRun() {
  const distInt = Math.floor(distance);
  const isFirstCompletion = !tutorialCompleted;
  tutorialCompleted = true;
  safeSetStorage(TUTORIAL_DONE_KEY, '1');
  flushRunCoinsToWallet();

  if (isFirstCompletion) {
    walletCoins += TUTORIAL_FIRST_REWARD_COINS;
    safeSetStorage(WALLET_COINS_KEY, walletCoins);
    addXp(35);
  } else {
    addXp(12);
  }
  refreshRecordStats();

  sfx.playLevelUp();
  lulinha.triggerCelebration(1.0);
  if (levelCompleteTitle) {
    levelCompleteTitle.textContent = '🎓 Tutorial Concluído! (500m)';
  }
  if (levelCompleteStats) {
    levelCompleteStats.textContent = `Distância: ${distInt}m • Moedas: ${coinsCount} • Tropeços: ${tutorialMistakes}`;
  }
  if (levelCompleteReward) {
    levelCompleteReward.textContent = isFirstCompletion
      ? `🔓 2 Modos Liberados! (+${TUTORIAL_FIRST_REWARD_COINS}🪙)`
      : '🏅 Treino concluído! Bom trabalho!';
  }
  if (playStoryFromWinBtn) {
    playStoryFromWinBtn.style.display = 'block';
    playStoryFromWinBtn.textContent = '🟢 MODO HISTÓRIA ▶';
  }
  if (nextLevelBtn) {
    nextLevelBtn.textContent = '🔴 MODO FASES ▶';
  }
  setGameState('levelcomplete');
}

function completeCurrentLevel() {
  const lvl = activeStageLevel;
  const distInt = Math.floor(distance);
  if (distInt > bestDistance) {
    bestDistance = distInt;
    safeSetStorage(RECORD_KEY, bestDistance);
  }
  flushRunCoinsToWallet();
  walletCoins += lvl.rewardCoins;
  safeSetStorage(WALLET_COINS_KEY, walletCoins);
  let rewardDesc = `+${lvl.rewardCoins}🪙`;
  if (lvl.rewardItem) {
    stock[lvl.rewardItem] = (stock[lvl.rewardItem] || 0) + 1;
    saveStock();
    rewardDesc += ` ${getRewardItemLabel(lvl.rewardItem)}`;
  }
  addXp(35 + lvl.phaseIndex * 15);

  if (lvl.globalLevel >= campaign.highestUnlocked && lvl.globalLevel < TOTAL_LEVELS) {
    campaign.highestUnlocked = lvl.globalLevel + 1;
  }
  if (lvl.globalLevel < TOTAL_LEVELS) {
    campaign.selectedLevel = lvl.globalLevel + 1;
    campaign.activePhaseView = Math.floor((campaign.selectedLevel - 1) / LEVELS_PER_PHASE);
  }
  saveCampaign();
  refreshRecordStats();

  sfx.playLevelUp();
  lulinha.triggerCelebration(1.0);
  if (levelCompleteTitle) {
    levelCompleteTitle.textContent = lvl.levelInPhase === LEVELS_PER_PHASE
      ? `🏆 ${lvl.phaseName} Concluída!`
      : `🎉 ${lvl.phaseShort} • Nível ${lvl.levelInPhase} Concluído!`;
  }
  if (levelCompleteStats) {
    levelCompleteStats.textContent = `Distância: ${distInt}m • Moedas na corrida: ${coinsCount}`;
  }
  if (levelCompleteReward) {
    levelCompleteReward.textContent = `🎁 Recompensa: ${rewardDesc}`;
  }
  if (playStoryFromWinBtn) {
    playStoryFromWinBtn.style.display = 'none';
  }
  if (nextLevelBtn) {
    nextLevelBtn.textContent = lvl.globalLevel < TOTAL_LEVELS ? 'PRÓXIMO NÍVEL ▶' : 'JOGAR DE NOVO ▶';
  }
  setGameState('levelcomplete');
}

storyTutorialBtn?.addEventListener('click', () => startNewRun('tutorial'));
phaseTutorialBtn?.addEventListener('click', () => startNewRun('tutorial'));
menuTutorialBtn?.addEventListener('click', () => startNewRun('tutorial'));
storyPlayBtn?.addEventListener('click', () => startNewRun('endless'));
playStoryFromWinBtn?.addEventListener('click', () => startNewRun('endless'));
playBtnEl?.addEventListener('click', () => startNewRun('campaign'));
playEndlessBtn?.addEventListener('click', () => {
  sfx.unlock();
  sfx.playCoin('gold');
  renderHomeCampaign();
  setStoryModalOpen(true);
});
openPhasesBtn?.addEventListener('click', () => {
  sfx.unlock();
  sfx.playCoin('gold');
  renderHomeCampaign();
  setPhaseModalOpen(true);
});
nextLevelBtn?.addEventListener('click', () => startNewRun('campaign'));
backMenuWinBtn?.addEventListener('click', goToMenu);
function normalizeLoreSearch(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function buildLoreFactRow(label, value) {
  const row = document.createElement('div');
  const strong = document.createElement('strong');
  strong.textContent = `${label}: `;
  row.appendChild(strong);
  row.appendChild(document.createTextNode(value));
  return row;
}

function renderLorePage() {
  if (!loreTabsEl || !loreBodyEl) return;

  const keepTabFocus = loreTabsEl.contains(document.activeElement);
  loreTabsEl.innerHTML = '';
  let activeLoreTabBtn = null;
  for (const cat of LORE_CATEGORIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isAct = activeLoreCategory === cat.id;
    btn.className = 'lore-tab-btn' + (isAct ? ' active' : '');
    btn.textContent = cat.label;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    btn.addEventListener('click', () => {
      activeLoreCategory = cat.id;
      renderLorePage();
      loreBodyEl.scrollTop = 0;
    });
    if (isAct) activeLoreTabBtn = btn;
    loreTabsEl.appendChild(btn);
  }
  if (keepTabFocus && activeLoreTabBtn) {
    activeLoreTabBtn.focus({ preventScroll: true });
  }

  const q = normalizeLoreSearch(loreSearchQuery.trim());
  setDisplay(loreClearSearchBtn, q ? 'inline-flex' : 'none');

  const pedrinhoTextBlob = normalizeLoreSearch([
    PEDRINHO_STORY.title,
    PEDRINHO_STORY.origin,
    PEDRINHO_STORY.speciesOrType,
    PEDRINHO_STORY.whereToFind,
    PEDRINHO_STORY.variantsNote,
    ...PEDRINHO_STORY.paragraphs,
  ].join(' '));
  const showPedrinho = (activeLoreCategory === 'all' || activeLoreCategory === 'pedrinho')
    && (!q || pedrinhoTextBlob.includes(q));

  const filteredEntries = LORE_ENTRIES.filter((entry) => {
    if (activeLoreCategory === 'pedrinho') return false;
    if (activeLoreCategory !== 'all' && entry.category !== activeLoreCategory) return false;
    if (!q) return true;
    const blob = normalizeLoreSearch([
      entry.title,
      entry.group,
      entry.species,
      entry.region,
      entry.where,
      entry.story,
      entry.gameplay,
    ].join(' '));
    return blob.includes(q);
  });

  loreBodyEl.innerHTML = '';

  if (showPedrinho) {
    const hero = document.createElement('article');
    hero.className = 'lore-hero-card';

    const head = document.createElement('div');
    head.className = 'lore-hero-head';
    const img = document.createElement('img');
    img.src = './icons/pedrinho-badge.png';
    img.alt = 'Pedrinho do Sertão da Bahia';
    img.className = 'lore-hero-avatar';
    const titles = document.createElement('div');
    const h3 = document.createElement('h3');
    h3.textContent = PEDRINHO_STORY.title;
    const originP = document.createElement('p');
    originP.className = 'lore-hero-origin';
    originP.textContent = PEDRINHO_STORY.origin;
    titles.appendChild(h3);
    titles.appendChild(originP);
    head.appendChild(img);
    head.appendChild(titles);
    hero.appendChild(head);

    const textWrap = document.createElement('div');
    textWrap.className = 'lore-hero-text';
    for (const para of PEDRINHO_STORY.paragraphs) {
      const p = document.createElement('p');
      p.textContent = para;
      textWrap.appendChild(p);
    }
    hero.appendChild(textWrap);

    const facts = document.createElement('div');
    facts.className = 'lore-facts';
    facts.style.marginTop = '12px';
    facts.style.marginBottom = '0';
    facts.appendChild(buildLoreFactRow('Personagem', PEDRINHO_STORY.speciesOrType));
    facts.appendChild(buildLoreFactRow('Onde encontrar', PEDRINHO_STORY.whereToFind));
    facts.appendChild(buildLoreFactRow('Visuais', PEDRINHO_STORY.variantsNote));
    hero.appendChild(facts);

    loreBodyEl.appendChild(hero);
  }

  const groupOrder = [
    { key: 'animals', heading: 'Animais, Montarias e Criaturas da Caatinga' },
    { key: 'items', heading: 'Itens, Alimentos Baianos e Poderes' },
    { key: 'world', heading: 'Paisagem, Flora, Obstáculos e Fases' },
  ];

  for (const grp of groupOrder) {
    const items = filteredEntries.filter((e) => e.category === grp.key);
    if (items.length === 0) continue;

    if (activeLoreCategory === 'all') {
      const h = document.createElement('h3');
      h.className = 'lore-section-title';
      h.textContent = grp.heading;
      loreBodyEl.appendChild(h);
    }

    for (const entry of items) {
      const card = document.createElement('article');
      card.className = 'lore-entry';

      const top = document.createElement('div');
      top.className = 'lore-entry-top';
      const titleBox = document.createElement('div');
      const h4 = document.createElement('h4');
      h4.textContent = entry.title;
      const grpLabel = document.createElement('p');
      grpLabel.className = 'lore-entry-group';
      grpLabel.textContent = entry.group;
      titleBox.appendChild(h4);
      titleBox.appendChild(grpLabel);
      const badge = document.createElement('span');
      badge.className = 'lore-entry-badge';
      badge.textContent = entry.badge;
      top.appendChild(titleBox);
      top.appendChild(badge);
      card.appendChild(top);

      const facts = document.createElement('div');
      facts.className = 'lore-facts';
      facts.appendChild(buildLoreFactRow('Espécie / Origem', entry.species));
      facts.appendChild(buildLoreFactRow('Região / Cultura', entry.region));
      facts.appendChild(buildLoreFactRow('Onde encontrar', entry.where));
      card.appendChild(facts);

      const storyP = document.createElement('p');
      storyP.className = 'lore-copy';
      const storyStrong = document.createElement('strong');
      storyStrong.textContent = 'Cultura & História: ';
      storyP.appendChild(storyStrong);
      storyP.appendChild(document.createTextNode(entry.story));
      card.appendChild(storyP);

      const gameP = document.createElement('p');
      gameP.className = 'lore-copy';
      const gameStrong = document.createElement('strong');
      gameStrong.textContent = 'No jogo: ';
      gameP.appendChild(gameStrong);
      gameP.appendChild(document.createTextNode(entry.gameplay));
      card.appendChild(gameP);

      loreBodyEl.appendChild(card);
    }
  }

  if (!showPedrinho && filteredEntries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'lore-empty';
    const msg = document.createElement('p');
    msg.textContent = `Nenhum registro encontrado para "${loreSearchQuery.trim()}".`;
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn btn-primary';
    resetBtn.textContent = 'Mostrar tudo';
    resetBtn.addEventListener('click', () => {
      loreSearchQuery = '';
      activeLoreCategory = 'all';
      if (loreSearchInput) loreSearchInput.value = '';
      renderLorePage();
    });
    empty.appendChild(msg);
    empty.appendChild(resetBtn);
    loreBodyEl.appendChild(empty);
  }
}

function setLoreOpen(open) {
  const wasOpen = isLoreOpen;
  isLoreOpen = Boolean(open);
  if (isLoreOpen) {
    renderLorePage();
    if (loreBodyEl) loreBodyEl.scrollTop = 0;
  }
  syncOverlays();
  if (isLoreOpen && !wasOpen) {
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches;
    const preferred = isTouch
      ? (loreTabsEl?.querySelector('.lore-tab-btn.active') || closeLoreBtn)
      : (loreTabsEl?.querySelector('.lore-tab-btn.active') || loreSearchInput || closeLoreBtn);
    menuNav?.onContextOpened(lorePageOverlay, preferred);
  } else if (!isLoreOpen && wasOpen) {
    menuNav?.onContextClosed();
  }
}

homeLoreBtn?.addEventListener('click', () => {
  sfx.unlock();
  setTopMenuOpen(false);
  setLoreOpen(true);
});
aboutOpenLoreBtn?.addEventListener('click', () => {
  setTopMenuOpen(false);
  setLoreOpen(true);
});
closeLoreBtn?.addEventListener('click', () => setLoreOpen(false));
lorePageOverlay?.addEventListener('click', (e) => {
  if (e.target === lorePageOverlay) setLoreOpen(false);
});
loreSearchInput?.addEventListener('input', (e) => {
  loreSearchQuery = e.target.value || '';
  renderLorePage();
});
loreClearSearchBtn?.addEventListener('click', () => {
  loreSearchQuery = '';
  if (loreSearchInput) {
    loreSearchInput.value = '';
    loreSearchInput.focus();
  }
  renderLorePage();
});
document.getElementById('restartBtn').addEventListener('click', () => startNewRun(runMode));
document.getElementById('restartPauseBtn').addEventListener('click', () => startNewRun(runMode));
document.getElementById('backMenuPauseBtn')?.addEventListener('click', goToMenu);
document.getElementById('backMenuOverBtn')?.addEventListener('click', goToMenu);
pauseBtn.addEventListener('click', () => setGameState('paused'));
document.getElementById('resumeBtn').addEventListener('click', () => setGameState('playing'));

function getActiveUiContext() {
  if (isLoreOpen) return 'lore';
  if (isTopMenuOpen) return 'topMenu';
  if (isPhaseModalOpen) return 'phaseLevels';
  if (isStoryModalOpen) return 'storyMode';
  if (gameState === 'paused') return 'pause';
  if (gameState === 'levelcomplete') return 'levelComplete';
  if (gameState === 'gameover') return 'gameOver';
  if (gameState === 'playing') return 'playing';
  return 'home';
}

function getUnlockedPhaseIndexes() {
  const out = [];
  for (let p = 0; p < PHASES.length; p++) {
    if (p * LEVELS_PER_PHASE + 1 <= campaign.highestUnlocked) {
      out.push(p);
    }
  }
  return out.length > 0 ? out : [0];
}

function stepTopMenuTab(delta, moveFocus = false) {
  const idx = TOP_MENU_TABS.indexOf(activeTopMenuTab);
  const nextTab = TOP_MENU_TABS[cycleIndex(idx, TOP_MENU_TABS.length, delta, true)];
  setTopMenuTab(nextTab);
  if (moveFocus) {
    const targetBtn =
      nextTab === 'backpack' ? tabBackpackBtn
        : nextTab === 'about' ? tabAboutBtn
          : tabRecordsBtn;
    targetBtn?.focus?.({ preventScroll: true });
  }
}

function stepPhaseView(delta, moveFocus = false) {
  const unlocked = getUnlockedPhaseIndexes();
  if (unlocked.length <= 1) return;
  const curPos = Math.max(0, unlocked.indexOf(campaign.activePhaseView));
  const nextPhase = unlocked[cycleIndex(curPos, unlocked.length, delta, true)];
  if (selectPhaseInHome(nextPhase) && moveFocus) {
    const pill = document.querySelector(`#homePhaseBar .home-phase-pill[data-phase="${nextPhase}"]`);
    pill?.focus?.({ preventScroll: true });
  }
}

function stepLoreCategory(delta, moveFocus = false) {
  const curIdx = LORE_CATEGORIES.findIndex((c) => c.id === activeLoreCategory);
  const nextCat = LORE_CATEGORIES[cycleIndex(curIdx, LORE_CATEGORIES.length, delta, true)];
  if (!nextCat) return;
  activeLoreCategory = nextCat.id;
  renderLorePage();
  if (loreBodyEl) loreBodyEl.scrollTop = 0;
  if (moveFocus) {
    loreTabsEl?.querySelector('.lore-tab-btn.active')?.focus?.({ preventScroll: true });
  }
}

var menuNav = new MenuNavigationController({
  getActiveContext: getActiveUiContext,
  getContainerForContext: (ctx) => {
    if (ctx === 'lore') return lorePageOverlay;
    if (ctx === 'topMenu') return topMenuModal;
    if (ctx === 'phaseLevels') return phaseLevelsModal;
    if (ctx === 'storyMode') return storyModeModal;
    if (ctx === 'pause') return pauseOverlay;
    if (ctx === 'levelComplete') return levelCompleteOverlay;
    if (ctx === 'gameOver') return gameOverOverlay;
    if (ctx === 'home') return appEl;
    return null;
  },
  handlers: {
    onPause: () => setGameState('paused'),
    onToggleTopMenu: () => setTopMenuOpen(!isTopMenuOpen),
    onBack: (ctx) => {
      if (ctx === 'lore') setLoreOpen(false);
      else if (ctx === 'phaseLevels') setPhaseModalOpen(false);
      else if (ctx === 'storyMode') setStoryModalOpen(false);
      else if (ctx === 'topMenu') setTopMenuOpen(false);
      else if (ctx === 'pause') setGameState('playing');
      else if (ctx === 'levelComplete' || ctx === 'gameOver') goToMenu();
    },
    onPrimaryAction: (ctx) => {
      if (ctx === 'home' || ctx === 'gameOver') {
        startNewRun(tutorialCompleted ? runMode : 'tutorial');
      }
    },
    onStepTopMenuTab: stepTopMenuTab,
    onStepPhase: stepPhaseView,
    onStepLoreCategory: stepLoreCategory,
    onClearLoreSearch: () => {
      loreSearchQuery = '';
      if (loreSearchInput) loreSearchInput.value = '';
      renderLorePage();
    },
    getLoreBody: () => loreBodyEl,
  },
});

menuNav.bindSwipeContainer(topMenuModal?.querySelector('.info-card'), (step) => stepTopMenuTab(step, false));
menuNav.bindSwipeContainer(phaseLevelsModal?.querySelector('.home-card'), (step) => stepPhaseView(step, false));
menuNav.bindSwipeContainer(lorePageOverlay?.querySelector('.lore-shell'), (step) => stepLoreCategory(step, false));

window.addEventListener('keydown', (e) => {
  menuNav.handleKeyDown(e);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && gameState === 'playing') {
    setGameState('paused');
  }
});

const finishInitialAssetLoad = () => {
  if (isInitialAssetsReady) return;
  isInitialAssetsReady = true;
  if (isTestMode) {
    startNewRun('endless');
    game.renderOnce();
  } else if (gameState === 'menu') {
    syncOverlays();
    lulinha.root.rotation.y = homePlayerRotY;
    lulinha.update(0.016);
    followCamera.update(1, lulinha, true);
    game.renderOnce();
  } else {
    syncOverlays();
  }
};

lulinha.ready.then(finishInitialAssetLoad);
setTimeout(finishInitialAssetLoad, 8000);

const _musicStatePayload = {
  speed: 16,
  isTurbo: false,
  danger: 0,
  biome: 'classic',
  rain: 0,
  inTunnel: false,
  inMenu: false,
};
const _powerupVisualsPayload = {
  shieldTimer: 0,
  magnetTimer: 0,
  turboTimer: 0,
  milkTimer: 0,
  mountTimer: 0,
  cartTimer: 0,
  dendeTimer: 0,
  dogTimer: 0,
  invulnTimer: 0,
};
const _playerGroundScratch = {};
const _dogGroundScratch = {};
const _camGroundScratch = {};
const _obsGroundScratch = {};
const _obsSegScratch = {};
const _camSegPlayerScratch = {};
const _camSegAheadScratch = {};
const _camSegBackScratch = {};
const _dogSegScratch = {};
const _waterSplashPos = new Vector3(0, 0, 0);
let _lastHudEnergyInt = -1;
let _hadActiveTimerLastStep = false;

const _controllerHooks = {
  onLand: (landX, impactStrength = 0.8) => {
    sfx.playLand(impactStrength);
    obstacles.emitSlideDust(landX, -0.05);
    if (impactStrength > 1.15) {
      followCamera.addTrauma(0.16);
    }
  },
  onJump: () => {
    sfx.playJump();
  },
  onSlide: () => {
    sfx.playSlide();
  },
};

const _obsPowerupState = {
  hasShield: false,
  hasMagnet: false,
  hasTurbo: false,
  canSmash: false,
  hasCart: false,
  isMounted: false,
  hasDog: false,
  hasDoubleJump: false,
  isTutorial: false,
  tutorialScript: null,
  tutorialHorizon: TUTORIAL_SPAWN_Z,
  phaseIndex: 0,
  aggressionLevel: 0,
  targetLaneX: 0,
  invulnerable: false,
  getGroundInfo: (zW, xW) => world.getGroundHeightAt(zW, xW, _obsGroundScratch),
  getSegmentInfo: (zW) => world.getSegmentInfoAtWorldZ(zW, _obsSegScratch),
  playerGroundY: 0,
  playerGroundInfo: _playerGroundScratch,
};

game.start((deltaTime) => {
  const isPlaying = gameState === 'playing' && !isTopMenuOpen;

  if (milestoneTimer > 0) {
    milestoneTimer -= deltaTime;
    if (milestoneTimer <= 0) {
      setDisplay(milestoneToast, 'none');
    }
  }
  if (bonusTimer > 0) {
    bonusTimer -= deltaTime;
    if (bonusTimer <= 0) {
      setDisplay(bonusToast, 'none');
    }
  }

  // Hit-stop curto de impacto (camera shake continua decaindo em tempo real)
  let simDt = deltaTime;
  if (hitStopTimer > 0) {
    hitStopTimer = Math.max(0, hitStopTimer - deltaTime);
    lulinha.setHitStopFreeze(hitStopTimer > 0);
    simDt = 0;
  } else {
    lulinha.setHitStopFreeze(false);
  }

  if (isPlaying && simDt > 0) {
    physicsAccumulator = Math.min(physicsAccumulator + simDt, FIXED_PHYSICS_DT * MAX_PHYSICS_SUBSTEPS);
    let substeps = 0;
    while (physicsAccumulator >= FIXED_PHYSICS_DT && substeps < MAX_PHYSICS_SUBSTEPS && gameState === 'playing') {
      physicsAccumulator -= FIXED_PHYSICS_DT;
      substeps += 1;
      const simDt = FIXED_PHYSICS_DT;
      controls.pollGamepad(simDt);
    const prevMilk = milkTimer;
    const prevMount = mountTimer;
    const prevCart = cartTimer;
    const prevDende = dendeTimer;

    if (shieldTimer > 0) shieldTimer = Math.max(0, shieldTimer - simDt);
    if (magnetTimer > 0) magnetTimer = Math.max(0, magnetTimer - simDt);
    if (turboTimer > 0) turboTimer = Math.max(0, turboTimer - simDt);
    if (milkTimer > 0) milkTimer = Math.max(0, milkTimer - simDt);
    if (mountTimer > 0) mountTimer = Math.max(0, mountTimer - simDt);
    if (cartTimer > 0) cartTimer = Math.max(0, cartTimer - simDt);
    if (dendeTimer > 0) dendeTimer = Math.max(0, dendeTimer - simDt);
    if (doubleJumpTimer > 0) doubleJumpTimer = Math.max(0, doubleJumpTimer - simDt);
    if (dogTimer > 0) {
      dogTimer = Math.max(0, dogTimer - simDt);
      dogBarkTimer -= simDt;
      if (dogBarkTimer <= 0 && dogTimer > 0) {
        sfx.playDogBark();
        dogBarkTimer = 2.2 + Math.random() * 1.1;
      }
    }
    if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - simDt);
    if (tutorialHitTimer > 0) tutorialHitTimer = Math.max(0, tutorialHitTimer - simDt);
    if (runMode !== 'tutorial' && playerEnergy > 20) {
      playerEnergy = Math.max(20, playerEnergy - simDt * 0.35);
    }

    // Transição segura (invulnerabilidade breve) ao encerrar Carroça Lendária, Leite Forte, Montaria ou Azeite de Dendê
    if (prevCart > 0 && cartTimer === 0) {
      invulnTimer = Math.max(invulnTimer, 1.5);
      showBonusToast('🐎 Cavalinho e Carroça se despediram!', 1.4);
    } else if (prevDende > 0 && dendeTimer === 0) {
      invulnTimer = Math.max(invulnTimer, 1.5);
    } else if (prevMount > 0 && mountTimer === 0) {
      invulnTimer = Math.max(invulnTimer, 1.2);
    } else if (prevMilk > 0 && milkTimer === 0) {
      invulnTimer = Math.max(invulnTimer, 0.9);
    }
    const anyTimerActive =
      shieldTimer > 0 || magnetTimer > 0 || turboTimer > 0 || milkTimer > 0 ||
      mountTimer > 0 || cartTimer > 0 || dendeTimer > 0 || doubleJumpTimer > 0 || dogTimer > 0;
    const energyInt = Math.round(playerEnergy);
    if (anyTimerActive || _hadActiveTimerLastStep || energyInt !== _lastHudEnergyInt) {
      _hadActiveTimerLastStep = anyTimerActive;
      _lastHudEnergyInt = energyInt;
      syncPowerupHud();
    }

    const isTutorial = runMode === 'tutorial';
    const tier = isTutorial
      ? 1
      : runMode === 'campaign'
        ? Math.max(1, activeStageLevel.phaseIndex + 1 + Math.floor(distance / 600))
        : Math.floor(distance / 500) + 1;
    const tierFrac = (distance % 500) / 500;
    const baseSpeed = isTutorial
      ? TUTORIAL_BASE_SPEED + Math.min(1.2, distance / 420)
      : runMode === 'campaign'
        ? Math.min(28, activeStageLevel.baseSpeed + Math.min(2.6, distance / 380))
        : Math.min(29, 15.2 + (tier - 1) * 1.9 + tierFrac * 1.0);
    const isDende = dendeTimer > 0;
    const isCart = cartTimer > 0;
    const isTurbo = turboTimer > 0 || isDende;
    const isMounted = mountTimer > 0;
    const canSmash = milkTimer > 0 || isDende;
    const extraSpeed = isCart ? 4.4 : isDende ? 5.2 : isMounted ? 3.0 : turboTimer > 0 ? 2.6 : milkTimer > 0 ? 1.5 : 0;
    const energySpeedBonus = !isTutorial ? (playerEnergy >= 120 ? 1.3 : playerEnergy >= 60 ? 0.65 : 0) : 0;
    world.speed = Math.min(40, baseSpeed + extraSpeed + energySpeedBonus);

    const stepMeters = world.speed * simDt;
    distance += stepMeters;
    if (!isTutorial) {
      advanceMissionProgress('dist', stepMeters);
    }
    if (!isTutorial && distance >= nextDogArrivalDist && (runMode === 'endless' || activeStageLevel.phaseIndex >= 1)) {
      nextDogArrivalDist += 1400;
      if (dogTimer < 6.0) {
        const arrivalDur = 12.0 * getPowerDurationMult();
        dogMaxDur = Math.max(dogMaxDur, arrivalDur);
        dogTimer = arrivalDur;
        dogBarkTimer = 2.1;
        sfx.playDogBark(true);
        showBonusToast('🐕 Boca-preta chegou ao seu lado para ajudar!', 2.0);
        syncPowerupHud();
      }
    }
    if (showOnboardingHint && distance >= 75) {
      showOnboardingHint = false;
      setDisplay(onboardingHint, 'none');
    }

    // Ganho contínuo de XP a cada 20m corridos
    const distBucket = Math.floor(distance / 20);
    if (distBucket > lastXpDistBucket) {
      addXp((distBucket - lastXpDistBucket) * 2);
      lastXpDistBucket = distBucket;
    }

    const nextTier = Math.floor(distance / 500) + 1;
    lulinha.setRunSpeed(world.speed);
    _musicStatePayload.speed = world.speed;
    _musicStatePayload.isTurbo = isTurbo || isCart;
    _musicStatePayload.danger = lulinha._dangerLevel || 0;
    _musicStatePayload.biome = world.getActiveBiome()?.id || 'classic';
    _musicStatePayload.rain = weatherRainTimer > 0 ? 0.85 : 0;
    _musicStatePayload.inTunnel = Boolean(world.getSegmentInfoAtWorldZ?.(0, _obsSegScratch)?.inTunnel);
    _musicStatePayload.inMenu = false;
    sfx.setMusicState(_musicStatePayload);
    followCamera.setSpeedState(world.speed, isTurbo);

    const targetAtmoStage = isTutorial
      ? 0
      : runMode === 'campaign'
        ? activeStageLevel.phaseIndex
        : nextTier - 1;
    const atmoPhase = game.updateAtmosphere(simDt, targetAtmoStage);
    if (runMode === 'endless') {
      world.setAtmospherePhase(atmoPhase);
    }

    // Clima dinâmico: dia ensolarado/nublado + chuva muito rara no Sertão!
    if (isTutorial) {
      weatherCloudiness = 0;
    } else if (weatherRainTimer > 0) {
      weatherRainTimer = Math.max(0, weatherRainTimer - simDt);
      if (weatherRainTimer === 0) {
        weatherCloudiness = (runMode === 'campaign' ? activeStageLevel.phaseIndex === 1 : nextTier % 2 === 0) ? 0.45 : 0;
        game.setWeatherModifier({ cloudiness: weatherCloudiness, rain: 0 });
        world.setWeather({ cloudiness: weatherCloudiness, rain: 0 });
      }
    } else if (distance >= nextWeatherCheckDist) {
      nextWeatherCheckDist += 380;
      if (Math.random() < 0.12) {
        weatherRainTimer = 11.0;
        weatherCloudiness = 0.85;
        game.setWeatherModifier({ cloudiness: 0.85, rain: 0.85 });
        world.setWeather({ cloudiness: 0.85, rain: 0.85 });
        showBonusToast('🌧️ Chuva rara no Sertão!', 2.2);
      } else {
        weatherCloudiness = Math.random() < 0.42 ? 0.55 : 0;
        game.setWeatherModifier({ cloudiness: weatherCloudiness, rain: 0 });
        world.setWeather({ cloudiness: weatherCloudiness, rain: 0 });
      }
    }

    if (runMode === 'endless' && nextTier > lastDifficultyTier) {
      lastDifficultyTier = nextTier;
      sfx.playMilestone();
      addXp(30);
      lulinha.triggerCelebration(1.0);
      followCamera.triggerFovPulse(0.068);
      showMilestone((nextTier - 1) * 500, nextTier);
    }

    birdTimer -= simDt;
    if (birdTimer <= 0) {
      sfx.playBirdCall('random');
      birdTimer = 4.5 + Math.random() * 3.2;
    }

    world.update(simDt, sfx);
    const activeBiome = world.getActiveBiome();
    game.setBiomeWarmth(activeBiome.id === 'sertao_brabo', false);
    game.setTunnelDarkening(Boolean(world.getSegmentInfoAtWorldZ?.(0, _obsSegScratch)?.inTunnel), false);
    if (activeBiome.id !== lastActiveBiomeId) {
      lastActiveBiomeId = activeBiome.id;
      if (!isTutorial && bonusTimer <= 0) {
        showBonusToast(
          activeBiome.id === 'sertao_brabo'
            ? '🏜️ Estrada do Sertão Nordestino!'
            : '🛤️ Voltando à Estrada da Vila!',
          2.0
        );
      }
    }

    const playerGroundInfo = world.getGroundHeightAt(0, lulinha.root.position.x, _playerGroundScratch);
    const dogSideX = lulinha.root.position.x + (lulinha.root.position.x > 1.4 ? -0.95 : 0.95);
    const dogGroundInfo = world.getGroundHeightAt(1.05, dogSideX, _dogGroundScratch);
    const pSegInfo = world.getSegmentInfoAtWorldZ?.(0, _camSegPlayerScratch);
    const dSegInfo = world.getSegmentInfoAtWorldZ?.(1.05, _dogSegScratch);
    const isRiverCrossing =
      (pSegInfo?.archetype === 'sertao_rio_pinguela' && pSegInfo.zLocal >= 3.0 && pSegInfo.zLocal <= 21.0) ||
      (dSegInfo?.archetype === 'sertao_rio_pinguela' && dSegInfo.zLocal >= 3.0 && dSegInfo.zLocal <= 21.0);

    controller.setMounted(isMounted);
    controller.setDoubleJumpEnabled(doubleJumpTimer > 0);
    controller.update(simDt, _controllerHooks, playerGroundInfo.y);

    const playerAboveGround = controller.getHeightAboveGround();
    lulinha.setGroundContext(
      playerAboveGround,
      playerGroundInfo.y,
      playerGroundInfo.slope,
      dogGroundInfo.y,
      isRiverCrossing
    );
    if (playerGroundInfo.inShallowWater && playerAboveGround < 0.16 && Math.random() < simDt * 18) {
      _waterSplashPos.set(lulinha.root.position.x, playerGroundInfo.y + 0.08, 0);
      obstacles.emitCoinBurst(_waterSplashPos, 'blue');
    }

    _powerupVisualsPayload.shieldTimer = shieldTimer;
    _powerupVisualsPayload.magnetTimer = magnetTimer;
    _powerupVisualsPayload.turboTimer = turboTimer;
    _powerupVisualsPayload.milkTimer = milkTimer;
    _powerupVisualsPayload.mountTimer = mountTimer;
    _powerupVisualsPayload.cartTimer = cartTimer;
    _powerupVisualsPayload.dendeTimer = dendeTimer;
    _powerupVisualsPayload.dogTimer = dogTimer;
    _powerupVisualsPayload.invulnTimer = invulnTimer;
    lulinha.setPowerupVisuals(_powerupVisualsPayload);

    _obsPowerupState.hasShield = shieldTimer > 0;
    _obsPowerupState.hasMagnet = magnetTimer > 0 || isDende;
    _obsPowerupState.hasTurbo = isTurbo;
    _obsPowerupState.canSmash = canSmash;
    _obsPowerupState.hasCart = isCart;
    _obsPowerupState.isMounted = isMounted;
    _obsPowerupState.hasDog = dogTimer > 0;
    _obsPowerupState.hasDoubleJump = doubleJumpTimer > 0;
    _obsPowerupState.isTutorial = isTutorial;
    _obsPowerupState.tutorialScript = isTutorial ? TUTORIAL_SCRIPT : null;
    _obsPowerupState.phaseIndex = isTutorial ? 0 : isTestMode ? 2 : runMode === 'campaign' ? activeStageLevel.phaseIndex : Math.floor(distance / 500);
    _obsPowerupState.aggressionLevel = isTutorial ? 0 : isTestMode ? 0.72 : runMode === 'campaign' ? activeStageLevel.aggressionLevel : Math.min(1, distance / 2000);
    _obsPowerupState.targetLaneX = controller.laneIndex * controller.laneWidth;
    _obsPowerupState.invulnerable = invulnTimer > 0;
    _obsPowerupState.playerGroundY = playerGroundInfo.y;
    _obsPowerupState.playerGroundInfo = playerGroundInfo;

    obstacles.update(
      simDt,
      world.speed,
      distance,
      lulinha,
      sfx,
      (coinValue = 1, coinTier = 'gold') => {
        const mult = isDende ? 3 : turboTimer > 0 ? 2 : 1;
        const gain = Math.max(1, Number(coinValue) || 1) * mult;
        coinsCount += gain;
        const xpByTier = { gold: 2, blue: 4, green: 6, purple: 9, red: 12 };
        addXp(xpByTier[coinTier] || 2);
        advanceMissionProgress('coins', 1);
        sfx.playCoin(coinTier);
        lulinha.triggerCelebration(coinTier === 'gold' ? 0.45 : 0.68);
        if (coinTier === 'red') {
          showBonusToast(`❤️ Rubi +${gain}🪙`, 1.15);
        } else if (coinTier === 'purple') {
          showBonusToast(`💜 Ametista +${gain}🪙`, 1.05);
        } else if (bonusTimer <= 0 && coinTier === 'green') {
          showBonusToast(`💚 Esmeralda +${gain}🪙`, 0.9);
        } else if (bonusTimer <= 0 && coinTier === 'blue') {
          showBonusToast(`🔷 Safira +${gain}🪙`, 0.85);
        }
      },
      (obsType) => {
        if (isTutorial) {
          tutorialMistakes += 1;
          tutorialHitType = obsType;
          tutorialHitTimer = 1.65;
          invulnTimer = 1.65;
          emitFeedbackTier('medium', -controller.laneIndex);
          sfx.playShieldBreak();
          sfx.playAnimalCollision(obsType);
          syncTutorialVisualHud(Math.floor(distance));
          return;
        }
        emitFeedbackTier('large', -controller.laneIndex);
        sfx.playHit();
        if (obsType === 'jararaca') {
          sfx.playSnakeBite();
        } else {
          sfx.playAnimalCollision(obsType);
        }
        navigator.vibrate?.(65);

        const distInt = Math.floor(distance);
        const isNewRecord = !isTestMode && distInt > bestDistance;
        if (!isTestMode) {
          if (isNewRecord) {
            bestDistance = distInt;
            safeSetStorage(RECORD_KEY, bestDistance);
          }
          if (coinsCount > bestCoins) {
            bestCoins = coinsCount;
            safeSetStorage(BEST_COINS_KEY, bestCoins);
          }
          if (nextTier > bestLevel) {
            bestLevel = nextTier;
            safeSetStorage(BEST_LEVEL_KEY, bestLevel);
          }
          flushRunCoinsToWallet();
          refreshRecordStats();
        }

        shieldTimer = 0;
        magnetTimer = 0;
        turboTimer = 0;
        milkTimer = 0;
        mountTimer = 0;
        cartTimer = 0;
        dendeTimer = 0;
        doubleJumpTimer = 0;
        dogTimer = 0;
        invulnTimer = 0;
        lulinha.setPowerupVisuals({
          shieldTimer: 0,
          magnetTimer: 0,
          turboTimer: 0,
          milkTimer: 0,
          mountTimer: 0,
          cartTimer: 0,
          dendeTimer: 0,
          dogTimer: 0,
          invulnTimer: 0,
        });
        lulinha.setState('fall');
        lastHudDist = distInt;
        lastHudTier = nextTier;
        lastHudCoins = coinsCount;
        scoreBadge.textContent = `Distância: ${distInt}m • Nv ${nextTier} • Moedas: ${coinsCount}`;
        const hitPrefixMap = {
          jararaca: '🐍 A Jararaca-da-seca te picou! ',
          cascavel: '🐍 A Cascavel deu o bote! ',
          escorpiao: '🦂 O Escorpião Amarelo te ferroou! ',
          jumento_branco: '🐴 O Jumento Branco empacou na frente! ',
          donkey: '🐴 O Burro empacou na frente! ',
          cow: '🐄 A Vaca Sertaneja fechou a passagem! ',
          goat: '🐐 O Bode deu uma cabeçada! ',
          carcara_swoop: '🦅 O Carcará deu um rasante! ',
          rock: '🪨 Você tropeçou na pedra do Sertão! ',
          hole: '🕳️ Você caiu no buraco da estrada! ',
          cactus_low: '🌵 Você bateu no cacto baixo! ',
          mandacaru: '🌵 Você bateu no Mandacaru alto! ',
          porteira: '🚧 Você bateu na porteira de madeira! ',
          branch: '🌿 Você bateu no galho de árvore! ',
          raiz_retorcida: '🪵 Você tropeçou na raiz retorcida! ',
          lama_atolada: '🟤 Você escorregou na lama do caminho! ',
          passagem_rochosa: '🪨 Você bateu na passagem rochosa baixa! ',
          rocha_sertao: '🪨 Uma formação rochosa fechou o caminho! ',
          tronco_caido: '🪵 Você tropeçou no tronco caído na estrada! ',
          erosao_buraco: '🕳️ Você caiu na erosão do caminho! ',
          carroca_velha: '🛒 Você bateu na carroça parada na estrada! ',
          rio_fundo: '🌊 Você caiu no córrego fundo — passe pela pinguela! ',
        };
        const hitPrefix = hitPrefixMap[obsType] || '💥 Você bateu em um obstáculo! ';
        finalStats.textContent = `${hitPrefix}${distInt}m • Moedas: ${coinsCount} • +${runXpEarned} XP`;
        if (finalWallet) {
          finalWallet.textContent = isTestMode
            ? '🧪 MODO DE TESTE • Progressão normal preservada'
            : `🪙 Carteira: ${walletCoins} • ⭐ Nv ${playerLevel} (${getRankTitle(playerLevel)})`;
        }
        finalRecord.textContent = isTestMode
          ? 'Toque em Reiniciar ou use a barra de teste!'
          : isNewRecord
            ? `Novo Recorde: ${bestDistance}m!`
            : `Recorde: ${bestDistance}m`;
        setGameState('gameover');
      },
      (nearDir) => {
        const multCoin = isDende ? 3 : turboTimer > 0 ? 2 : 1;
        const bonus = 5 * multCoin;
        coinsCount += bonus;
        addXp(12);
        advanceMissionProgress('dodge', 1);
        lulinha.triggerNearMiss(nearDir);
        followCamera.addTrauma(0.24);
        sfx.playNearMiss();
        showBonusToast(`+${bonus} moedas! Raspada!`, 1.1);
        triggerVibrate(25);
      },
      _obsPowerupState,
      (puType, fruitInfo) => {
        activatePowerup(puType, false, fruitInfo);
      },
      (absorbedType) => {
        shieldTimer = 0;
        invulnTimer = INVULN_DURATION;
        emitFeedbackTier('medium', -controller.laneIndex);
        followCamera.addTrauma(0.22);
        sfx.playShieldBreak();
        sfx.playAnimalStartled(absorbedType);
        showBonusToast('👒 Escudo absorveu o impacto!', 1.4);
        syncPowerupHud();
      },
      (smashedType, isCartSmash = false) => {
        const smashCoins = isCartSmash ? 5 : isDende ? 6 : 3;
        coinsCount += smashCoins;
        addXp(isCartSmash ? 16 : isDende ? 18 : 12);
        advanceMissionProgress('dodge', 1);
        triggerHitStop(isCartSmash ? 0.036 : 0.030);
        followCamera.addTrauma(isCartSmash ? 0.42 : 0.36);
        lulinha.triggerKnockback(0, isCartSmash ? 0.55 : 0.70);
        if (isCartSmash) {
          sfx.playCartSmash();
        } else {
          sfx.playObstacleSmash();
        }
        sfx.playAnimalStartled(smashedType);
        triggerVibrate(35);
        showBonusToast(
          isDende ? `🔥 Dendê rompeu! +${smashCoins}🪙` : `💥 Quebrou no peito! +${smashCoins}🪙`,
          0.95
        );
      },
      (isRocketBoost = false) => {
        const forceMult = isMounted ? 1.26 : isRocketBoost ? 1.15 : 1.0;
        if (controller.jump(forceMult)) {
          if (isRocketBoost) {
            sfx.playRocketBoost(false);
            followCamera.triggerFovPulse(0.04);
          } else {
            sfx.playJump();
            if (isMounted) {
              sfx.playHorseSnort();
            }
          }
        }
      },
      () => {
        followCamera.addTrauma(0.18);
        showBonusToast('🐍 Cuidado! A Jararaca tá atrás!', 1.8);
      },
      () => {
        const dodgeBonus = isDende ? 9 : turboTimer > 0 ? 6 : 3;
        coinsCount += dodgeBonus;
        addXp(15);
        sfx.playCoin();
        showBonusToast(`💨 Despistou a Jararaca! +${dodgeBonus}🪙`, 1.4);
      },
      () => {
        const multCoin = dendeTimer > 0 ? 3 : turboTimer > 0 ? 2 : 1;
        const scareCoins = 3 * multCoin;
        coinsCount += scareCoins;
        addXp(10);
        showBonusToast(`🐕 Boca-preta espantou! +${scareCoins}🪙`, 1.1);
      }
    );

    const distInt = Math.floor(distance);
    if (distInt !== lastHudDist || nextTier !== lastHudTier || coinsCount !== lastHudCoins) {
      lastHudDist = distInt;
      lastHudTier = nextTier;
      lastHudCoins = coinsCount;
      scoreBadge.textContent = isTutorial
        ? `🎓 ${Math.min(TUTORIAL_TARGET_DIST, distInt)}/${TUTORIAL_TARGET_DIST}m • ${coinsCount}🪙`
        : runMode === 'campaign'
          ? `${activeStageLevel.phaseShort} • Nv ${activeStageLevel.levelInPhase} • ${distInt}m • ${coinsCount}🪙`
          : `Distância: ${distInt}m • Nv ${nextTier} • Moedas: ${coinsCount}`;
      if (levelGoalPill && runMode === 'campaign') {
        const dOk = distInt >= activeStageLevel.targetDist ? '✅' : '';
        const cOk = coinsCount >= activeStageLevel.targetCoins ? '✅' : '';
        levelGoalPill.textContent = `🎯 ${distInt}/${activeStageLevel.targetDist}m${dOk} • ${coinsCount}/${activeStageLevel.targetCoins}🪙${cOk}`;
      }
    }
    if (isTestMode && distInt !== lastHudDist) {
      refreshDevTestBar();
    }
    if (isTutorial) {
      syncTutorialVisualHud(distInt);
    }
    if (isTutorial && gameState === 'playing' && distance >= TUTORIAL_TARGET_DIST) {
      completeTutorialRun();
    } else if (
      runMode === 'campaign' &&
      gameState === 'playing' &&
      distance >= activeStageLevel.targetDist &&
      coinsCount >= activeStageLevel.targetCoins
    ) {
      completeCurrentLevel();
    }
    }
    if (gameState === 'playing') {
      controller.applyVisualInterpolation(physicsAccumulator / FIXED_PHYSICS_DT);
    }
  } else if (gameState === 'menu') {
    physicsAccumulator = 0;
    lulinha.root.rotation.y = homePlayerRotY;
    lulinha.setState('idle');
    if (simDt > 0) {
      world.updateHome(simDt);
    }
  } else if (gameState === 'gameover' && simDt > 0) {
    lulinha.setLean(0);
    lulinha.root.position.y += (0 - lulinha.root.position.y) * Math.min(1, simDt * 10);
  }

  if (simDt > 0) {
    lulinha.update(simDt);
  }
  let camGroundInfo = null;
  if (gameState === 'playing') {
    camGroundInfo = world.getGroundHeightAt(0, lulinha.root.position.x, _camGroundScratch);
    const sNow = world.getSegmentInfoAtWorldZ?.(0, _camSegPlayerScratch);
    const sAhead = world.getSegmentInfoAtWorldZ?.(7.0, _camSegAheadScratch);
    const sBack = world.getSegmentInfoAtWorldZ?.(-7.8, _camSegBackScratch);
    const isInTunnelNow = Boolean(
      camGroundInfo.inTunnel ||
      (sNow?.archetype === 'sertao_tunel_pedra' && sNow.zLocal >= 1.2 && sNow.zLocal <= 22.8) ||
      (sAhead?.archetype === 'sertao_tunel_pedra' && sAhead.zLocal >= 1.2 && sAhead.zLocal <= 22.8) ||
      (sBack?.archetype === 'sertao_tunel_pedra' && sBack.zLocal >= 1.2 && sBack.zLocal <= 22.8)
    );
    camGroundInfo.inTunnel = isInTunnelNow;
    camGroundInfo.groundY = camGroundInfo.y;
  }
  followCamera.update(simDt, lulinha, gameState === 'menu', deltaTime, camGroundInfo);
  if (gameState !== 'menu' && simDt > 0) {
    lulinha.root.rotation.y += (0 - lulinha.root.rotation.y) * Math.min(1, simDt * 12);
  }
}, { autoStart: false });

setGameState('menu');
