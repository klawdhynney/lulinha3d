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

console.log('12) Verifying Game Feel (trauma shake decay, squash & stretch, visual knockback)...');
{
  const { FollowCamera } = await import('../src/core/FollowCamera.js');
  const { LulinhaGLB } = await import('../src/entities/LulinhaGLB.js');

  const fakeCam = {
    fov: 0.85,
    position: new Vector3(0, 3.6, -7.8),
    upVector: new Vector3(0, 1, 0),
    setTarget: () => {},
  };
  const fakeEng = { getRenderWidth: () => 412, getRenderHeight: () => 915 };
  const fc = new FollowCamera(fakeCam, fakeEng);
  fc._reducedMotion = false;
  fc.addTrauma(0.6);
  fc.addTrauma(0.7);
  assert.equal(fc._trauma, 1.0, 'Trauma must clamp at 1.0');
  const dummyTarget = { root: { position: new Vector3(0, 0, 0) }, state: 'run' };
  // Even with simDt = 0 (hitstop active), trauma must decay in real time to 0 and reset upVector
  for (let i = 0; i < 40; i++) {
    fc.update(0, dummyTarget, false, 0.03);
  }
  assert.equal(fc._trauma, 0, 'Trauma must decay to 0 even when simDt = 0');
  assert.ok(Math.abs(fakeCam.upVector.x) < 1e-6 && Math.abs(fakeCam.upVector.y - 1) < 1e-6, 'upVector must reset to (0,1,0)');

  const charScene = new Scene(eng);
  const pedrinho = new LulinhaGLB(charScene, 'v2');
  pedrinho.root.position.set(2.2, 0, 0);
  pedrinho.triggerJumpImpulse();
  assert.ok(pedrinho._squashY > 1.05 && Math.abs(pedrinho._squashXZ * pedrinho._squashXZ * pedrinho._squashY - 1) < 0.02, 'Jump stretch must preserve volume');
  pedrinho.triggerLandImpact(1.0);
  assert.ok(pedrinho._squashY < 0.90 && pedrinho._squashXZ > 1.05, 'Land squash must compress Y and expand XZ');
  pedrinho.triggerKnockback(-1, 1.0);
  assert.ok(pedrinho._knockbackX < -0.1 && pedrinho._knockbackZ < -0.2, 'Visual knockback impulse must apply on motionPivot');
  for (let i = 0; i < 50; i++) {
    pedrinho.update(0.02, 0);
  }
  assert.ok(Math.abs(pedrinho._squashY - 1) < 0.01, 'Squash & stretch must settle back to 1.0');
  assert.ok(Math.abs(pedrinho._knockbackX) < 0.01 && Math.abs(pedrinho._knockbackZ) < 0.01, 'Visual knockback must settle back to 0');
  assert.equal(pedrinho.root.position.x, 2.2, 'Knockback must NEVER alter collision root.position');
  charScene.dispose();
}
console.log('   OK: Game Feel (trauma shake decay, squash & stretch, visual knockback) verified.');

