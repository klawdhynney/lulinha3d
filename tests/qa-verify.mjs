import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  PHASES,
  STAGE_LEVELS,
  TOTAL_LEVELS,
} from '../src/progression/StageConfig.js';
import {
  TUTORIAL_TARGET_DIST,
  TUTORIAL_BASE_SPEED,
  TUTORIAL_SPAWN_Z,
  TUTORIAL_SCRIPT,
  getTutorialGestureState,
  getTutorialHitDirection,
} from '../src/progression/TutorialConfig.js';

globalThis.self = globalThis;
globalThis.OffscreenCanvas = class {
  constructor(w, h) {
    this.width = w;
    this.height = h;
  }
  getContext() {
    return new Proxy(
      {},
      {
        get: (_, key) => {
          if (key === 'measureText') return () => ({ width: 10 });
          if (key === 'createLinearGradient' || key === 'createRadialGradient') {
            return () => ({ addColorStop: () => {} });
          }
          return () => {};
        },
      }
    );
  }
};

vm.runInThisContext(fs.readFileSync(path.resolve('public/meshopt_decoder.js'), 'utf8'));
await globalThis.MeshoptDecoder.ready;

const { NullEngine, Scene, SceneLoader, TransformNode, Vector3, MeshoptCompression } = await import('@babylonjs/core');
await import('@babylonjs/loaders/glTF/2.0/glTFLoader.js');
await import('@babylonjs/loaders/glTF/2.0/Extensions/EXT_meshopt_compression.js');
await import('@babylonjs/loaders/glTF/2.0/Extensions/KHR_mesh_quantization.js');
await import('@babylonjs/loaders/glTF/2.0/Extensions/EXT_texture_webp.js');

MeshoptCompression.Configuration.decoder.url = 'data:text/javascript,';
MeshoptCompression._Default = {
  decodeGltfBufferAsync: (src, count, stride, mode, filter) =>
    globalThis.MeshoptDecoder.decodeGltfBufferAsync(count, stride, src, mode, filter),
};

const { ObstacleManager } = await import('../src/world/ObstacleManager.js');
const { SERTAO_FRUITS } = await import('../src/world/SertaoFruits.js');
const { SertaoWorld } = await import('../src/world/SertaoWorld.js');
const {
  SERTAO_ARCHETYPES,
  SERTAO_DEFAULT_SPAN_CHUNKS,
  SERTAO_REGIONS,
  SERTAO_TOTAL_TARGET_METERS,
  evaluateSegmentTerrain,
  BiomeDirector,
} = await import('../src/world/TrackBiomes.js');
const { LulinhaGLB } = await import('../src/entities/LulinhaGLB.js');
const { PEDRINHO_STORY, LORE_CATEGORIES, LORE_ENTRIES } = await import('../src/lore/SertaoLoreData.js');

console.log('1) Checking asset sizes and source hygiene...');
const glbFiles = fs.readdirSync('public/models').filter((f) => f.endsWith('.glb'));
const totalModelBytes = glbFiles.reduce((s, f) => s + fs.statSync(path.join('public/models', f)).size, 0);
const totalModelMB = totalModelBytes / (1024 * 1024);
assert.ok(totalModelMB < 8.0, `Expected models < 8.0 MB, got ${totalModelMB.toFixed(2)} MB`);
assert.ok(!fs.existsSync('public/models/lulinha_antigo.glb'), 'Duplicate lulinha_antigo.glb should be removed');
assert.ok(fs.existsSync('public/meshopt_decoder.js'), 'Self-hosted meshopt_decoder.js missing');

const srcFiles = [
  'src/main.js',
  'src/core/GameEngine.js',
  'src/core/FollowCamera.js',
  'src/entities/LulinhaGLB.js',
  'src/world/ObstacleManager.js',
  'src/world/SertaoWorld.js',
  'src/world/SertaoVisualBuilders.js',
  'src/world/TrackBiomes.js',
  'src/progression/StageConfig.js',
];
for (const file of srcFiles) {
  const txt = fs.readFileSync(file, 'utf8');
  assert.ok(!txt.includes('alwaysSelectAsActiveMesh'), `${file} still contains alwaysSelectAsActiveMesh`);
  assert.ok(!txt.includes('lulinha_antigo'), `${file} still references lulinha_antigo`);
  assert.ok(!txt.includes('🦘'), `${file} still contains deprecated 🦘 emoji (must be 🚀)`);
}
assert.ok(!fs.readFileSync('index.html', 'utf8').includes('🦘'), 'index.html still contains deprecated 🦘 emoji');
assert.ok(!fs.readFileSync('src/lore/SertaoLoreData.js', 'utf8').includes('🦘'), 'SertaoLoreData.js still contains deprecated 🦘 emoji');
assert.ok(!fs.readFileSync('src/main.js', 'utf8').includes('casinha'), 'src/main.js still contains stale "casinha"');
console.log(`   OK: ${glbFiles.length} GLBs = ${totalModelMB.toFixed(2)} MB, 0 alwaysSelectAsActiveMesh, 🚀 UI clean.`);

console.log('2) Checking 80 campaign levels...');
assert.equal(TOTAL_LEVELS, 80);
assert.equal(STAGE_LEVELS.length, 80);
for (const lvl of STAGE_LEVELS) {
  assert.ok(lvl.targetDist >= 300 && lvl.targetDist <= 1000, `Out-of-range dist on level ${lvl.globalLevel}: ${lvl.targetDist}`);
  assert.ok(lvl.targetCoins >= 12 && lvl.targetCoins <= 65, `Out-of-range coins on level ${lvl.globalLevel}: ${lvl.targetCoins}`);
}
console.log('   OK: all 80 levels within 300m..1000m and 12..63 coins.');

console.log('3) Verifying Meshopt GLB decoding + Tatu orientation in Babylon NullEngine...');
const eng = new NullEngine();
const scene = new Scene(eng);
const world = new SertaoWorld(scene);
const obsMgr = new ObstacleManager(scene);
const player = new LulinhaGLB(scene, 'classic');

assert.equal(world.segments.length, 6);
assert.equal(obsMgr.obstacles.length > 0, true);
assert.equal(obsMgr.powerups.length > 0, true);

