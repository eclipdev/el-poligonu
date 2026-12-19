// SHOOT FPS: tamamen sanal kapalı poligon. Kamera yalnızca eli izler; el konumu nişanı, el derinliği ADS'yi yönetir.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildRange, makePlate } from '../range.js';
import { S, save } from '../core/settings.js';
import { sound } from '../core/audio.js';
import { Effects } from '../core/fx.js';
import { getWeapon, WeaponState } from '../core/weapons.js';
import { AimController, Calibrator, defaultCalib } from '../core/aim.js';
import { ui } from '../core/ui.js';

const D2R = Math.PI / 180, EYE = 1.62;
let built = false, active = false, ctx, canvas, fxc, fx, renderer, sceneW, sceneG, camF, camG, gun, range, fxs, wdef, ws, plates = [], walls = [];
let W = 0, H = 0, mouseMode = false, facing = 'user';
const aim = new AimController();
const cal = new Calibrator();
const player = { x: 0, z: 0 };
const keys = {};
const G = { on: false, mode: 'free', state: 'idle', time: 0, wait: 0, shots: 0, hits: 0, pts: 0, tally: { A: 0, C: 0, D: 0, steel: 0, miss: 0 }, splits: [], reflex: null };
const ray = new THREE.Raycaster();
let trigWas = false, openFrames = 0, rmb = false, calStep = null, calT = 0;