console.log('13) Verifying Input Systems (named actions, radial deadzone, ActionBuffer, rebind, gamepad, coyote time)...');
{
  const { TouchControls, ActionBuffer, applyRadialDeadzone } = await import('../src/input/TouchControls.js');
  const { LulinhaController } = await import('../src/entities/LulinhaController.js');

  // Radial deadzone preserves diagonals and zeroes drift inside deadzone
  assert.deepEqual(applyRadialDeadzone(0.15, 0.15, 0.24), { x: 0, y: 0 });
  const diag = applyRadialDeadzone(0.6, 0.6, 0.24, 1.0);
  assert.ok(diag.x > 0.5 && Math.abs(diag.x - diag.y) < 1e-6, 'Radial deadzone must preserve diagonal ratio');

  // ActionBuffer one-shot + expiry + clear
  const buf = new ActionBuffer(0.15);
  buf.press('jump', 1.0);
  assert.equal(buf.consume('jump', 1.10), true);
  assert.equal(buf.consume('jump', 1.11), false, 'ActionBuffer must consume one-shot');
  buf.press('slide', 2.0);
  assert.equal(buf.consume('slide', 2.20), false, 'ActionBuffer must expire after window');
  buf.press('jump', 3.0);
  buf.clear();
  assert.equal(buf.consume('jump', 3.05), false);

  // Named actions, keyboard rebind with conflict check, and edge-triggered gamepad
  const listeners = new Map();
  const winListeners = new Map();
  const fakeTarget = { addEventListener: (e, fn) => listeners.set(e, fn), removeEventListener: (e) => listeners.delete(e) };
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  globalThis.window = { addEventListener: (e, fn) => winListeners.set(e, fn), removeEventListener: (e) => winListeners.delete(e) };
  globalThis.document = { addEventListener: () => {}, removeEventListener: () => {}, hidden: false };

  const fired = [];
  const tc = new TouchControls(fakeTarget, { onAction: (a) => fired.push(a) });
  // Conflict check: KeyA is bound to move_left, so binding jump to KeyA without swap fails
  const conflict = tc.rebindKey('jump', 'KeyA', { swapOnConflict: false });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.conflictAction, 'move_left');
  // Rebind jump to KeyJ and verify keydown triggers 'jump'
  assert.equal(tc.rebindKey('jump', 'KeyJ').ok, true);
  winListeners.get('keydown')({ code: 'KeyJ', repeat: false, ctrlKey: false, metaKey: false, altKey: false, preventDefault: () => {} });
  assert.equal(fired[fired.length - 1], 'jump');
  tc.resetBindings();

  // Gamepad edge-triggered button + stick deadzone
  tc.pollGamepad(0.016, () => [{ connected: true, buttons: [{ pressed: true }], axes: [0.85, 0] }]);
  tc.pollGamepad(0.016, () => [{ connected: true, buttons: [{ pressed: true }], axes: [0.85, 0] }]);
  assert.deepEqual(fired.slice(-2), ['jump', 'move_right'], 'Held gamepad button/stick must fire once per press');

  tc.dispose();
  globalThis.window = prevWin;
  globalThis.document = prevDoc;

  // Coyote Time on LulinhaController when stepping off a raised platform/bridge
  const mockL = {
    root: { position: new Vector3(0, 0, 0) },
    setLean: () => {},
    setState: () => {},
    setVerticalVelocity: () => {},
    resetExpressionState: () => {},
    triggerJumpImpulse: () => {},
  };
  const ctrl = new LulinhaController(mockL);
  ctrl.update(0.016, null, 0.8); // grounded at y=0.8 (bridge)
  ctrl.update(0.016, null, 0.0); // ground drops to 0 -> enters coyote window
  assert.equal(ctrl._isGrounded, false);
  assert.ok(ctrl._coyoteTimer > 0.08, 'Coyote timer must activate when stepping off bridge');
  assert.equal(ctrl.jump(), true, 'Jump within coyote window must succeed as ground jump');
}
console.log('   OK: Input Systems (named actions, radial deadzone, ActionBuffer, rebind, gamepad, coyote time) verified.');