for (const f of [
  'obs_cactus_low.glb',
  'obs_rock.glb',
  'obs_hole.glb',
  'env_house.glb',
  'tatu.glb',
  'lulinha.glb',
  'vaca.glb',
  'asa_branca.glb',
  'cascavel.glb',
  'jararaca.glb',
  'pu_shield.glb',
  'pu_magnet.glb',
  'pu_milk.glb',
  'pu_mount.glb',
  'pu_dende.glb',
  'pu_turbo.glb',
  'pu_doubleJump.glb',
  'pu_dog.glb',
  'pu_acaraje.glb',
  'pu_water.glb',
  'pu_fruit.glb',
]) {
  const data = fs.readFileSync(path.join('public/models', f));
  const res = await SceneLoader.ImportMeshAsync('', '', 'data:;base64,' + data.toString('base64'), scene, undefined, '.glb');
  assert.ok(res.meshes.length >= 2, `${f} failed to decode meshes`);
  if (f === 'jararaca.glb') {
    const jClips = new Set(res.animationGroups.map((g) => g.name.toLowerCase()));
    for (const clip of ['repouso', 'locomocao', 'alerta', 'ataque', 'recuperacao']) {
      assert.ok(jClips.has(clip), `jararaca.glb missing Blender animation clip '${clip}'`);
    }
  }
  if (f === 'lulinha.glb') {
    assert.equal(res.animationGroups.length, 5, 'lulinha.glb should keep 5 animation clips');
    const mt = res.meshes.find((m) => m.morphTargetManager)?.morphTargetManager?.numTargets || 0;
    assert.equal(mt, 6, 'lulinha.glb should preserve all 6 facial morph targets');
  }
  if (f === 'asa_branca.glb') {
    const clipNames = res.animationGroups.map((g) => g.name.toLowerCase());
    assert.ok(clipNames.some((n) => n.includes('perch')), 'asa_branca.glb missing Perched animation');
    assert.ok(clipNames.some((n) => n.includes('fly')), 'asa_branca.glb missing Fly animation');
  }
  if (f === 'cascavel.glb') {
    const tnNames = new Set(res.transformNodes.map((t) => t.name));
    for (const bone of ['Root', 'HeadNeck', 'TailBase', 'RattleTip']) {
      assert.ok(tnNames.has(bone), `cascavel.glb missing bone ${bone}`);
    }
  }
  if (f === 'pu_fruit.glb') {
    assert.equal(SERTAO_FRUITS.length, 15, 'Expected all 15 Sertão fruit definitions');
    const allNames = new Set([
      ...res.transformNodes.map((t) => t.name),
      ...res.meshes.map((m) => m.name),
    ]);
    for (const fruitDef of SERTAO_FRUITS) {
      assert.ok(allNames.has(fruitDef.nodeName), `pu_fruit.glb missing node ${fruitDef.nodeName}`);
    }
  }
}

// Verify Tatu alignment formula used in ObstacleManager.js
const tatuRoot = new TransformNode('testTatuRoot', scene);
const tatuOrient = new TransformNode('testTatuOrient', scene);
tatuOrient.parent = tatuRoot;
const tatuRes = await SceneLoader.ImportMeshAsync(
  '',
  '',
  'data:;base64,' + fs.readFileSync('public/models/tatu.glb').toString('base64'),
  scene,
  undefined,
  '.glb'
);
tatuRes.meshes[0].parent = tatuOrient;
const tatuMesh = tatuRes.meshes.find((m) => m.getTotalVertices() > 0);
for (const [curX, curZ] of [
  [1.15, 0.45],
  [-1.15, 0.45],
]) {
  tatuRoot.position.set(curX, 0, curZ);
  tatuRoot.rotation.y = Math.atan2(-curZ, curX);
  tatuOrient.rotation.z = 0;
  tatuRoot.computeWorldMatrix(true);
  tatuOrient.computeWorldMatrix(true);
  tatuMesh.computeWorldMatrix(true);
  const snoutWorld = Vector3.TransformNormal(new Vector3(1, 0, 0), tatuMesh.getWorldMatrix()).normalize();
  const toHole = new Vector3(-curX, 0, -curZ).normalize();
  const dot = Vector3.Dot(snoutWorld, toHole);
  assert.ok(dot > 0.999, `Tatu snout misaligned for (${curX}, ${curZ}): dot=${dot}`);
  tatuOrient.rotation.z = 0.85;
  tatuOrient.computeWorldMatrix(true);
  tatuMesh.computeWorldMatrix(true);
  const diveDir = Vector3.TransformNormal(new Vector3(1, 0, 0), tatuMesh.getWorldMatrix()).normalize();
  assert.ok(diveDir.y < -0.5, `Tatu dive pitch should point downward (y < -0.5), got ${diveDir.y}`);
}
console.log('   OK: Meshopt decoding, morph targets, and Tatu orientation verified.');

console.log('4) Running real ObstacleManager simulation across Phases 1..4...');
const dummyPlayer = {
  root: { position: new Vector3(0, 0, 0) },
  setDangerLevel() {},
  triggerCelebration() {},
};
const dummySfx = new Proxy({}, { get: () => () => {} });
const VENOM = new Set(['jararaca', 'escorpiao', 'cascavel']);

let phase1FruitSpawns = 0;
let phase1Lvl1FruitRuns = 0;

