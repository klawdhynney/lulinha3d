import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  PHASES,
  STAGE_LEVELS,
  TOTAL_LEVELS,
} from '../src/progression/StageConfig.js';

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
const { SertaoWorld } = await import('../src/world/SertaoWorld.js');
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
  'src/progression/StageConfig.js',
];
for (const file of srcFiles) {
  const txt = fs.readFileSync(file, 'utf8');
  assert.ok(!txt.includes('alwaysSelectAsActiveMesh'), `${file} still contains alwaysSelectAsActiveMesh`);
  assert.ok(!txt.includes('lulinha_antigo'), `${file} still references lulinha_antigo`);
}
assert.ok(!fs.readFileSync('src/main.js', 'utf8').includes('casinha'), 'src/main.js still contains stale "casinha"');
console.log(`   OK: ${glbFiles.length} GLBs = ${totalModelMB.toFixed(2)} MB, 0 alwaysSelectAsActiveMesh.`);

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

for (const f of ['obs_cactus_low.glb', 'tatu.glb', 'lulinha.glb', 'vaca.glb']) {
  const data = fs.readFileSync(path.join('public/models', f));
  const res = await SceneLoader.ImportMeshAsync('', '', 'data:;base64,' + data.toString('base64'), scene, undefined, '.glb');
  assert.ok(res.meshes.length >= 2, `${f} failed to decode meshes`);
  if (f === 'lulinha.glb') {
    assert.equal(res.animationGroups.length, 5, 'lulinha.glb should keep 5 animation clips');
    const mt = res.meshes.find((m) => m.morphTargetManager)?.morphTargetManager?.numTargets || 0;
    assert.equal(mt, 6, 'lulinha.glb should preserve all 6 facial morph targets');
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
const VENOM = new Set(['jararaca', 'escorpiao', 'cascavel', 'enxame_abelhas', 'aranha_armadeira']);

for (const gLvl of [1, 10, 20, 21, 40, 41, 60, 61, 80]) {
  const cfg = STAGE_LEVELS[gLvl - 1];
  const runs = 40;
  let passRuns = 0;
  let sumSpawnedCoins = 0;
  let sumHoles = 0;
  const venomSeen = new Set();

  for (let r = 0; r < runs; r++) {
    obsMgr.reset();
    let dist = 0;
    const prevActiveCoins = new Set();
    const prevActiveHoles = new Set();
    let holesCount = 0;
    let coinValueSpawned = 0;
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
      for (const o of obsMgr.obstacles) {
        if (o.active) {
          if (VENOM.has(o.type)) venomSeen.add(o.type);
          if (o.hasWebSpider) venomSeen.add('aranha_armadeira');
          if (o.type === 'hole' && !prevActiveHoles.has(o)) {
            prevActiveHoles.add(o);
            holesCount++;
          }
        } else {
          prevActiveHoles.delete(o);
        }
      }
    }

    sumSpawnedCoins += coinValueSpawned;
    sumHoles += holesCount;
    if (coinValueSpawned >= cfg.targetCoins) passRuns++;
  }

  if (cfg.phaseIndex === 0) {
    assert.equal(venomSeen.size, 0, `Phase 1 leaked venomous animals: ${[...venomSeen].join(', ')}`);
  } else if (cfg.phaseIndex >= 2) {
    assert.ok(venomSeen.size >= 2, `Phase ${cfg.phaseIndex + 1} should include venomous obstacles`);
  }

  const avgCoins = sumSpawnedCoins / runs;
  const passPct = Math.round((passRuns * 100) / runs);
  assert.ok(
    passPct >= 90 && avgCoins >= cfg.targetCoins * 1.4,
    `P${cfg.phaseIndex + 1} L${cfg.levelInPhase} insufficient coin margin: avg ${avgCoins.toFixed(1)} vs target ${cfg.targetCoins} (${passPct}%)`
  );
  console.log(
    `   P${cfg.phaseIndex + 1} L${String(cfg.levelInPhase).padEnd(2)} | ${cfg.targetDist}m/${cfg.targetCoins}🪙 | avg spawned: ${avgCoins.toFixed(1)}🪙 | holes: ${(sumHoles / runs).toFixed(1)} | pass: ${passPct}% | venom: ${venomSeen.size}`
  );
}

console.log('5) Checking Sertão Lore Encyclopedia & UI wiring...');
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
assert.ok(htmlText.includes('id="homeLoreBtn"'), 'Missing homeLoreBtn in index.html');
assert.ok(htmlText.includes('id="lorePageOverlay"'), 'Missing lorePageOverlay in index.html');
assert.ok(!fs.readFileSync('src/main.js', 'utf8').includes('setActiveTab('), 'Stale setActiveTab() call still present');
console.log(`   OK: Pedrinho story + ${LORE_ENTRIES.length} encyclopedic entries & UI bindings verified.`);

eng.dispose();
console.log('ALL QA CHECKS PASSED!');