console.log('14) Verifying Physics Tuning (fixed timestep, visual interpolation, anti-tunneling)...');
{
  const { LulinhaController } = await import('../src/entities/LulinhaController.js');
  // Anti-tunneling: fast obstacle at 40 m/s with dt=0.08s (3.2m step crossing z=0 from +1.5 to -1.7) MUST collide!
  obsMgr.reset();
  const fastRock = obsMgr.obstacles.find((o) => o.type === 'rock');
  fastRock.active = true;
  fastRock.node.position.set(0, 0, 1.5);
  fastRock.node.setEnabled(true);
  let tunnelHit = null;
  dummyPlayer.root.position.set(0, 0.05, 0);
  obsMgr.update(
    0.08,
    40,
    200,
    dummyPlayer,
    dummySfx,
    () => {},
    (ht) => { tunnelHit = ht; },
    () => {},
    { invulnerable: false, playerGroundY: 0 }
  );
  assert.equal(tunnelHit, 'rock', 'Swept Z anti-tunneling must catch high-speed obstacle crossing z=0');

  // Anti-tunneling on coins too
  obsMgr.reset();
  const fastCoin = obsMgr.coins[0];
  fastCoin.active = true;
  fastCoin.flyingToBag = false;
  fastCoin.baseY = 0.85;
  fastCoin.node.position.set(0, 0.85, 1.5);
  fastCoin.node.setEnabled(true);
  let coinCollected = false;
  obsMgr.update(0.08, 40, 200, dummyPlayer, dummySfx, () => { coinCollected = true; }, () => {}, () => {}, { invulnerable: true, playerGroundY: 0 });
  assert.equal(coinCollected, true, 'Swept Z anti-tunneling must catch fast coin crossing z=0');

  // Fixed-step frame-rate independence + visual interpolation
  const mockL = {
    root: { position: new Vector3(0, 0, 0) },
    setLean: () => {},
    setState: () => {},
    setVerticalVelocity: () => {},
    resetExpressionState: () => {},
    triggerJumpImpulse: () => {},
    triggerLandImpact: () => {},
  };
  const ctrl = new LulinhaController(mockL);
  ctrl.jump();
  const fixedDt = 1 / 60;
  for (let i = 0; i < 15; i++) ctrl.update(fixedDt, null, 0);
  const physY = ctrl._y;
  const prevY = ctrl._prevY;
  ctrl.applyVisualInterpolation(0.5);
  const expectedInterp = prevY + (physY - prevY) * 0.5;
  assert.ok(Math.abs(mockL.root.position.y - expectedInterp) < 1e-6, 'Visual interpolation must lerp between _prevY and _y');
  assert.equal(ctrl._y, physY, 'Visual interpolation must not alter physics _y');
}
console.log('   OK: Physics Tuning (fixed timestep, visual interpolation, anti-tunneling) verified.');

console.log('15) Verifying Art Direction palette, proportions, and asset-manifest.json...');
{
  const { ART_DIRECTION, SERTAO_PALETTE } = await import('../src/art/ArtDirection.js');
  assert.equal(ART_DIRECTION.proportions.playerHeightMeters, 1.82);
  assert.equal(ART_DIRECTION.proportions.laneWidthMeters, 2.2);
  assert.ok(SERTAO_PALETTE.hero.shirtRed && SERTAO_PALETTE.sertaoRoad.center && SERTAO_PALETTE.ui.brandRed);

  const manifest = JSON.parse(fs.readFileSync('src/art/asset-manifest.json', 'utf8'));
  for (const item of [...manifest.heroAssets, ...manifest.uiAssets]) {
    assert.ok(fs.existsSync(item.file), `Missing asset declared in asset-manifest.json: ${item.file}`);
    assert.equal(item.technical_checks_passed, true);
  }
}
console.log('   OK: Art Direction palette, proportions, and asset-manifest.json verified.');