for (const gLvl of [1, 10, 20, 21, 40, 41, 60, 61, 80]) {
  const cfg = STAGE_LEVELS[gLvl - 1];
  const runs = 40;
  let passRuns = 0;
  let sumSpawnedCoins = 0;
  let sumHoles = 0;
  let minWaveGapSeen = Infinity;
  const venomSeen = new Set();

  for (let r = 0; r < runs; r++) {
    obsMgr.reset();
    let dist = 0;
    const prevActiveCoins = new Set();
    const prevActiveHoles = new Set();
    const prevActivePowerups = new Set();
    const seenObs = new Set();
    let lastWaveSpawnDist = null;
    let holesCount = 0;
    let coinValueSpawned = 0;
    let waterCountInRun = 0;
    let fruitCountInRun = 0;
    const dt = 0.05;

    while (dist < cfg.targetDist) {
      dist += cfg.baseSpeed * dt;
      obsMgr.update(
        dt,
        cfg.baseSpeed,
        dist,
        dummyPlayer,
        dummySfx,
        () => {},
        () => {},
        () => {},
        {
          hasShield: false,
          hasMagnet: false,
          hasTurbo: false,
          canSmash: false,
          isMounted: false,
          hasDog: false,
          phaseIndex: cfg.phaseIndex,
          aggressionLevel: cfg.aggressionLevel,
          targetLaneX: 0,
          invulnerable: true,
        }
      );

      let newWaveSpawnedHere = false;
      for (const c of obsMgr.coins) {
        if (c.active) {
          if (!prevActiveCoins.has(c)) {
            prevActiveCoins.add(c);
            coinValueSpawned += c.value || 1;
          }
        } else {
          prevActiveCoins.delete(c);
        }
      }
      for (const p of obsMgr.powerups) {
        if (p.active) {
          if (!prevActivePowerups.has(p)) {
            prevActivePowerups.add(p);
            if (p.type === 'water') waterCountInRun++;
            if (p.type === 'fruit') fruitCountInRun++;
          }
        } else {
          prevActivePowerups.delete(p);
        }
      }
      for (const o of obsMgr.obstacles) {
        if (o.active) {
          assert.notEqual(o.type, 'aranha_armadeira', 'aranha_armadeira must be removed');
          assert.notEqual(o.type, 'enxame_abelhas', 'enxame_abelhas must be removed');
          assert.ok(!o.hasWebSpider && !o.hasBeeSwarm, 'Overhead spider/bee traps must be removed');
          if (!seenObs.has(o)) {
            seenObs.add(o);
            newWaveSpawnedHere = true;
          }
          if (VENOM.has(o.type)) venomSeen.add(o.type);
          if (o.type === 'hole' && !prevActiveHoles.has(o)) {
            prevActiveHoles.add(o);
            holesCount++;
          }
        } else {
          seenObs.delete(o);
          prevActiveHoles.delete(o);
        }
      }
      if (newWaveSpawnedHere) {
        if (lastWaveSpawnDist !== null) {
          minWaveGapSeen = Math.min(minWaveGapSeen, dist - lastWaveSpawnDist);
        }
        lastWaveSpawnDist = dist;
      }
    }

    assert.ok(
      waterCountInRun <= 1,
      `Level ${gLvl} run #${r} spawned ${waterCountInRun} water bottles (max 1 allowed)`
    );
    if (cfg.phaseIndex === 0) {
      phase1FruitSpawns += fruitCountInRun;
      if (gLvl === 1 && fruitCountInRun > 0) phase1Lvl1FruitRuns++;
    }

    sumSpawnedCoins += coinValueSpawned;
    sumHoles += holesCount;
    if (coinValueSpawned >= cfg.targetCoins) passRuns++;
  }

  if (cfg.phaseIndex === 0) {
    assert.equal(venomSeen.size, 0, `Phase 1 leaked venomous animals: ${[...venomSeen].join(', ')}`);
  } else if (cfg.phaseIndex >= 2) {
    assert.ok(venomSeen.size >= 3, `Phase ${cfg.phaseIndex + 1} should include all 3 venomous obstacles`);
  }

  const minTimeGap = minWaveGapSeen / cfg.baseSpeed;
  assert.ok(
    minWaveGapSeen >= 26.5 && minTimeGap >= 1.35,
    `P${cfg.phaseIndex + 1} L${cfg.levelInPhase} wave spacing too tight: ${minWaveGapSeen.toFixed(1)}m (${minTimeGap.toFixed(2)}s at ${cfg.baseSpeed}m/s)`
  );

  const avgCoins = sumSpawnedCoins / runs;
  const passPct = Math.round((passRuns * 100) / runs);
  assert.ok(
    passPct >= 90 && avgCoins >= cfg.targetCoins * 1.4,
    `P${cfg.phaseIndex + 1} L${cfg.levelInPhase} insufficient coin margin: avg ${avgCoins.toFixed(1)} vs target ${cfg.targetCoins} (${passPct}%)`
  );
  console.log(
    `   P${cfg.phaseIndex + 1} L${String(cfg.levelInPhase).padEnd(2)} | ${cfg.targetDist}m/${cfg.targetCoins}🪙 | avg: ${avgCoins.toFixed(1)}🪙 | minGap: ${minWaveGapSeen.toFixed(1)}m (${minTimeGap.toFixed(2)}s) | holes: ${(sumHoles / runs).toFixed(1)} | pass: ${passPct}% | venom: ${venomSeen.size}`
  );
}

console.log('5) Verifying Phase 1 rare fruit spawn, Water <=1 cap, & Auto Rocket Double-Jump...');
assert.ok(phase1FruitSpawns >= 1, `Expected rare Sertão fruits to be possible in Phase 1, got ${phase1FruitSpawns}`);
assert.ok(phase1Lvl1FruitRuns < 40, `Expected Level 1 fruits to stay rare (not every run), got ${phase1Lvl1FruitRuns}/40`);

// Verify automatic Rocket Double-Jump (ground trigger + mid-air 2nd rocket boost over tall cow)
obsMgr.reset();
dummyPlayer.root.position.set(0, 0, 0);
const cowObs = obsMgr.obstacles.find((o) => o.type === 'cow');
assert.ok(cowObs, 'Cow obstacle pool missing');
cowObs.active = true;
cowObs.node.position.set(0, 0, 7.0);
cowObs.node.setEnabled(true);
let groundAutoTriggered = false;
obsMgr.update(
  0.016,
  18,
  50,
  dummyPlayer,
  dummySfx,
  () => {},
  () => {},
  () => {},
  { hasDoubleJump: true, phaseIndex: 0, aggressionLevel: 0, targetLaneX: 0, invulnerable: true },
  null,
  null,
  null,
  (isRocketBoost) => {
    groundAutoTriggered = !isRocketBoost;
  }
);
assert.ok(groundAutoTriggered, 'hasDoubleJump must auto-trigger Stage 1 ground jump before tall cow');

// Advance simulation past cooldown (0.20s) while airborne approaching cow -> must trigger Stage 2 rocket boost
dummyPlayer.root.position.set(0, 1.35, 0);
cowObs.node.position.set(0, 0, 4.2);
let midAirRocketTriggered = false;
for (let step = 0; step < 15 && !midAirRocketTriggered; step++) {
  obsMgr.update(
    0.02,
    18,
    55,
    dummyPlayer,
    dummySfx,
    () => {},
    () => {},
    () => {},
    { hasDoubleJump: true, phaseIndex: 0, aggressionLevel: 0, targetLaneX: 0, invulnerable: true },
    null,
    null,
    null,
    (isRocketBoost) => {
      if (isRocketBoost) midAirRocketTriggered = true;
    }
  );
  cowObs.node.position.z = Math.max(2.0, cowObs.node.position.z - 0.15);
}
assert.ok(midAirRocketTriggered, 'hasDoubleJump must auto-trigger Stage 2 mid-air rocket boost over cow');
console.log(`   OK: Phase 1 fruits=${phase1FruitSpawns} (L1: ${phase1Lvl1FruitRuns}/40), Water<=1 cap & Auto-Rocket Double-Jump verified.`);