// ---------- doku yardımcıları ----------
function tex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(...rep); t.anisotropy = 4; return t;
}
function noise(x, w, h, base, amp, n = 6000, size = 2) {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { const v = Math.random() * amp; x.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${v})`; x.fillRect(Math.random() * w, Math.random() * h, size, size); }
}

// ---------- harita: kapalı atış alanı (12 x 32 m) ----------
function buildMap(scene) {
  const FL = EYE, L = 32, Wd = 12, Ht = 3.4;
  const concrete = tex(512, 512, (x, w, h) => { noise(x, w, h, '#6b6a66', .06, 9000); x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 2; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(0, i * 128); x.lineTo(w, i * 128); x.stroke(); } }, [Wd / 4, L / 4]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(Wd, L), new THREE.MeshStandardMaterial({ map: concrete, roughness: .92 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, -FL, -L / 2 + 2); floor.receiveShadow = true; scene.add(floor);
  // mesafe çizgileri
  const marks = tex(1024, 64, (x, w, h) => { x.fillStyle = '#e8e2cf'; x.fillRect(0, 26, w, 12); }, [1, 1]);
  for (const d of [5, 10, 15, 20, 25]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(Wd - .4, .08), new THREE.MeshBasicMaterial({ color: 0xd9d2bd, transparent: true, opacity: .55 }));
    m.rotation.x = -Math.PI / 2; m.position.set(0, -FL + .003, -d); scene.add(m);
    const num = tex(128, 64, x => { x.fillStyle = '#d9d2bd'; x.font = 'bold 46px Arial'; x.textAlign = 'center'; x.fillText(d + 'm', 64, 50); });
    const nm = new THREE.Mesh(new THREE.PlaneGeometry(.6, .3), new THREE.MeshBasicMaterial({ map: num, transparent: true, opacity: .7 }));
    nm.rotation.x = -Math.PI / 2; nm.position.set(-Wd / 2 + .7, -FL + .004, -d + .3); scene.add(nm);
  }
  // duvarlar: akustik panel
  const panel = tex(512, 512, (x, w, h) => { noise(x, w, h, '#3a3d42', .05, 7000); x.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 4; i++) x.fillRect(i * 128, 0, 4, h); }, [L / 3, 1]);
  const wallMat = new THREE.MeshStandardMaterial({ map: panel, roughness: .95 });
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(L, Ht), wallMat); w.rotation.y = -s * Math.PI / 2; w.position.set(s * Wd / 2, -FL + Ht / 2, -L / 2 + 2); w.receiveShadow = true; scene.add(w); walls.push(w);
  }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(Wd, Ht), new THREE.MeshStandardMaterial({ color: 0x2a2b2e, roughness: .95 })); back.position.set(0, -FL + Ht / 2, 2); back.rotation.y = Math.PI; scene.add(back); walls.push(back);
  // mermi tutucu (eğimli kauçuk bariyer) ve arka duvar
  const berm = new THREE.Mesh(new THREE.BoxGeometry(Wd, 2.2, 3), new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 1 }));
  berm.position.set(0, -FL + .6, -L + 2.6); berm.rotation.x = -.5; scene.add(berm); walls.push(berm);
  const far = new THREE.Mesh(new THREE.PlaneGeometry(Wd, Ht), new THREE.MeshStandardMaterial({ color: 0x232427, roughness: 1 })); far.position.set(0, -FL + Ht / 2, -L + 2); scene.add(far); walls.push(far);
  // tavan ve şaşırtma levhaları
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(Wd, L), new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 1 })); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, -FL + Ht, -L / 2 + 2); scene.add(ceil);
  const baffleMat = new THREE.MeshStandardMaterial({ color: 0x2c2e33, roughness: .9 });
  for (let z = -3; z > -L + 4; z -= 4) { const b = new THREE.Mesh(new THREE.BoxGeometry(Wd, .5, .08), baffleMat); b.position.set(0, -FL + Ht - .3, z); b.rotation.x = .45; scene.add(b); }
  // ışık şeritleri
  const lamp = new THREE.MeshBasicMaterial({ color: 0xfff6e2 });
  for (let z = -1; z > -L + 4; z -= 4) for (const x of [-3, 0, 3]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.12, .03, 1.4), lamp); l.position.set(x, -FL + Ht - .02, z); scene.add(l); }
  // atış masası ve kabin bölmeleri
  const wood = tex(256, 256, (x, w, h) => { noise(x, w, h, '#6d5a43', .08, 3000, 1); for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(40,25,10,.15)'; x.fillRect(0, Math.random() * h, w, 1); } });
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.6, .05, .55), new THREE.MeshStandardMaterial({ map: wood, roughness: .7 }));
  bench.position.set(0, -FL + 1.05, -.75); bench.castShadow = true; bench.receiveShadow = true; scene.add(bench);
  const partMat = new THREE.MeshStandardMaterial({ color: 0x4a4e55, roughness: .7, metalness: .2 });
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.05, 1.9, 1.6), partMat); p.position.set(s * .9, -FL + .95, -.3); p.castShadow = true; scene.add(p); walls.push(p); }
  // ışıklar
  scene.add(new THREE.HemisphereLight(0xdfe6f2, 0x3a342c, .75));
  const key = new THREE.DirectionalLight(0xfff2dc, 1.5); key.position.set(-2, Ht - FL + 2, 2); key.target.position.set(0, -FL, -14);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -7, right: 7, top: 10, bottom: -18, near: .5, far: 40 });
  scene.add(key, key.target);
  for (const z of [-6, -13]) { const sp = new THREE.SpotLight(0xffe9c4, 18, 14, .5, .6, 1.6); sp.position.set(0, -FL + Ht - .1, z + 2); sp.target.position.set(0, -FL, z - 1); scene.add(sp, sp.target); }
  return { L, Wd, Ht };
}

function build() {
  const $ = ui.$;
  canvas = $('glF'); fxc = $('fx'); fx = fxc.getContext('2d');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.autoClear = false;
  sceneW = new THREE.Scene(); sceneW.background = new THREE.Color(0x101113); sceneW.fog = new THREE.Fog(0x101113, 18, 40);
  sceneG = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), .04).texture;
  sceneW.environment = env; sceneG.environment = env;
  camF = new THREE.PerspectiveCamera(60, 1, .03, 120); camF.rotation.order = 'YXZ';
  camG = new THREE.PerspectiveCamera(60, 1, .005, 5);
  sceneG.add(new THREE.HemisphereLight(0xe8eef8, 0x3a342c, 1.1));
  const k = new THREE.DirectionalLight(0xfff2dc, 1.6); k.position.set(-.5, 1, .4); sceneG.add(k);
  buildMap(sceneW);
  // hedef dizilişi: kabinin önünde, mesafe çizgilerine göre
  range = buildRange(sceneW, { floor: EYE, lights: false, shadowFloor: false, face: [0, 0],
    layout: [['paper', -1.3, -7], ['paper', 1.3, -7], ['popper', -2.6, -12], ['popper', 0, -12.5], ['popper', 2.6, -12], ['paper', 0, -17], ['gong', -2, -22], ['gong', 2.2, -22]] });
  // refleks plakaları: 3 sıra x 5 sütun
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
    const p = makePlate(.14 + r * .02); p.grp.position.set((c - 2) * 1.6 + (r % 2) * .5, -EYE + .9 + (r === 1 ? .45 : 0), -6 - r * 4.5); sceneW.add(p.grp); plates.push(p); p.reset(); p.update(1);
  }
  wdef = getWeapon(S.weapon); ws = new WeaponState(wdef);
  gun = wdef.build(); sceneG.add(gun.root);
  fxs = new Effects(sceneG);
  addEventListener('resize', resize);
  addEventListener('keydown', e => { keys[e.code] = true; if (!active) return; if (e.code === 'KeyR') reload(); if (e.code === 'Space') fire(); });
  addEventListener('keyup', e => { keys[e.code] = false; });
  const t = $('touch');
  t.addEventListener('pointerdown', e => {
    if (!active) return;
    if (e.button === 2) { rmb = true; return; }
    if (mouseMode && e.pointerType === 'mouse' && document.pointerLockElement !== t) { t.requestPointerLock?.(); return; }
    if (calStep) return;
    fire();
  });
  t.addEventListener('pointerup', e => { if (e.button === 2) rmb = false; });
  t.addEventListener('contextmenu', e => { if (active) e.preventDefault(); });
  t.addEventListener('pointermove', e => {
    if (!active || !mouseMode) return;
    const locked = document.pointerLockElement === t;
    if (locked || e.pointerType === 'touch' && e.buttons) {
      const k = (locked ? .0022 : .005) * S.sens * (1 - aim.ads * .45);
      aim.body -= e.movementX * k; aim.pitch = Math.max(-1.2, Math.min(1.2, aim.pitch - e.movementY * k));
    }
  });
  built = true;
}

function resize() {
  if (!active) return;
  W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight;
  const q = S.quality === 'low' ? .75 : S.quality === 'high' ? Math.min(2, devicePixelRatio || 1) : Math.min(1.25, devicePixelRatio || 1);
  renderer.setPixelRatio(q); renderer.setSize(W, H, false);
  fxc.width = W; fxc.height = H;
  for (const c of [camF, camG]) { c.aspect = W / H; c.updateProjectionMatrix(); }
}

// ---------- silah duruşu (kamera uzayı) ----------
const qBase = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2); // silahın +x'i ileri (-z)
function poseGun(now, dt) {
  const a = aim.ads, t = now / 1000;
  const sway = (1 - a * .7);
  const hipQ = qBase.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, .06, 0)));
  const cantSign = facing === 'user' ? -1 : 1;
  const cant = mouseMode ? 0 : ctx.tracker.hand.cant * cantSign * (1 - a);
  const rl = ws.reload > 0 ? Math.sin(Math.min(1, ws.reload) * Math.PI) : 0;
  const q = qBase.clone().slerp(hipQ, 1 - a).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(cant + rl * .6, 0, ws.recoil * (1 - a * .4) - rl * .8)));
  gun.root.quaternion.copy(q);
  // nişanda gez tam merkezde
  const adsPos = new THREE.Vector3(0, 0, wdef.ads.z).sub(gun.rearSight.clone().applyQuaternion(qBase));
  const hip = new THREE.Vector3(wdef.hip.x, wdef.hip.y, wdef.hip.z);
  const pos = hip.lerp(adsPos, a);
  // el hareketi silahı hafifçe sürükler, nefes salınımı
  pos.x += (.004 * Math.sin(t * 1.3) + aim.tx * .012) * sway;
  pos.y += (.005 * Math.sin(t * .9 + 1) - aim.ty * .01) * sway - rl * .08;
  pos.z += ws.back * .9;
  gun.root.position.copy(pos);
  gun.slide.position.x = -Math.min(1, ws.slide) * wdef.slideTravel;
  gun.root.updateMatrixWorld(true);
}

// ---------- ateş ----------
function fire() {
  if (!G.on || calStep) return;
  const now = performance.now();
  if (!ws.canFire(now)) return;
  if (G.mode === 'timer' && G.state === 'wait') { ui.tip('Bipten önce ateş etme'); return; }
  if (ws.ammo <= 0) { sound.click(); ws.last = now; ui.tip(mouseMode ? 'Şarjör boş: R' : 'Şarjör boş: avucunu aç ya da R'); return; }
  ws.fire(now); G.shots++; sound.shot(); navigator.vibrate?.(30);
  const dir = new THREE.Vector3(0, 0, -1);
  fxs.muzzle(gun, dir.clone());
  // mermi: kamera merkezinden, kalçada daha geniş saçılma
  const spread = wdef.spread * (1 + 3 * (1 - aim.ads));
  const d = new THREE.Vector3((Math.random() - .5) * 2 * spread, (Math.random() - .5) * 2 * spread, -1).normalize().applyQuaternion(camF.quaternion);
  ray.set(camF.position, d); ray.far = 60;
  // ışın testi görünmezleri de vurur: refleks modunda gizli hedefleri dahil etme
  const targets = [...(G.mode === 'reflex' ? [] : range.hittables()), ...plates.filter(p => p.alive).map(p => p.mesh)];
  const hits = ray.intersectObjects([...targets, ...walls], false);
  const hit = hits[0];
  let label = 'Iska';
  if (hit && hit.object.userData.t) {
    const t = hit.object.userData.t, res = t.hit(hit.object.worldToLocal(hit.point.clone()));
    if (res.steel) sound.steel(hit.distance, t.kind === 'gong' ? 330 : t.kind === 'plate' ? 700 : 520); else sound.paper(hit.distance);
    fxs.puff(sceneW, res.steel ? 'spark' : 'dust', hit.point.clone(), new THREE.Vector3(0, .2, 0), res.steel ? .08 : .05, .5, .35, .8);
    if (t.kind === 'plate') { if (res.pts) onReflexHit(t, now); label = res.pts ? 'Plaka' : 'Iska'; }
    else { label = res.steel ? (res.pts ? 'Çelik' : 'Çelik (yerde)') : res.zone + ' bölgesi'; if (res.steel) G.tally.steel++; else G.tally[res.zone]++; }
    if (res.pts) { G.pts += res.pts; G.hits++; } else G.tally.miss++;
  } else {
    G.tally.miss++;
    const p = hit ? hit.point : null;
    if (p) fxs.puff(sceneW, 'dust', p.clone(), new THREE.Vector3(0, .25, 0), .1, .8, .8, .55);
  }
  aim.kick += wdef.recoil.climb * (1 - aim.ads * .3);
  if (G.mode === 'timer' && G.state === 'run') { G.splits.push(G.time); if (range.done()) finish(); }
  ui.last(label);
}
export function reload() {
  if (!active) return;
  if (ws.startReload(wasLocked => { if (wasLocked) sound.slide(); })) { sound.mag(true); setTimeout(() => sound.mag(false), 520); }
}

// ---------- refleks ----------
const REFLEX_N = 20;
function reflexNext(now) {
  const R = G.reflex; if (R.n >= REFLEX_N) { finish(); return; }
  const free = plates.filter(p => !p.alive && p !== R.lastPlate);
  const p = free[Math.floor(Math.random() * free.length)];
  R.lastPlate = p; R.cur = p; R.n++; p.show(now); R.deadline = now + Math.max(700, 1500 - R.n * 30);
}
function onReflexHit(p, now) {
  const R = G.reflex; if (!R || p !== R.cur) return;
  R.times.push((now - p.born) / 1000); R.cur = null; R.gap = .35 + Math.random() * .7; sound.ping();
}
function reflexUpdate(dt, now) {
  const R = G.reflex;
  if (R.cur && now > R.deadline) { R.cur.hide(); R.cur = null; R.missed++; R.gap = .4; sound.pop(); ui.last('Kaçtı'); }
  if (!R.cur) { R.gap -= dt; if (R.gap <= 0) reflexNext(now); }
}

// ---------- oyun durumu ----------
function newGame(mode) {
  Object.assign(G, { on: true, mode, state: mode === 'timer' ? 'wait' : 'run', wait: 1.6 + Math.random() * 2, time: 0, shots: 0, hits: 0, pts: 0, tally: { A: 0, C: 0, D: 0, steel: 0, miss: 0 }, splits: [], reflex: null });
  ws.reset(); range.resetAll(); plates.forEach(p => p.reset());
  const showRange = mode !== 'reflex';
  range.targets.forEach(t => t.grp.visible = showRange);
  if (mode === 'reflex') G.reflex = { n: 0, cur: null, gap: 1.5, times: [], missed: 0, lastPlate: null };
  aim.reset(); player.x = 0; player.z = 0;
  ui.tip({ free: 'Serbest atış: hedefleri istediğin sırayla vur', timer: 'Bip sesini bekle, sonra bütün hedefleri vur', reflex: 'Turuncu çerçeveli plakalar belirince hemen vur' }[mode], 2.6);
}
function finish() {
  G.state = 'done'; G.on = false;
  const acc = G.shots ? Math.round(G.hits / G.shots * 100) : 0;
  if (G.mode === 'reflex') {
    const R = G.reflex, avg = R.times.length ? R.times.reduce((a, b) => a + b, 0) / R.times.length : 0;
    const best = R.times.length ? Math.min(...R.times) : 0;
    ui.result({ title: 'Refleks · FPS', big: avg ? avg.toFixed(3) + ' s' : '–',
      rows: [['Vurulan', `${R.times.length}/${REFLEX_N}`], ['Kaçan', R.missed], ['En hızlı', best ? best.toFixed(3) + ' s' : '–'], ['Atış', G.shots], ['İsabet', acc + '%'], ['Puan', G.pts]],
      foot: 'Ortalama tepki süresi', again: () => { ui.hideResult(); newGame('reflex'); } });
  } else {
    const t = G.time, hf = G.pts / Math.max(.01, t);
    ui.result({ title: 'Süreli parkur · FPS', big: t.toFixed(2) + ' s',
      rows: [['Atış', G.shots], ['A', G.tally.A], ['C', G.tally.C], ['D', G.tally.D], ['Çelik', G.tally.steel], ['Iska', G.tally.miss], ['İsabet', acc + '%'], ['İsabet faktörü', hf.toFixed(2)]],
      foot: G.splits.map((s, i) => (i ? (s - G.splits[i - 1]) : s).toFixed(2)).join('  ·  '), again: () => { ui.hideResult(); newGame('timer'); } });
  }
}
export function resetTargets() { if (!built) return; range.resetAll(); G.shots = 0; G.hits = 0; G.pts = 0; G.tally = { A: 0, C: 0, D: 0, steel: 0, miss: 0 }; }

// ---------- kalibrasyon ----------
const CAL_STEPS = {
  find: { t: 'Elini göster', d: 'Elini tabanca tutar gibi kameraya göster. Kamera avucunu görsün.' },
  rest: { t: 'Rahat nişan konumu', d: 'Kolunu rahat bir nişan konumunda tut ve elini sabit bırak.' },
  ads: { t: 'Nişan alma (ADS)', d: 'Elini, silahı gözüne yaklaştırır gibi yüzüne doğru çek ve orada sabit tut.' },
  done: { t: 'Kalibrasyon tamam', d: 'Ayarlar kaydedildi. İstediğin zaman menüden yeniden kalibre edebilirsin.' },
};
function setCal(step) {
  calStep = step; calT = 0; cal.clear();
  document.body.classList.toggle('calibrating', !!step);
  const el = ui.$('calib');
  if (!step) { el.classList.add('hide'); return; }
  el.classList.remove('hide');
  ui.$('calTitle').textContent = CAL_STEPS[step].t; ui.$('calText').textContent = CAL_STEPS[step].d;
  ui.$('calSteps').querySelectorAll('i').forEach(i => i.classList.toggle('on', ['find', 'rest', 'ads', 'done'].indexOf(i.dataset.s) <= ['find', 'rest', 'ads', 'done'].indexOf(step)));
}
let calDraft = null, edgeT = 0;
const EDGE_MSG = { alt: 'Elin görüntünün altından taşıyor: elini biraz yukarı kaldır', 'üst': 'Elin görüntünün üstünden taşıyor: elini biraz indir', sol: 'Elin görüntünün kenarında: ortaya doğru getir', 'sağ': 'Elin görüntünün kenarında: ortaya doğru getir' };
function calibUpdate(dt) {
  const h = ctx.tracker.hand; calT += dt;
  let prog = 0, msg = '';
  if (ctx.tracker.lum < .16) msg = 'Işık yetersiz: daha aydınlık bir yere geç';
  else if (h.present && h.edge) msg = EDGE_MSG[h.edge];
  if (calStep === 'find') {
    msg = msg || (h.present ? 'El algılandı' : 'El aranıyor...');
    if (h.present && h.src === 'eklem') { calT += 0; prog = Math.min(1, (calDraft = (calDraft || 0) + dt) / .8); if (prog >= 1) { calDraft = null; setCal('rest'); } } else calDraft = 0;
  } else if (calStep === 'rest') {
    msg = msg || (h.present ? 'Sabit tut...' : 'El kayboldu');
    const ok = !h.edge && cal.feed(dt, h, 1.4); prog = Math.min(1, cal.stable / 1.4); if (h.edge) cal.clear();
    if (ok) { const m = cal.mean(); S.calib = { ...(S.calib || defaultCalib(facing)), x0: m.x, y0: m.y, D0: m.D, facing, v: 3 }; setCal('ads'); }
  } else if (calStep === 'ads') {
    const D0 = S.calib.D0, rel = h.present ? Math.abs(h.D - D0) / D0 : 0;
    msg = msg || (!h.present ? 'El kayboldu' : rel < .18 ? 'Elini yüzüne doğru çek' : 'Sabit tut...');
    const ok = rel >= .18 && !h.edge && cal.feed(dt, h, 1.0); prog = rel < .18 ? Math.min(.3, rel / .18 * .3) : .3 + .7 * Math.min(1, cal.stable);
    if (rel < .18) cal.clear();
    if (ok) { const m = cal.mean(); S.calib.Dads = m.D; S.calib.xa = m.x; S.calib.ya = m.y; S.calib.t = Date.now(); save(); setCal('done'); }
  } else if (calStep === 'done') { prog = 1; msg = 'Hazır'; if (calT > 1.2) { setCal(null); newGame(G.mode || 'free'); } }
  ui.$('calBar').style.transform = `scaleX(${prog.toFixed(3)})`; ui.$('calMsg').textContent = msg;
}
export function startCalibration() { if (!active || mouseMode) return; G.on = false; setCal('find'); }
export function skipCalibrationStep() {
  if (calStep === 'ads') { S.calib.Dads = S.calib.D0 * (facing === 'user' ? 1.35 : .72); S.calib.t = Date.now(); save(); setCal('done'); }
  else if (calStep) { S.calib = S.calib && S.calib.facing === facing && S.calib.v === 3 ? S.calib : { ...defaultCalib(facing), facing, v: 3 }; save(); setCal(null); newGame(G.mode || 'free'); }
}

// ---------- yaşam döngüsü ----------
export function start(c, mode, { mouse: useMouse = false, facing: f = 'user', calibrate = false } = {}) {
  ctx = c; if (!built) build();
  active = true; mouseMode = useMouse; facing = f;
  document.body.dataset.mode = 'fps';
  ctx.tracker.hfov = S.fov; ctx.tracker.allowSkin = false;
  resize();
  G.mode = mode;
  const needCal = !useMouse && (calibrate || !S.calib || S.calib.facing !== facing || S.calib.v !== 3);
  if (needCal) { G.on = false; setCal('find'); } else { setCal(null); newGame(mode); }
  requestAnimationFrame(loop);
}
export function stop() {
  active = false; G.on = false; setCal(null);
  if (ctx) ctx.tracker.allowSkin = true;
  if (document.pointerLockElement) document.exitPointerLock?.();
  if (built) renderer.clear();
}
export const info = () => ({ G, aim, ws, camF, player, plates, calStep });

let prev = performance.now();
const preview = { w: 0, h: 0 };
function loop(now) {
  if (!active) return;
  requestAnimationFrame(loop);
  const dt = Math.min(.05, (now - prev) / 1000) || .016; prev = now;
  const T = ctx.tracker, h = T.hand;
  if (!mouseMode) T.pump(now);
  const calib = S.calib && S.calib.facing === facing && S.calib.v === 3 ? S.calib : defaultCalib(facing);

  if (calStep) calibUpdate(dt);
  else if (!mouseMode) aim.update(dt, h, calib, S, facing === 'user');
  else { aim.ads += ((rmb ? 1 : 0) - aim.ads) * (1 - Math.exp(-12 * dt)); aim.kick *= Math.exp(-6 * dt); }

  // oyunda el kenara taşarsa kısa uyarı
  if (!mouseMode && !calStep && h.present && h.edge) { edgeT += dt; if (edgeT > .8 && !ui.tipping) { ui.tip(EDGE_MSG[h.edge], 2); edgeT = -3; } } else if (edgeT > 0) edgeT = 0;
  // tetik ve şarjör hareketleri
  if (G.on && !mouseMode && h.present) {
    if (h.trig && !trigWas) fire(); trigWas = h.trig;
    openFrames = h.open ? openFrames + 1 : 0; if (openFrames === 5) reload();
  }
  if (G.on) {
    if (G.mode === 'timer') {
      if (G.state === 'wait') { G.wait -= dt; if (G.wait <= 0) { G.state = 'run'; G.time = 0; sound.beep(); } }
      else if (G.state === 'run') G.time += dt;
    } else if (G.mode === 'reflex') { G.time += dt; reflexUpdate(dt, now); }
    else G.time += dt;
  }

  // klavye ile yürüme (kabin içinde sınırlı)
  const sp = 2.2 * dt, fw = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), st = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  if (fw || st) { const y = aim.lookYaw; player.x += (-Math.sin(y) * fw + Math.cos(y) * st) * sp; player.z += (-Math.cos(y) * fw - Math.sin(y) * st) * sp; player.x = Math.max(-5, Math.min(5, player.x)); player.z = Math.max(-1.2, Math.min(1.2, player.z)); }

  camF.position.set(player.x, 0, player.z);
  camF.rotation.set(aim.lookPitch, aim.lookYaw, 0);
  const fov = S.fovFPS * (1 - aim.ads * (1 - wdef.ads.fovMul));
  if (Math.abs(camF.fov - fov) > .01) { camF.fov = fov; camG.fov = Math.max(42, fov); camF.updateProjectionMatrix(); camG.updateProjectionMatrix(); }

  range.update(dt, G.mode === 'free');
  plates.forEach(p => p.update(dt));
  ws.update(dt);
  gun.root.visible = !calStep;
  poseGun(now, dt);
  fxs.update(dt, new THREE.Vector3(0, -9.8, 0).applyQuaternion(camF.quaternion.clone().invert()));

  renderer.clear(); renderer.render(sceneW, camF); renderer.clearDepth(); renderer.render(sceneG, camG);

  // kaplama: nişangah, kamera önizlemesi
  fx.clearRect(0, 0, W, H);
  if (!calStep && aim.ads < .9) {
    const g = 10 + 26 * (1 - aim.ads) + ws.recoil * 1.5, cx = W / 2, cy = H / 2;
    fx.globalAlpha = 1 - aim.ads; fx.strokeStyle = '#f2efe6'; fx.lineWidth = 2; fx.shadowColor = '#000'; fx.shadowBlur = 3;
    fx.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { fx.moveTo(cx + dx * g, cy + dy * g); fx.lineTo(cx + dx * (g + 10), cy + dy * (g + 10)); } fx.stroke();
    fx.fillStyle = '#ff7a1a'; fx.fillRect(cx - 1.5, cy - 1.5, 3, 3); fx.globalAlpha = 1; fx.shadowBlur = 0;
  }
  if (!mouseMode && ctx.video.readyState >= 2 && (calStep || S.dbg || !h.present)) drawPreview(calStep ? 1 : .55, calib);
  ui.tick(dt);
  if (G.on && !calStep && !mouseMode && !h.present && !ui.tipping) ui.tip('El kayboldu: elini kameraya göster (nişan son konumda tutuluyor)', .6);
  const acc = G.shots ? Math.round(G.hits / G.shots * 100) + '%' : '–';
  const big = G.mode === 'reflex' ? `${G.reflex ? G.reflex.n : 0}/${REFLEX_N}` : G.mode === 'timer' ? G.time.toFixed(2) : String(G.shots);
  const bigL = G.mode === 'reflex' ? 'plaka' : G.mode === 'timer' ? (G.state === 'wait' ? 'hazır ol' : 'saniye') : 'atış';
  ui.hud({ ammo: ws.ammo, mag: wdef.mag, big, bigL, score: G.pts, acc, track: mouseMode ? 'fare' : h.src, ads: aim.ads, showFps: S.showFps, det: mouseMode ? 0 : T.stats.rate });
}

// sol altta küçük kamera önizlemesi: el noktası, rahat konum ve ADS göstergesi
function drawPreview(scale, calib) {
  const v = ctx.video, vw = v.videoWidth, vh = v.videoHeight;
  const pw = Math.round(Math.min(W * .32, 360) * scale), ph = Math.round(pw * vh / vw);
  const x0 = calStep ? (W - pw) / 2 : 16, y0 = calStep ? H * .5 - ph * .35 : H - ph - 16;
  const mir = facing === 'user';
  if (calStep) { fx.fillStyle = '#0d0e10ee'; fx.fillRect(0, 0, W, H); }
  fx.save(); fx.globalAlpha = .92;
  if (mir) { fx.translate(x0 + pw, y0); fx.scale(-1, 1); fx.drawImage(v, 0, 0, pw, ph); } else fx.drawImage(v, x0, y0, pw, ph);
  fx.restore();
  fx.strokeStyle = '#ffffff40'; fx.lineWidth = 1; fx.strokeRect(x0 + .5, y0 + .5, pw - 1, ph - 1);
  const P = (nx, ny) => [x0 + (mir ? 1 - nx : nx) * pw, y0 + ny * ph];
  const h = ctx.tracker.hand;
  if (calStep) { const [a, b] = P(.2, .12), [c, d] = P(.8, .82); fx.setLineDash([6, 6]); fx.strokeStyle = '#ff7a1aaa'; fx.lineWidth = 1.5; fx.strokeRect(Math.min(a, c), b, Math.abs(c - a), d - b); fx.setLineDash([]); }
  if (h.lm) { fx.fillStyle = '#3f6'; for (const p of h.lm) { const [a, b] = P(p.x, p.y); fx.fillRect(a - 1.5, b - 1.5, 3, 3); } }
  if (!calStep || calStep === 'ads') { const [a, b] = P(calib.x0, calib.y0); fx.strokeStyle = '#ff7a1a'; fx.lineWidth = 2; fx.beginPath(); fx.arc(a, b, 8, 0, 7); fx.stroke(); }
  if (h.present) { const [a, b] = P(h.x, h.y); fx.fillStyle = h.src === 'eklem' ? '#f2efe6' : '#ffcf9f'; fx.beginPath(); fx.arc(a, b, 5, 0, 7); fx.fill(); }
}