console.log('16) Verifying Audio Design (dB conversion, buses, SFX variation, channel priorities, non-pumping ducking, adaptive music)...');
{
  const {
    SoundFX,
    AUDIO_PRIORITY,
    MIN_AUDIBLE_DB,
    dbToLinear,
    linearToDb,
    sliderToDb,
    dbToSlider,
  } = await import('../src/audio/SoundFX.js');

  assert.equal(dbToLinear(0), 1, '0 dB must map to linear 1.0');
  assert.ok(Math.abs(dbToLinear(-6) - 0.501187) < 0.01, '-6 dB must be ~0.501 linear');
  assert.equal(dbToLinear(MIN_AUDIBLE_DB), 0, 'MIN_AUDIBLE_DB must mute cleanly to 0');
  assert.ok(Math.abs(linearToDb(dbToLinear(-12)) - (-12)) < 0.01, 'dB round-trip must preserve -12 dB');
  assert.equal(sliderToDb(0), MIN_AUDIBLE_DB, 'slider 0 must map to mute dB');
  assert.equal(dbToSlider(MIN_AUDIBLE_DB), 0, 'mute dB must map back to slider 0');
  assert.ok(Math.abs(sliderToDb(dbToSlider(-18)) - (-18)) < 0.05, 'slider/dB round-trip must preserve -18 dB');

  const prevWindow = globalThis.window;
  const targetCalls = [];
  const makeParam = (initial = 0) => ({
    value: initial,
    setValueAtTime(v) { this.value = v; },
    setTargetAtTime(v, t, tau) {
      this.value = v;
      targetCalls.push({ v, t, tau });
    },
    exponentialRampToValueAtTime(v) {
      assert.ok(v > 0, 'exponentialRampToValueAtTime must never receive 0');
      this.value = v;
    },
    linearRampToValueAtTime(v) { this.value = v; },
    cancelScheduledValues() {},
  });
  class MockAudioContext {
    constructor() {
      this.currentTime = 1.0;
      this.sampleRate = 44100;
      this.state = 'running';
      this.destination = { id: 'destination' };
    }
    resume() { return Promise.resolve(); }
    createGain() { return { gain: makeParam(1), connect() {}, disconnect() {} }; }
    createBiquadFilter() { return { type: 'lowpass', frequency: makeParam(1000), Q: makeParam(1), connect() {} }; }
    createDynamicsCompressor() {
      return {
        threshold: makeParam(-12),
        knee: makeParam(16),
        ratio: makeParam(4),
        attack: makeParam(0.004),
        release: makeParam(0.14),
        connect() {},
      };
    }
    createOscillator() {
      return { type: 'sine', frequency: makeParam(440), connect() {}, start() {}, stop() {} };
    }
    createBuffer(channels, length) {
      const data = new Float32Array(length);
      return { numberOfChannels: channels, length, getChannelData: () => data };
    }
    createBufferSource() {
      return { buffer: null, connect() {}, start() {}, stop() {} };
    }
  }
  globalThis.window = { ...(prevWindow || {}), AudioContext: MockAudioContext };

  const sfx = new SoundFX();
  try {
    sfx.unlock();
    assert.ok(sfx.masterBus && sfx.sfxBus && sfx.ambienceBus && sfx.musicBus && sfx.musicDuck && sfx.musicFilter, 'All audio buses must be created');
    assert.equal(sfx.master, sfx.sfxBus, 'this.master must alias sfxBus');

    sfx.setMasterVolumeDb(-6);
    sfx.setSfxVolumeDb(-12);
    sfx.setMusicVolumeDb(-18);
    assert.ok(Math.abs(sfx.masterBus.gain.value - dbToLinear(-6)) < 1e-4, 'masterBus must follow setMasterVolumeDb(-6)');
    assert.ok(Math.abs(sfx.sfxBus.gain.value - dbToLinear(-12)) < 1e-4, 'sfxBus must follow setSfxVolumeDb(-12)');
    assert.ok(Math.abs(sfx.musicBus.gain.value - dbToLinear(-18)) < 1e-4, 'musicBus must follow setMusicVolumeDb(-18)');
    sfx.setMusicVolumeDb(MIN_AUDIBLE_DB);
    assert.equal(sfx.musicBus.gain.value, 0, 'MIN_AUDIBLE_DB must silence musicBus');
    sfx.setMusicVolumeDb(-9.5);

    // Anti-repeat SFX variation
    const v1 = sfx._vary('jump');
    const v2 = sfx._vary('jump');
    const v3 = sfx._vary('jump');
    assert.ok(Math.abs(v2.u - v1.u) >= 0.34, 'Consecutive SFX variation must avoid immediate repeats');
    assert.ok(v1.pitchMult > 0.9 && v1.pitchMult < 1.1 && v3.gainMult > 0.7 && v3.gainMult < 1.3);

    // Channel priorities & voice stealing
    for (let i = 0; i < sfx.maxVoices; i++) {
      const node = sfx._acquireVoice(`amb_${i}`, AUDIO_PRIORITY.AMBIENT, 1.0, 'ambience');
      assert.ok(node, `Should allocate ambient voice ${i}`);
    }
    assert.equal(sfx._acquireVoice('amb_overflow', AUDIO_PRIORITY.AMBIENT, 1.0, 'ambience'), null, 'Ambient voice must be rejected when pool is full of ambient');
    const critNode = sfx._acquireVoice('hit', AUDIO_PRIORITY.CRITICAL, 0.5, 'sfx');
    assert.ok(critNode, 'CRITICAL voice must steal from AMBIENT pool');
    assert.equal(sfx._acquireVoice('amb_after_crit', AUDIO_PRIORITY.AMBIENT, 0.5, 'ambience'), null, 'AMBIENT voice must be gated during critical hold');

    // Non-pumping ducking
    sfx.duckMusicDb(-12, 0.5);
    const strongDuck = sfx._duckLevelLinear;
    assert.ok(Math.abs(strongDuck - dbToLinear(-12)) < 1e-4, 'Strong duck must lower gain to -12 dB');
    sfx.duckMusicDb(-4, 0.1);
    assert.ok(Math.abs(sfx._duckLevelLinear - strongDuck) < 1e-4, 'Weaker duck must not pop music back up (no pumping)');

    // Adaptive music state
    sfx.setMusicState({ speed: 16, isTurbo: false, biome: 'classic', rain: 0, inTunnel: false, inMenu: false });
    const baseBpm = sfx._targetMusicBpm;
    const baseIntensity = sfx._musicIntensity;
    sfx.setMusicState({ speed: 30, isTurbo: true, biome: 'sertao_brabo', rain: 0, inTunnel: false, inMenu: false });
    assert.ok(sfx._targetMusicBpm > baseBpm, 'Turbo + higher speed must raise target BPM');
    assert.ok(sfx._musicIntensity > baseIntensity, 'Turbo + higher speed must raise music intensity');
    const openCutoff = sfx._lastMusicCutoff;
    sfx.setMusicState({ speed: 20, isTurbo: false, biome: 'sertao_brabo', rain: 0.85, inTunnel: true, inMenu: false });
    assert.ok(sfx._lastMusicCutoff < openCutoff, 'Tunnel + rain must lower music lowpass cutoff');

    sfx.setMusicState({ inMenu: true });
    assert.equal(sfx._musicInMenu, true);
    assert.ok(sfx._lastMusicCutoff <= 1850, 'Menu music must stay softened');
  } finally {
    sfx.stopMusic();
    globalThis.window = prevWindow;
  }
}
console.log('   OK: Audio Design verified.');