console.log('6) Checking Sertão Lore Encyclopedia & UI wiring...');
assert.ok(LORE_ENTRIES.some((e) => e.id === 'agua-pura'), 'SertaoLoreData missing agua-pura entry');
assert.ok(LORE_ENTRIES.some((e) => e.id === 'frutas-jambo-araca'), 'SertaoLoreData missing frutas-jambo-araca entry');
assert.ok(LORE_ENTRIES.some((e) => e.id === 'pulo-duplo' && e.badge.includes('🚀')), 'pulo-duplo lore badge should use 🚀');
assert.ok(PEDRINHO_STORY.paragraphs.length >= 3, 'Pedrinho story missing paragraphs');
assert.ok(PEDRINHO_STORY.paragraphs.join(' ').includes('Bahia'), 'Pedrinho story must mention Sertão da Bahia');
assert.ok(PEDRINHO_STORY.paragraphs.join(' ').includes('8 anos'), 'Pedrinho story must mention age 8');
assert.equal(LORE_CATEGORIES.length, 5);
assert.ok(LORE_ENTRIES.length >= 25, `Expected full lore catalog, got ${LORE_ENTRIES.length}`);
const seenLoreIds = new Set();
for (const entry of LORE_ENTRIES) {
  assert.ok(!seenLoreIds.has(entry.id), `Duplicate lore id: ${entry.id}`);
  seenLoreIds.add(entry.id);
  for (const field of ['category', 'group', 'badge', 'title', 'species', 'region', 'where', 'story', 'gameplay']) {
    assert.ok(typeof entry[field] === 'string' && entry[field].trim().length > 3, `Missing ${field} on ${entry.id}`);
  }
}
const htmlText = fs.readFileSync('index.html', 'utf8');
const mainJsText = fs.readFileSync('src/main.js', 'utf8');
assert.ok(htmlText.includes('id="homeLoreBtn"'), 'Missing homeLoreBtn in index.html');
assert.ok(htmlText.includes('id="lorePageOverlay"'), 'Missing lorePageOverlay in index.html');
assert.ok(htmlText.includes('id="playEndlessBtn"'), 'Missing playEndlessBtn (Modo História) in index.html');
assert.ok(htmlText.includes('id="openPhasesBtn"'), 'Missing openPhasesBtn (Modo Fases) in index.html');
assert.ok(!htmlText.includes('id="playTutorialBtn"'), 'Home should not have playTutorialBtn');
assert.ok(htmlText.includes('id="storyModeModal"'), 'Missing storyModeModal in index.html');
assert.ok(htmlText.includes('id="storyTutorialBtn"'), 'Missing storyTutorialBtn in index.html');
assert.ok(htmlText.includes('id="phaseTutorialBtn"'), 'Missing phaseTutorialBtn in index.html');
assert.ok(htmlText.includes('id="tutorialGestureLayer"'), 'Missing tutorialGestureLayer in index.html');
assert.ok(htmlText.includes('id="playStoryFromWinBtn"'), 'Missing playStoryFromWinBtn in index.html');
assert.ok(!mainJsText.includes('setActiveTab('), 'Stale setActiveTab() call still present');
assert.ok(mainJsText.includes('TUTORIAL_DONE_KEY'), 'Missing TUTORIAL_DONE_KEY gating in src/main.js');
assert.ok(htmlText.includes('id="devTestBar"'), 'Missing devTestBar in index.html');
assert.ok(mainJsText.includes("urlParams.get('testMode')"), 'Missing testMode URL param parser in src/main.js');
assert.ok(mainJsText.includes('if (isTestMode) return;'), 'Missing storage write protection in Test Mode');
console.log(`   OK: Pedrinho story + ${LORE_ENTRIES.length} encyclopedic entries & UI bindings verified.`);

console.log('7) Simulating 500m Tutorial course & validating config...');
assert.equal(TUTORIAL_TARGET_DIST, 500);
assert.equal(getTutorialGestureState({ distanceMeters: 10, laneIndex: 0 }).dir, 'right');
assert.equal(getTutorialGestureState({ distanceMeters: 60, laneIndex: 2 }).dir, 'left');
assert.equal(getTutorialGestureState({ distanceMeters: 105, laneIndex: 1 }).dir, 'up');
assert.equal(getTutorialGestureState({ distanceMeters: 200, laneIndex: 1 }).dir, 'down');
assert.equal(getTutorialGestureState({ distanceMeters: 356, laneIndex: 1, hasDoubleJump: true }).dir, 'double-up');
assert.equal(getTutorialHitDirection('porteira', 1), 'down');
assert.equal(getTutorialHitDirection('rock', 1), 'up');

obsMgr.reset();
let tutDist = 0;
let tutCoinsSpawned = 0;
const tutPowerupsSeen = new Set();
const tutVenomSeen = new Set();
const tutSeenCoins = new Set();
const tutDt = 0.05;
while (tutDist < TUTORIAL_TARGET_DIST) {
  tutDist += TUTORIAL_BASE_SPEED * tutDt;
  obsMgr.update(
    tutDt,
    TUTORIAL_BASE_SPEED,
    tutDist,
    dummyPlayer,
    dummySfx,
    () => {},
    () => {},
    () => {},
    {
      isTutorial: true,
      tutorialScript: TUTORIAL_SCRIPT,
      tutorialHorizon: TUTORIAL_SPAWN_Z,
      phaseIndex: 0,
      aggressionLevel: 0,
      targetLaneX: 0,
      invulnerable: true,
    }
  );
  for (const c of obsMgr.coins) {
    if (c.active) {
      if (!tutSeenCoins.has(c)) {
        tutSeenCoins.add(c);
        tutCoinsSpawned += c.value || 1;
      }
    } else {
      tutSeenCoins.delete(c);
    }
  }
  for (const p of obsMgr.powerups) {
    if (p.active) tutPowerupsSeen.add(p.type);
  }
  for (const o of obsMgr.obstacles) {
    if (o.active && (VENOM.has(o.type) || o.hasWebSpider || o.hasBeeSwarm)) {
      tutVenomSeen.add(o.type);
    }
  }
}
assert.equal(tutVenomSeen.size, 0, 'Tutorial should not spawn venomous traps');
assert.ok(tutPowerupsSeen.has('shield'), 'Tutorial must spawn shield powerup');
assert.ok(tutPowerupsSeen.has('doubleJump'), 'Tutorial must spawn doubleJump powerup');
assert.ok(tutPowerupsSeen.has('acaraje'), 'Tutorial must spawn acaraje powerup');
assert.ok(tutCoinsSpawned >= 40 && tutCoinsSpawned <= 100, `Unexpected tutorial coin sum: ${tutCoinsSpawned}`);
console.log(`   OK: 500m Tutorial simulated cleanly (${tutCoinsSpawned}🪙 spawned, ${TUTORIAL_SCRIPT.length} scripted beats).`);

console.log('8) Testing New Sertão Track, terrain relief, rivers/pinguelas, tunnels & biome alternation...');
for (const arch of SERTAO_ARCHETYPES) {
  const startEval = evaluateSegmentTerrain(arch.id, 0, 0, 24, [0, 1]);
  const endEval = evaluateSegmentTerrain(arch.id, 24, 0, 24, [0, 1]);
  assert.ok(Math.abs(startEval.y) < 0.001, `${arch.id} boundary start Y=${startEval.y} must match 0`);
  assert.ok(Math.abs(endEval.y) < 0.001, `${arch.id} boundary end Y=${endEval.y} must match 0`);
}
const morroPeak = evaluateSegmentTerrain('sertao_morro', 13.9, 0, 24, [0, 1]);
assert.ok(morroPeak.y >= 2.0, `Expected morro hill peak >= 2.0m, got ${morroPeak.y}`);
const valleyDip = evaluateSegmentTerrain('sertao_desnivel', 9.0, 0, 24, [0, 1]);
assert.ok(valleyDip.y <= -1.2, `Expected desnivel valley <= -1.2m, got ${valleyDip.y}`);
const tunnelEval = evaluateSegmentTerrain('sertao_tunel_pedra', 12.0, 0, 24, [0, 1]);
assert.equal(tunnelEval.inTunnel, true, 'Tunnel mid-section must activate camera inTunnel');

// Rio + Pinguela: faixas com ponte são transitáveis (onBridge=true), faixa sem ponte é córrego fundo
const riverSafe = evaluateSegmentTerrain('sertao_rio_pinguela', 12.0, -2.2, 24, [0, 1]);
const riverHazard = evaluateSegmentTerrain('sertao_rio_pinguela', 12.0, 2.2, 24, [0, 1]);
assert.equal(riverSafe.onBridge, true, 'Bridge lane must return onBridge=true');
assert.equal(riverSafe.inWaterHazard, false, 'Bridge lane must be safe');
assert.ok(riverSafe.y >= 0.20, `Bridge deck should stay elevated above water, got ${riverSafe.y}`);
assert.equal(riverHazard.inWaterHazard, true, 'Unbridged lane must flag inWaterHazard=true');

// Garante que as malhas de estrada/chão do Sertão tenham normais apontando para cima (+Y, sem back-face culling)
for (const mod of world._sertaoPool) {
  const roadMeshes = mod.root.getChildMeshes(false).filter((m) => m.name.startsWith('redRoadMesh_'));
  assert.ok(roadMeshes.length >= 1, `Missing redRoadMesh on ${mod.archetype}`);
  for (const rm of roadMeshes) {
    const norms = rm.getVerticesData('normal');
    assert.ok(norms && norms.length >= 3, `Missing normals on ${rm.name}`);
    for (let k = 1; k < norms.length; k += 3) {
      assert.ok(norms[k] > 0.2, `Inverted winding/normal on ${rm.name}: ny=${norms[k]}`);
    }
  }
}

// Alternância de pistas no SertaoWorld
world.reset({ mode: 'alternating', startBiome: 'classic', classicSpanChunks: 3, sertaoSpanChunks: 3 });
assert.equal(world.getActiveBiome().id, 'classic', 'Alternating mode should start on classic biome');
assert.equal(world.segments.length, 6, 'Classic segment pool must stay intact with length 6');
const seenBiomes = new Set([world.getActiveBiome().id]);
world.speed = 24;
for (let s = 0; s < 220; s++) {
  world.update(0.1, dummySfx);
  seenBiomes.add(world.getActiveBiome().id);
}
assert.ok(seenBiomes.has('classic') && seenBiomes.has('sertao_brabo'), `Expected seamless alternation across both biomes, saw ${[...seenBiomes].join(', ')}`);

// Início imediato no Sertão (?testMode=sertao) + jumpToSertaoFeature + obstáculos naturais + colisão rio
world.reset({ mode: 'sertao_only', startBiome: 'sertao_brabo' });
assert.equal(world.getActiveBiome().id, 'sertao_brabo', 'sertao_only mode must start immediately on sertao_brabo');
assert.equal(world.jumpToSertaoFeature('sertao_tunel_pedra'), true, 'jumpToSertaoFeature tunnel must succeed');
assert.equal(world.jumpToSertaoFeature('sertao_rio_pinguela'), true, 'jumpToSertaoFeature river must succeed');

obsMgr.reset();
const newObsTypesSeen = new Set();
let maxObsYSeen = 0;
world.speed = 20;
for (let step = 0; step < 480; step++) {
  world.update(0.05, dummySfx);
  const pInfo = world.getGroundHeightAt(0, 0);
  dummyPlayer.root.position.y = pInfo.y;
  obsMgr.update(
    0.05,
    20,
    step,
    dummyPlayer,
    dummySfx,
    () => {},
    () => {},
    () => {},
    {
      phaseIndex: 2,
      aggressionLevel: 0.72,
      targetLaneX: 0,
      invulnerable: true,
      getGroundInfo: (zW, xW) => world.getGroundHeightAt(zW, xW),
      getSegmentInfo: (zW) => world.getSegmentInfoAtWorldZ(zW),
      playerGroundY: pInfo.y,
      playerGroundInfo: pInfo,
    }
  );
  for (const o of obsMgr.obstacles) {
    if (o.active) {
      newObsTypesSeen.add(o.type);
      if (o.node.position.y > maxObsYSeen) maxObsYSeen = o.node.position.y;
    }
  }
}
assert.ok(
  newObsTypesSeen.has('raiz_retorcida') ||
    newObsTypesSeen.has('lama_atolada') ||
    newObsTypesSeen.has('passagem_rochosa') ||
    newObsTypesSeen.has('rocha_sertao'),
  `Expected natural Sertão obstacles to spawn on sertao_brabo, got ${[...newObsTypesSeen].join(', ')}`
);