console.log('17) Verifying Game UI/UX (safe areas, multi-resolution scaling, ARIA/focus legibility, keyboard & swipe menu navigation)...');
{
  const {
    classifyMenuHorizontalSwipe,
    findNextDirectionalFocus,
    cycleIndex,
    MenuNavigationController,
  } = await import('../src/ui/MenuNavigation.js');

  // Swipe classification
  assert.equal(classifyMenuHorizontalSwipe({ startX: 220, startY: 200, endX: 135, endY: 210, durationMs: 180 }), 1, 'Left swipe must advance (+1)');
  assert.equal(classifyMenuHorizontalSwipe({ startX: 120, startY: 200, endX: 205, endY: 208, durationMs: 180 }), -1, 'Right swipe must go back (-1)');
  assert.equal(classifyMenuHorizontalSwipe({ startX: 200, startY: 200, endX: 140, endY: 275, durationMs: 180 }), 0, 'Vertical scroll gesture must be rejected');
  assert.equal(classifyMenuHorizontalSwipe({ startX: 220, startY: 200, endX: 100, endY: 200, durationMs: 180, isInteractiveSliderOrInput: true }), 0, 'Swipe starting on slider/input must be ignored');
  assert.equal(classifyMenuHorizontalSwipe({ startX: 200, startY: 200, endX: 175, endY: 200, durationMs: 180 }), 0, 'Short swipe must be ignored');
  assert.equal(cycleIndex(0, 3, -1), 2);
  assert.equal(cycleIndex(2, 3, 1), 0);

  // 2D directional focus on 5-column grid (2 rows)
  const grid = [];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 5; c++) {
      grid.push({ rect: { left: c * 60, top: r * 48, width: 52, height: 40 } });
    }
  }
  assert.equal(findNextDirectionalFocus(grid, 0, 'right'), 1);
  assert.equal(findNextDirectionalFocus(grid, 1, 'left'), 0);
  assert.equal(findNextDirectionalFocus(grid, 2, 'down'), 7);
  assert.equal(findNextDirectionalFocus(grid, 7, 'up'), 2);

  // Home 2-button bar focus
  const homeBar = [
    { rect: { left: 12, top: 600, width: 160, height: 58 } },
    { rect: { left: 182, top: 600, width: 160, height: 58 } },
  ];
  assert.equal(findNextDirectionalFocus(homeBar, 0, 'right'), 1);
  assert.equal(findNextDirectionalFocus(homeBar, 1, 'left'), 0);

  // MenuNavigationController: Tab trap, Escape stack, Tab/Swipe cycling, range slider arrow passthrough
  const makeMockBtn = (id, classList = [], rect = { left: 0, top: 0, width: 80, height: 40 }, tagName = 'BUTTON', type = 'button') => {
    const el = {
      id,
      tagName,
      type,
      disabled: false,
      style: { display: 'block' },
      classList: { contains: (c) => classList.includes(c) },
      getAttribute: () => null,
      getBoundingClientRect: () => rect,
      getClientRects: () => [rect],
      focus() { mockActive = el; },
      click() { el._clicked = (el._clicked || 0) + 1; },
    };
    return el;
  };
  let mockActive = null;
  const tabRec = makeMockBtn('tabRec', ['btn-tab'], { left: 0, top: 0, width: 90, height: 36 });
  const tabBp = makeMockBtn('tabBp', ['btn-tab'], { left: 100, top: 0, width: 90, height: 36 });
  const volSlider = makeMockBtn('masterVolSlider', [], { left: 0, top: 60, width: 180, height: 28 }, 'INPUT', 'range');
  const closeBtn = makeMockBtn('closeTop', [], { left: 210, top: 0, width: 40, height: 40 });
  const modalEls = [tabRec, tabBp, volSlider, closeBtn];
  const mockModal = { querySelectorAll: () => modalEls };

  let activeCtx = 'topMenu';
  const steppedTabs = [];
  const backLog = [];
  const nav = new MenuNavigationController({
    getActiveContext: () => activeCtx,
    getContainerForContext: () => mockModal,
    handlers: {
      onStepTopMenuTab: (delta) => steppedTabs.push(delta),
      onBack: (ctx) => { backLog.push(ctx); activeCtx = ctx === 'lore' ? 'topMenu' : ctx === 'topMenu' ? 'pause' : ctx === 'pause' ? 'gameOver' : 'home'; },
    },
  });

  // Tab trap forward & backward
  mockActive = closeBtn;
  assert.equal(nav.handleKeyDown({ code: 'Tab', activeElement: closeBtn, shiftKey: false, preventDefault() {} }), true);
  assert.equal(mockActive, tabRec, 'Tab on last element must wrap to first');
  assert.equal(nav.handleKeyDown({ code: 'Tab', activeElement: tabRec, shiftKey: true, preventDefault() {} }), true);
  assert.equal(mockActive, closeBtn, 'Shift+Tab on first element must wrap to last');

  // ArrowRight on tab bar steps tab
  assert.equal(nav.handleKeyDown({ code: 'ArrowRight', activeElement: tabRec, preventDefault() {} }), true);
  assert.deepEqual(steppedTabs, [1]);

  // Range slider preserves ArrowLeft / ArrowRight
  assert.equal(nav.handleKeyDown({ code: 'ArrowRight', activeElement: volSlider, preventDefault() {} }), false, 'Range slider must keep native ArrowRight');
  assert.equal(nav.handleKeyDown({ code: 'ArrowLeft', activeElement: volSlider, preventDefault() {} }), false, 'Range slider must keep native ArrowLeft');

  // Escape stack: lore -> topMenu -> pause -> gameOver
  activeCtx = 'lore';
  nav.handleKeyDown({ code: 'Escape', activeElement: closeBtn, preventDefault() {} });
  nav.handleKeyDown({ code: 'Escape', activeElement: closeBtn, preventDefault() {} });
  nav.handleKeyDown({ code: 'Escape', activeElement: closeBtn, preventDefault() {} });
  nav.handleKeyDown({ code: 'Escape', activeElement: closeBtn, preventDefault() {} });
  assert.deepEqual(backLog, ['lore', 'topMenu', 'pause', 'gameOver']);

  // HTML & CSS invariants
  const html = fs.readFileSync('index.html', 'utf8');
  const css = fs.readFileSync('src/styles/main.css', 'utf8');
  assert.ok(html.includes('viewport-fit=cover'), 'Missing viewport-fit=cover in index.html');
  for (const dialogId of ['storyModeModal', 'phaseLevelsModal', 'topMenuModal', 'lorePageOverlay', 'pauseOverlay', 'levelCompleteOverlay', 'gameOverOverlay']) {
    const match = html.match(new RegExp(`id="${dialogId}"[^>]*role="dialog"`));
    assert.ok(match, `Missing role="dialog" on #${dialogId}`);
  }
  assert.ok(html.includes('role="tabpanel"') && html.includes('aria-controls="panelBackpack"'), 'Missing ARIA tabpanel wiring in index.html');
  for (const token of ['--safe-top', '--safe-right', '--safe-bottom', '--safe-left', 'tabular-nums', ':focus-visible', 'prefers-reduced-motion']) {
    assert.ok(css.includes(token), `Missing ${token} in src/styles/main.css`);
  }
  const mainJs = fs.readFileSync('src/main.js', 'utf8');
  assert.ok(mainJs.includes('isInitialAssetsReady'), 'src/main.js must gate initial overlays on isInitialAssetsReady');
  assert.ok(html.includes('id="splashLoadingPill"'), 'index.html must include splashLoadingPill');
  nav.dispose();
}
console.log('   OK: Game UI/UX verified.');