// Deterministically verify obstacle height rides elevated Sertão hill (sertao_morro)
world.reset({ mode: 'sertao_only', startBiome: 'sertao_brabo' });
world.jumpToSertaoFeature('sertao_morro');
const morroSlot = world._activeSlots.find((s) => s.archetype === 'sertao_morro' && s.z >= 14);
assert.ok(morroSlot, 'Expected active sertao_morro slot ahead');
obsMgr.reset();
const hillObs = obsMgr.obstacles.find((o) => o.type === 'rocha_sertao');
assert.ok(hillObs, 'Expected rocha_sertao obstacle in pool');
hillObs.active = true;
hillObs.node.position.set(0, 0, morroSlot.z + 14.5);
hillObs.node.setEnabled(true);
obsMgr.update(
  0.016,
  20,
  10,
  dummyPlayer,
  dummySfx,
  () => {},
  () => {},
  () => {},
  {
    invulnerable: true,
    getGroundInfo: (zW, xW) => world.getGroundHeightAt(zW, xW),
    getSegmentInfo: (zW) => world.getSegmentInfoAtWorldZ(zW),
    playerGroundY: 0,
  }
);
maxObsYSeen = Math.max(maxObsYSeen, hillObs.node.position.y);
assert.ok(maxObsYSeen >= 1.9, `Expected Sertão obstacles to ride elevated hill (maxY=${maxObsYSeen.toFixed(2)})`);

let riverHitType = null;
dummyPlayer.root.position.set(2.2, riverHazard.y, 0);
obsMgr.update(
  0.016,
  18,
  10,
  dummyPlayer,
  dummySfx,
  () => {},
  (hitType) => {
    riverHitType = hitType;
  },
  () => {},
  {
    invulnerable: false,
    playerGroundY: riverHazard.y,
    playerGroundInfo: riverHazard,
  }
);
assert.equal(riverHitType, 'rio_fundo', 'Deep creek lane without bridge must trigger rio_fundo collision');

// Expansão >= 1.000m da Estrada do Sertão: 5 regiões, 9 arquétipos, novos obstáculos, sem paredes impossíveis
assert.ok(
  SERTAO_DEFAULT_SPAN_CHUNKS * 24 >= 1000 && SERTAO_TOTAL_TARGET_METERS >= 1000,
  `Expected Sertão track length >= 1000m, got ${SERTAO_TOTAL_TARGET_METERS}m`
);
assert.equal(SERTAO_ARCHETYPES.length, 9, 'Expected 9 modular Sertão archetypes');
assert.equal(SERTAO_REGIONS.length, 5, 'Expected 5 progressive Sertão regions');

world.reset({ mode: 'sertao_only', startBiome: 'sertao_brabo', sertaoSpanChunks: SERTAO_DEFAULT_SPAN_CHUNKS });
obsMgr.reset();
world.speed = 22;
let runMeters = 0;
const seenRegions = new Set();
const seenArchs = new Set();
const seenSertaoObs = new Set();
const TALL_SOLID_DODGE = new Set(['cow', 'donkey', 'jumento_branco', 'mandacaru', 'rocha_sertao', 'carroca_velha']);

while (runMeters < 1120) {
  const dt = 0.05;
  runMeters += world.speed * dt;
  world.update(dt, dummySfx);
  const segHere = world.getSegmentInfoAtWorldZ(0);
  if (segHere?.regionId) seenRegions.add(segHere.regionId);
  if (segHere?.archetype) seenArchs.add(segHere.archetype);

  const pInfo = world.getGroundHeightAt(0, 0);
  dummyPlayer.root.position.set(0, pInfo.y, 0);
  obsMgr.update(
    dt,
    world.speed,
    runMeters,
    dummyPlayer,
    dummySfx,
    () => {},
    () => {},
    () => {},
    {
      phaseIndex: 2,
      aggressionLevel: 0.72,
      targetLaneX: 0,
      invulnerable: true,
      getGroundInfo: (zW, xW) => world.getGroundHeightAt(zW, xW),
      getSegmentInfo: (zW) => world.getSegmentInfoAtWorldZ(zW),
      playerGroundY: pInfo.y,
      playerGroundInfo: pInfo,
    }
  );

  // Valida que nunca existem 3 obstáculos sólidos não-transponíveis bloqueando as 3 trilhas no mesmo Z
  const activeSlice = obsMgr.obstacles.filter((o) => o.active && o.node.position.z > 20 && o.node.position.z < 106);
  for (const a of activeSlice) {
    seenSertaoObs.add(a.type);
    const sameBand = activeSlice.filter((b) => Math.abs(b.node.position.z - a.node.position.z) < 4.5);
    const tallBlockedLanes = new Set();
    for (const b of sameBand) {
      if (TALL_SOLID_DODGE.has(b.type)) {
        const laneIdx = Math.round((b.node.position.x + 2.2) / 2.2);
        tallBlockedLanes.add(laneIdx);
      }
    }
    assert.ok(tallBlockedLanes.size < 3, `Impossible 3-lane solid wall spawned near z=${a.node.position.z.toFixed(1)}`);
  }
}

assert.equal(seenRegions.size, 5, `Expected traversal of all 5 Sertão regions across 1.120m, saw ${[...seenRegions].join(', ')}`);
assert.ok(seenArchs.size >= 7, `Expected rich variety of Sertão archetypes across 1.120m, saw ${seenArchs.size}`);
for (const expectedNew of ['tronco_caido', 'erosao_buraco', 'carroca_velha']) {
  assert.ok(seenSertaoObs.has(expectedNew), `Expected new obstacle type '${expectedNew}' to spawn across 1.080m track`);
}

// Verifica saltos de etapa no Modo de Teste e colisões nos 3 novos obstáculos
for (const jumpDist of [240, 480, 696, 912]) {
  const jumpedReg = world.jumpToSertaoRegionMeters(jumpDist);
  assert.ok(jumpedReg && jumpedReg.id, `Expected valid region for test jump ${jumpDist}m`);
}

for (const newObsType of ['tronco_caido', 'erosao_buraco', 'carroca_velha']) {
  obsMgr.reset();
  const item = obsMgr.obstacles.find((o) => o.type === newObsType);
  assert.ok(item, `Missing ${newObsType} in obstacle pool`);
  item.active = true;
  item.node.position.set(0, 0, 0.1);
  item.node.setEnabled(true);
  let hitRes = null;
  dummyPlayer.root.position.set(0, 0.05, 0);
  obsMgr.update(
    0.016,
    18,
    50,
    dummyPlayer,
    dummySfx,
    () => {},
    (ht) => {
      hitRes = ht;
    },
    () => {},
    { invulnerable: false, playerGroundY: 0 }
  );
  assert.equal(hitRes, newObsType, `Expected fair collision on ${newObsType} at ground height`);
}

// Verifica comportamento não-perseguidor da Jararaca (Repouso/Locomoção -> Alerta -> Ataque -> Recuperação, sem perseguir)
obsMgr.reset();
const jObs = obsMgr.obstacles.find((o) => o.type === 'jararaca');
assert.ok(jObs, 'Missing jararaca in obstacle pool');
jObs.active = true;
jObs.node.position.set(2.2, 0, 15.0);
jObs.node.setEnabled(true);
dummyPlayer.root.position.set(0, 0, 0);
obsMgr.update(0.05, 18, 200, dummyPlayer, dummySfx, () => {}, () => {}, () => {}, { phaseIndex: 2, aggressionLevel: 0.9, invulnerable: true });
assert.equal(jObs.snakeState, 'alerta', `Jararaca at z=15m should enter alerta, got ${jObs.snakeState}`);
jObs.node.position.set(0, 0, 5.5);
obsMgr.update(0.05, 18, 200, dummyPlayer, dummySfx, () => {}, () => {}, () => {}, { phaseIndex: 2, aggressionLevel: 0.9, invulnerable: true });
assert.equal(jObs.snakeState, 'ataque', `Jararaca in strike zone should enter ataque, got ${jObs.snakeState}`);
jObs.node.position.set(0, 0, -2.0);
obsMgr.update(0.9, 18, 200, dummyPlayer, dummySfx, () => {}, () => {}, () => {}, { phaseIndex: 2, aggressionLevel: 0.9, invulnerable: true });
assert.ok(jObs.node.position.z < -2.0, 'Jararaca must NEVER chase behind player after passing');
assert.ok(jObs.snakeState === 'recuperacao' || jObs.snakeState === 'repouso', `Jararaca after passing should recover/rest, got ${jObs.snakeState}`);

console.log(`   OK: Both biomes (${SERTAO_TOTAL_TARGET_METERS}m Sertão, 5 regions, ${SERTAO_ARCHETYPES.length} archetypes), bridges, tunnels & new obstacles verified.`);

console.log('10) Verifying Legendary Cart GLB, WheelL/WheelR nodes, and selective destruction...');
{
  const cartData = fs.readFileSync(path.join('public/models', 'carroca_lendaria.glb'));
  const cartLoaded = await SceneLoader.ImportMeshAsync('', '', 'data:;base64,' + cartData.toString('base64'), scene, undefined, '.glb');
  const cartNames = cartLoaded.meshes.map((m) => m.name);
  assert.ok(cartNames.some((n) => /wheell/i.test(n)), `Missing WheelL in carroca_lendaria.glb: ${cartNames.join(',')}`);
  assert.ok(cartNames.some((n) => /wheelr/i.test(n)), `Missing WheelR in carroca_lendaria.glb: ${cartNames.join(',')}`);
  assert.ok(obsMgr.powerups.some((p) => p.type === 'cart'), 'Missing cart powerup in ObstacleManager pool');

  // Test mode spawnTestCart
  obsMgr.reset();
  assert.equal(obsMgr.spawnTestCart(1, 14), true, 'spawnTestCart should activate cart powerup');

  // Selective destruction: rock smashes, hole triggers auto-jump instead of smashing
  obsMgr.reset();
  const rockObs = obsMgr.obstacles.find((o) => o.type === 'rock');
  rockObs.active = true;
  rockObs.node.position.set(0, 0, 0.1);
  rockObs.node.setEnabled(true);
  let smashedType = null;
  let smashWasCart = false;
  dummyPlayer.root.position.set(0, 0.05, 0);
  obsMgr.update(
    0.016, 20, 300, dummyPlayer, dummySfx,
    () => {},
    () => { throw new Error('Should not collide when hasCart is active'); },
    () => {},
    { hasCart: true, playerGroundY: 0 },
    null,
    null,
    (t, isCart) => { smashedType = t; smashWasCart = isCart; }
  );
  assert.equal(smashedType, 'rock');
  assert.equal(smashWasCart, true);
  assert.equal(rockObs.smashed, true);

  obsMgr.reset();
  const holeObs = obsMgr.obstacles.find((o) => o.type === 'erosao_buraco');
  holeObs.active = true;
  holeObs.node.position.set(0, 0, 0.1);
  holeObs.node.setEnabled(true);
  let autoJumped = false;
  obsMgr.update(
    0.016, 20, 300, dummyPlayer, dummySfx,
    () => {},
    () => { throw new Error('Should not fall into hole when hasCart is active'); },
    () => {},
    { hasCart: true, playerGroundY: 0 },
    null, null, null,
    () => { autoJumped = true; }
  );
  assert.equal(autoJumped, true, 'Cart should auto-jump ground holes instead of destroying them');
  assert.equal(holeObs.smashed, false);

  // Verify rigged escorpiao.glb bones + reduced snake collision height + spawnTestAnimal
  const escData = fs.readFileSync(path.join('public/models', 'escorpiao.glb'));
  const escLoaded = await SceneLoader.ImportMeshAsync('', '', 'data:;base64,' + escData.toString('base64'), scene, undefined, '.glb');
  const escBones = new Set(escLoaded.transformNodes.map((t) => t.name));
  for (const bName of ['Body', 'TailBase', 'TailMid', 'TailStinger', 'ClawL', 'ClawR', 'LegsL', 'LegsR']) {
    assert.ok(escBones.has(bName), `escorpiao.glb missing rigged bone ${bName}`);
  }
  obsMgr.reset();
  assert.ok(obsMgr.spawnTestAnimal('escorpiao', 1, 18), 'spawnTestAnimal should spawn escorpiao');
  obsMgr.reset();
  const jar = obsMgr.obstacles.find((o) => o.type === 'jararaca');
  jar.active = true;
  jar.node.position.set(0, 0, 0.1);
  jar.node.setEnabled(true);
  let jarHitAt72 = false;
  dummyPlayer.root.position.set(0, 0.72, 0);
  obsMgr.update(0.016, 18, 200, dummyPlayer, dummySfx, () => {}, () => { jarHitAt72 = true; }, () => {}, { invulnerable: false, playerGroundY: 0 });
  assert.equal(jarHitAt72, false, 'Reduced jararaca hitbox should clear cleanly at jump y=0.72');
}
console.log('   OK: Legendary Cart GLB, WheelL/WheelR, spawnTestCart & selective destruction verified.');