console.log('18) Verifying Performance Optimization (zero-alloc queries, instanced sky/rain, frozen materials, particle pooling, CPU frame budget)...');
{
  const terrainOut = {};
  const t1 = evaluateSegmentTerrain('sertao_morro', 12, 0, 24, [0, 1], undefined, terrainOut);
  assert.equal(t1, terrainOut, 'evaluateSegmentTerrain must reuse passed out object');
  assert.ok(t1.y > 1.5, 'Reused terrainOut must hold accurate elevation');

  const groundOut = {};
  world.reset({ mode: 'sertao_only', startBiome: 'sertao_brabo' });
  const g1 = world.getGroundHeightAt(12, 0, groundOut);
  assert.equal(g1, groundOut, 'getGroundHeightAt must reuse passed out object');
  const segOut = {};
  const s1 = world.getSegmentInfoAtWorldZ(12, segOut);
  assert.equal(s1, segOut, 'getSegmentInfoAtWorldZ must reuse passed out object');

  // Instanced stars & rain drops (draw call reduction)
  assert.ok(world._stars.length === 60 && world._stars[0].mesh.isAnInstance, 'Night stars must use InstancedMesh');
  assert.ok(world._rainDrops.length === 42 && world._rainDrops[0].mesh.isAnInstance, 'Rain drops must use InstancedMesh');
  assert.equal(world._materials.road.isFrozen, true, 'Static road material must be frozen');
  assert.equal(world._materials.creekWater.isFrozen, false, 'Animated water material must remain unfrozen');

  // Particle ring-buffer pooling
  obsMgr.reset();
  const spA = obsMgr._acquireSpark();
  spA.active = true;
  const spB = obsMgr._acquireSpark();
  assert.ok(spA && spB && spA !== spB, 'Ring-buffer spark acquisition must return distinct pooled sparks');

  // Steady-state 300-frame CPU budget check (< 5.0 ms p95 in NullEngine)
  const simTimes = [];
  for (let i = 0; i < 60; i++) {
    world.update(1 / 60, dummySfx);
    world.getGroundHeightAt(0, 0, groundOut);
  }
  for (let i = 0; i < 300; i++) {
    const t0 = performance.now();
    world.update(1 / 60, dummySfx);
    world.getGroundHeightAt(0, 0, groundOut);
    obsMgr.update(1 / 60, 22, i * 0.36, dummyPlayer, dummySfx, () => {}, () => {}, () => {}, {
      invulnerable: true,
      getGroundInfo: (zW, xW) => world.getGroundHeightAt(zW, xW, groundOut),
      getSegmentInfo: (zW) => world.getSegmentInfoAtWorldZ(zW, segOut),
      playerGroundY: groundOut.y,
      playerGroundInfo: groundOut,
    });
    simTimes.push(performance.now() - t0);
  }
  simTimes.sort((a, b) => a - b);
  const p95 = simTimes[Math.floor(simTimes.length * 0.95)];
  assert.ok(p95 < 5.0, `Expected steady-state CPU p95 < 5.0ms, got ${p95.toFixed(3)}ms`);
  console.log(`   OK: Performance Optimization verified (300-frame sim p95=${p95.toFixed(3)}ms, instanced stars/rain, frozen mats).`);
}

console.log('19) Verifying Game Loop invariants (SW precache parity, focus stack cleanup, save guards)...');
{
  const swText = fs.readFileSync('public/sw.js', 'utf8');
  for (const glb of glbFiles) {
    assert.ok(swText.includes(`./models/${glb}`), `public/sw.js PRECACHE_URLS missing ./models/${glb}`);
  }
  const { MenuNavigationController } = await import('../src/ui/MenuNavigation.js');
  const nav = new MenuNavigationController({});
  nav.onContextOpened(null, null);
  nav.onContextOpened(null, null);
  assert.equal(nav._focusStack.length, 2);
  nav.clearFocusStack();
  assert.equal(nav._focusStack.length, 0, 'clearFocusStack must reset focus stack across pause/retry cycles');
  const mainJs = fs.readFileSync('src/main.js', 'utf8');
  assert.ok(mainJs.includes('emitFeedbackTier') && mainJs.includes('SHAKE_STRENGTH_KEY'), 'Missing game-feel feedback tiers / shake toggle');
  assert.ok(htmlText.includes('id="reduceShakeBtn"'), 'Missing #reduceShakeBtn accessibility toggle in index.html');
  const geJs = fs.readFileSync('src/core/GameEngine.js', 'utf8');
  assert.ok(geJs.includes('setTunnelDarkening'), 'Missing tunnel lighting darkening in GameEngine.js');
  const sfxJs = fs.readFileSync('src/audio/SoundFX.js', 'utf8');
  assert.ok(!sfxJs.includes('gain.connect(this.master)'), 'All active SFX gains should route via _acquireVoice');
  nav.dispose();
  console.log('   OK: Game Loop invariants verified.');
}

eng.dispose();
console.log('ALL QA CHECKS PASSED!');