console.log('11) Verifying Smart Gesture State Machine (PENDING/SWIPE/DRAG/TAP) & 12 Touch Scenarios...');
{
  const { TouchControls, GESTURE_CONFIG } = await import('../src/input/TouchControls.js');
  const { LulinhaController } = await import('../src/entities/LulinhaController.js');

  const mockLulinha = {
    root: { position: new Vector3(0, 0, 0) },
    state: 'run',
    setLean: () => {},
    setState: (s) => { mockLulinha.state = s; },
    setVerticalVelocity: () => {},
    setGroundContext: () => {},
    resetExpressionState: () => {},
    triggerLandImpact: () => {},
  };
  const ctrl = new LulinhaController(mockLulinha);
  ctrl.setDragTargetX(1.65);
  for (let i = 0; i < 20; i++) ctrl.update(0.016, null, 0);
  assert.ok(Math.abs(mockLulinha.root.position.x - 1.65) < 0.08, `Expected smooth drag to ~1.65, got ${mockLulinha.root.position.x}`);
  ctrl.endDrag();
  for (let i = 0; i < 10; i++) ctrl.update(0.016, null, 0);
  assert.ok(Math.abs(mockLulinha.root.position.x - 1.65) < 0.08, 'Player should stay at reached position after release');
  ctrl.setDragTargetX(5.0);
  assert.ok(ctrl._customTargetX <= ctrl.laneWidth + 0.15, 'Drag must clamp within playable road limits');
  ctrl.moveLeft();
  assert.equal(ctrl._customTargetX, null, 'Swipe after drag should resume lane-snapping cleanly');

  const listeners = new Map();
  const fakeTarget = {
    addEventListener: (ev, fn) => listeners.set(ev, fn),
    removeEventListener: (ev) => listeners.delete(ev),
    setPointerCapture: () => {},
    hasPointerCapture: () => false,
  };
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const winListeners = new Map();
  globalThis.window = {
    addEventListener: (ev, fn) => winListeners.set(ev, fn),
    removeEventListener: (ev) => winListeners.delete(ev),
  };
  globalThis.document = { addEventListener: () => {}, removeEventListener: () => {}, hidden: false };

  let counts = { left: 0, right: 0, jump: 0, slide: 0, dragStart: 0, dragMove: 0, dragEnd: 0 };
  let lastDiag = null;
  const tc = new TouchControls(fakeTarget, {
    onHitTestPlayer: (x) => ({ hit: x >= 170 && x <= 240, grabOffsetX: 0 }),
    onLeft: () => { counts.left += 1; },
    onRight: () => { counts.right += 1; },
    onJump: () => { counts.jump += 1; },
    onSlide: () => { counts.slide += 1; },
    onDragStart: () => { counts.dragStart += 1; },
    onDragMove: () => { counts.dragMove += 1; },
    onDragEnd: () => { counts.dragEnd += 1; },
    onPointersDebug: (_ptrs, _dragId, lastG) => { lastDiag = lastG; },
  }, { gestureConfig: { dragHoldMs: 120 } });

  const evBase = { pointerType: 'touch', cancelable: true, preventDefault: () => {} };
  const fireDown = (id, x, y) => listeners.get('pointerdown')({ ...evBase, pointerId: id, clientX: x, clientY: y });
  const fireMove = (id, x, y) => winListeners.get('pointermove')({ ...evBase, pointerId: id, clientX: x, clientY: y });
  const fireUp = (id, x, y) => winListeners.get('pointerup')({ ...evBase, pointerId: id, clientX: x, clientY: y });

  // 1-4. Fast swipes (left, right even starting ON Pedrinho, up, down) must NOT trigger drag
  fireDown(1, 200, 600);
  assert.equal(tc.getPointerState(1), 'PENDING');
  fireMove(1, 155, 600);
  assert.equal(tc.getPointerState(1), 'SWIPE');
  fireUp(1, 155, 600);

  fireDown(2, 200, 600);
  fireMove(2, 245, 600);
  assert.equal(tc.getPointerState(2), 'SWIPE');
  fireUp(2, 245, 600);

  fireDown(3, 350, 550);
  fireMove(3, 350, 500);
  fireUp(3, 350, 500);

  fireDown(4, 350, 550);
  fireMove(4, 350, 605);
  fireUp(4, 350, 605);
  assert.deepEqual([counts.left, counts.right, counts.jump, counts.slide, counts.dragStart], [1, 1, 1, 1, 0]);

  // 8. Small involuntary jitter / simple TAP on Pedrinho -> TAP, zero swipe/drag
  fireDown(5, 200, 600);
  fireMove(5, 206, 604);
  fireUp(5, 206, 604);
  assert.equal(lastDiag?.mode, 'TAP');
  assert.equal(counts.dragStart, 0);

  // 9. Touch outside Pedrinho held past dragHoldMs -> stays PENDING, never DRAG
  fireDown(6, 50, 500);
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(tc.getPointerState(6), 'PENDING');
  fireUp(6, 50, 500);
  assert.equal(counts.dragStart, 0);

  // 5-7, 10, 11. Hold on Pedrinho -> DRAG, slow drag without extra swipes, 2-finger simultaneous jump, release
  fireDown(7, 200, 600);
  fireMove(7, 204, 601); // jitter within tolerance
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(tc.getPointerState(7), 'DRAG');
  assert.equal(counts.dragStart, 1);

  fireMove(7, 250, 600); // slow drag right
  fireMove(7, 180, 600); // continuous drag left
  assert.equal(counts.dragMove, 3); // 1 from hold promotion jitter + 2 moves
  assert.deepEqual([counts.left, counts.right], [1, 1]); // no extra swipes during drag

  // 10. Simultaneous 2nd finger swipe up to jump while finger 7 holds drag
  fireDown(8, 340, 560);
  fireMove(8, 340, 500);
  assert.equal(counts.jump, 2);
  fireUp(8, 340, 500);
  assert.equal(tc.isDragging(), true);

  // 11. Release drag finger
  fireUp(7, 180, 600);
  assert.equal(counts.dragEnd, 1);
  assert.equal(tc.isDragging(), false);

  // 12. Pause during active drag clears pointers cleanly
  fireDown(9, 200, 600);
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(tc.isDragging(), true);
  tc.setEnabled(false);
  assert.equal(tc.getActivePointerCount(), 0);
  assert.equal(counts.dragEnd, 2);

  assert.ok(GESTURE_CONFIG.dragHoldMs >= 160 && GESTURE_CONFIG.dragHoldMs <= 220, 'dragHoldMs within 160-220ms');
  tc.dispose();
  globalThis.window = prevWin;
  globalThis.document = prevDoc;
}
console.log('   OK: Smart Gesture State Machine (PENDING/SWIPE/DRAG/TAP) & 12 touch scenarios verified.');

eng.dispose();
console.log('ALL QA CHECKS PASSED!');
