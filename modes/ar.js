// SHOOT AR: arka kamera, gerçek elin üstünde silah, odaya sabit hedefler (eski El Poligonu davranışı).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildRange, FLOOR } from '../range.js';
import { S } from '../core/settings.js';
import { sound } from '../core/audio.js';
import { Effects } from '../core/fx.js';
import { getWeapon, WeaponState } from '../core/weapons.js';
import { ui } from '../core/ui.js';

const D2R = Math.PI / 180;
let built = false, active = false, ctx;
let bg, bgx, hA, hAx, hB, hBx, fxc, fx, rW, rG, sceneW, sceneG, camW, camG, gun, range, fxs, wdef, ws;
let W = 0, H = 0;
let vs = 1, vox = 0, voy = 0, Fs = 1000, VW = 1280, VH = 720;
const hand = { present: false, src: 'yok', sx: 0, sy: 0, D: .42, lm: null, trig: false, open: false, cant: 0, bend: 0, blob: null };
const G = { on: false, mode: 'free', state: 'idle', wait: 0, time: 0, shots: 0, hits: 0, splits: [], tally: { A: 0, C: 0, D: 0, steel: 0, miss: 0 }, pts: 0 };
const ray = new THREE.Raycaster();
let mouseMode = false, openFrames = 0, trigWas = false;
const mouse = { x: 0, y: 0 };

function build() {
  const $ = ui.$;
  video = ctx.video;
  bg = $('bg'); bgx = bg.getContext('2d');
  hA = $('handA'); hAx = hA.getContext('2d'); hB = $('handB'); hBx = hB.getContext('2d');
  fxc = $('fx'); fx = fxc.getContext('2d');
  const mkR = c => { const r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true }); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; return r; };
  rW = mkR($('glW')); rG = mkR($('glG'));
  rW.shadowMap.enabled = true; rW.shadowMap.type = THREE.PCFSoftShadowMap;
  sceneW = new THREE.Scene(); sceneG = new THREE.Scene();
  camW = new THREE.PerspectiveCamera(40, 1, .02, 200); camG = new THREE.PerspectiveCamera(40, 1, .005, 50);
  sceneW.environment = new THREE.PMREMGenerator(rW).fromScene(new RoomEnvironment(), .04).texture;
  sceneG.environment = new THREE.PMREMGenerator(rG).fromScene(new RoomEnvironment(), .04).texture;
  sceneG.add(new THREE.HemisphereLight(0xffffff, 0x302820, .9));
  const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(-.4, 1, .3); sceneG.add(key);
  wdef = getWeapon(S.weapon); ws = new WeaponState(wdef);
  gun = wdef.build(); sceneG.add(gun.root); gun.root.visible = false;
  range = buildRange(sceneW); range.setScale(S.dist);
  fxs = new Effects(sceneG);
  addEventListener('resize', resize);
  ui.$('touch').addEventListener('pointerdown', e => { if (!active) return; if (mouseMode) { mouse.x = e.clientX; mouse.y = e.clientY; } fire(); });
  ui.$('touch').addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
  built = true;
}
let video;

function resize() {
  if (!active) return;
  W = bg.clientWidth || innerWidth; H = bg.clientHeight || innerHeight;
  for (const c of [bg, hA, hB, fxc]) { c.width = W; c.height = H; }
  for (const r of [rW, rG]) { r.setPixelRatio(Math.min(1.25, devicePixelRatio || 1)); r.setSize(W, H, false); }
}

function fit() {
  VW = video.videoWidth || 1280; VH = video.videoHeight || 720;
  vs = Math.max(W / VW, H / VH); vox = (W - VW * vs) / 2; voy = (H - VH * vs) / 2;
  Fs = (VW / 2) / Math.tan(S.fov * D2R / 2) * vs;
  const fovV = 2 * Math.atan((H / 2) / Fs) / D2R;
  for (const c of [camW, camG]) { c.fov = fovV; c.aspect = W / H; c.updateProjectionMatrix(); }
}
const toScreen = p => ({ x: p.x * VW * vs + vox, y: p.y * VH * vs + voy, z: p.z * VW * vs });
const camPoint = (sx, sy, d) => new THREE.Vector3((sx - W / 2) * d / Fs, -(sy - H / 2) * d / Fs, -d);
const project = (v, cam) => { const q = v.clone().project(cam); return { x: (q.x + 1) / 2 * W, y: (1 - q.y) / 2 * H }; };
const toVideoN = p => ({ x: (p.x - vox) / vs / VW, y: (p.y - voy) / vs / VH });

// takipçinin video-normalize çıktısını ekrana çevir
function syncHand() {
  const T = ctx.tracker.hand;
  hand.present = T.present; hand.src = T.src; hand.D = T.D;
  hand.sx = T.x * VW * vs + vox; hand.sy = T.y * VH * vs + voy;
  hand.lm = T.lm ? T.lm.map(toScreen) : null; hand.trig = T.trig; hand.open = T.open; hand.cant = T.cant; hand.bend = T.bend;
  hand.blob = T.blob ? { x: T.blob.x * VW * vs + vox, y: T.blob.y * VH * vs + voy } : null;
}

// ---------- jiroskop ----------
let gyro = null;
addEventListener('deviceorientation', e => { if (e.alpha != null) gyro = { a: e.alpha, b: e.beta, g: e.gamma }; });
const zee = new THREE.Vector3(0, 0, 1), eul = new THREE.Euler(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(-Math.sqrt(.5), 0, 0, Math.sqrt(.5));
const qDev = new THREE.Quaternion();
function deviceQuat(q) {
  const o = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * D2R;
  eul.set(gyro.b * D2R, gyro.a * D2R, -gyro.g * D2R, 'YXZ'); q.setFromEuler(eul); q.multiply(q1); q.multiply(q0.setFromAxisAngle(zee, -o)); return q;
}
export function recenter() {
  if (!built) return;
  if (gyro && S.anchor === 'room') {
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(deviceQuat(qDev));
    range.world.rotation.y = Math.atan2(-f.x, -f.z);
    camW.quaternion.copy(qDev);
  } else { range.world.rotation.y = 0; camW.quaternion.identity(); }
}

// ---------- silah duruşu ----------
const Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), tmp = new THREE.Vector3();
const shot = { origin: new THREE.Vector3(), dir: new THREE.Vector3(), aim: null };
function poseGun(now) {
  const Dg = hand.rD / S.zoom;
  const Hc = camPoint(hand.rx, hand.ry, Dg);
  const t = now / 1000;
  const sway = new THREE.Vector3(.0011 * Math.sin(t * 1.3) + .0006 * Math.sin(t * 3.7), .0014 * Math.sin(t * .8 + 1) + .0005 * Math.sin(t * 2.9), 0);
  let f = Hc.clone().normalize();
  const upRef = new THREE.Vector3(Math.sin(hand.cant), Math.cos(hand.cant), 0);
  for (let i = 0; i < 3; i++) {
    const up = upRef.clone().addScaledVector(f, -upRef.dot(f)).normalize();
    M4.makeBasis(f, up, tmp.crossVectors(f, up)); Q.setFromRotationMatrix(M4);
    f = gun.rearSight.clone().applyQuaternion(Q).add(Hc).normalize();
  }
  f.add(sway).normalize();
  const up = upRef.clone().addScaledVector(f, -upRef.dot(f)).normalize();
  M4.makeBasis(f, up, tmp.crossVectors(f, up)); Q.setFromRotationMatrix(M4);
  shot.origin.copy(gun.rearSight).applyQuaternion(Q).add(Hc);
  shot.dir.copy(f);
  const rl = ws.reload > 0 ? Math.sin(Math.min(1, ws.reload) * Math.PI) : 0;
  const q = Q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rl * .5, 0, ws.recoil - rl * .7)));
  gun.root.quaternion.copy(q);
  gun.root.position.copy(Hc).addScaledVector(f, -ws.back).add(new THREE.Vector3(0, -rl * .08, 0));
  gun.slide.position.x = -Math.min(1, ws.slide) * wdef.slideTravel;
  gun.root.updateMatrixWorld(true);
  // el maskesi için ekrandaki kunduz kuyruğu çizgisi -> takipçiye ipucu
  const bw = gun.root.localToWorld(gun.beaver.clone()), bu = gun.root.localToWorld(gun.beaver.clone().add(new THREE.Vector3(0, .02, 0)));
  const bS = project(bw, camG), buS = project(bu, camG);
  const ul = Math.hypot(buS.x - bS.x, buS.y - bS.y) || 1;
  ctx.tracker.hint.beaver = toVideoN(bS); ctx.tracker.hint.up = { x: (buS.x - bS.x) / ul, y: (buS.y - bS.y) / ul };
  shot.aim = project(shot.origin.clone().addScaledVector(f, 25), camG);
}

// ---------- oyun ----------
function fire() {
  if (!G.on) return;
  const now = performance.now();
  if (!ws.canFire(now)) return;
  if (G.mode === 'timer' && G.state === 'wait') { ui.tip('Bipten önce ateş etme'); return; }
  if (ws.ammo <= 0) { sound.click(); ui.tip('Şarjör boş: avucunu aç ya da Şarjör düğmesine dokun'); ws.last = now; return; }
  if (!hand.present && !mouseMode) return;
  ws.fire(now); G.shots++;
  sound.shot(); navigator.vibrate?.(30);
  fxs.muzzle(gun, shot.dir);
  const o = shot.origin.clone().applyQuaternion(camW.quaternion), d = shot.dir.clone().applyQuaternion(camW.quaternion);
  ray.set(o, d); ray.far = 120;
  const hit = ray.intersectObjects(range.hittables(), false)[0];
  let label = 'Iska';
  if (hit) {
    const t = hit.object.userData.t, res = t.hit(hit.object.worldToLocal(hit.point.clone()));
    if (res.steel) sound.steel(hit.distance, t.kind === 'gong' ? 330 : 520); else sound.paper(hit.distance);
    fxs.puff(sceneW, 'dust', hit.point.clone(), new THREE.Vector3(0, .15, 0), .04, .3, .6, res.steel ? .5 : .35);
    label = res.steel ? (res.pts ? 'Çelik' : 'Çelik (yerde)') : res.zone + ' bölgesi';
    if (res.steel) G.tally.steel++; else G.tally[res.zone]++;
    G.pts += res.pts; G.hits++;
  } else {
    G.tally.miss++;
    if (d.y < 0) { const k = (-FLOOR - o.y) / d.y; if (k < 60) fxs.puff(sceneW, 'dust', o.clone().addScaledVector(d, k), new THREE.Vector3(0, .3, 0), .08, .9, 1, .6); }
  }
  if (G.mode === 'timer' && G.state === 'run') { G.splits.push(G.time); if (range.done()) finishTimer(); }
  ui.last(label);
}
export function reload() {
  if (!active) return;
  if (ws.startReload(wasLocked => { if (wasLocked) sound.slide(); })) { sound.mag(true); setTimeout(() => sound.mag(false), 520); }
}
function finishTimer() {
  G.state = 'done';
  const t = G.time, hf = G.pts / Math.max(.01, t);
  ui.result({
    title: 'Süreli parkur · AR', big: t.toFixed(2) + ' s',
    rows: [['Atış', G.shots], ['A', G.tally.A], ['C', G.tally.C], ['D', G.tally.D], ['Çelik', G.tally.steel], ['Iska', G.tally.miss], ['Puan', G.pts], ['İsabet faktörü', hf.toFixed(2)]],
    foot: G.splits.map((s, i) => (i ? (s - G.splits[i - 1]) : s).toFixed(2)).join('  ·  '),
    again: () => { ui.hideResult(); newGame('timer'); },
  });
}
function newGame(mode) {
  Object.assign(G, { on: true, mode, state: mode === 'timer' ? 'wait' : 'free', wait: 1.6 + Math.random() * 2.2, time: 0, shots: 0, hits: 0, splits: [], tally: { A: 0, C: 0, D: 0, steel: 0, miss: 0 }, pts: 0 });
  ws.reset(); range.resetAll(); range.setScale(S.dist); recenter();
  ui.tip(mode === 'timer' ? 'Bip sesini bekle, sonra bütün hedefleri vur' : mouseMode ? 'Fare ile nişan al, tıkla: ateş, R: şarjör' : 'Tabancayı tut, gezle arpacığı hedefe hizala', 2.6);
}
export function resetTargets() { if (!built) return; range.resetAll(); G.shots = 0; G.hits = 0; G.tally = { A: 0, C: 0, D: 0, steel: 0, miss: 0 }; G.pts = 0; }

// ---------- yaşam döngüsü ----------
export function start(c, mode, { mouse: useMouse = false } = {}) {
  ctx = c; if (!built) build();
  active = true; mouseMode = useMouse;
  document.body.dataset.mode = 'ar';
  ctx.tracker.hfov = S.fov;
  resize(); fit(); newGame(mode);
  requestAnimationFrame(loop);
}
export function stop() {
  active = false; G.on = false;
  if (built) { gun.root.visible = false; for (const x of [bgx, hAx, hBx, fx]) x.clearRect(0, 0, W, H); rW.clear(); rG.clear(); }
}
export const info = () => ({ G, hand, shot, ws, range, camW });

let prev = performance.now(), lastDraw = 0;
function loop(now) {
  if (!active) return;
  requestAnimationFrame(loop);
  if (now - lastDraw < 30) return; // kamera 30 kare: daha sık çizmek GPU'yu algılamadan çalar
  lastDraw = now;
  const dt = Math.min(.05, (now - prev) / 1000) || .016; prev = now;
  fit();
  if (video.readyState >= 2 && !mouseMode) bgx.drawImage(video, vox, voy, VW * vs, VH * vs);
  else { const g = bgx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#59626b'); g.addColorStop(.52, '#9aa0a3'); g.addColorStop(.53, '#7b7264'); g.addColorStop(1, '#4b443b'); bgx.fillStyle = g; bgx.fillRect(0, 0, W, H); }

  if (!mouseMode) { ctx.tracker.hfov = S.fov; ctx.tracker.pump(now); syncHand(); }
  else { hand.present = true; hand.D = .42; hand.sx = mouse.x; hand.sy = mouse.y + .089 * Fs / (hand.D / S.zoom); hand.src = 'fare'; hand.open = false; hand.cant = 0; }

  if (gyro && S.anchor === 'room') camW.quaternion.slerp(deviceQuat(qDev), .5);

  if (G.on) {
    if (G.mode === 'timer') {
      if (G.state === 'wait') { G.wait -= dt; if (G.wait <= 0) { G.state = 'run'; G.time = 0; sound.beep(); } }
      else if (G.state === 'run') G.time += dt;
    }
    if (hand.present && !mouseMode) {
      if (hand.trig && !trigWas) fire(); trigWas = hand.trig;
      openFrames = hand.open ? openFrames + 1 : 0; if (openFrames === 5) reload();
    }
  }
  range.update(dt, G.mode === 'free');
  ws.update(dt);

  if (hand.rx == null || !hand.present) { hand.rx = hand.sx; hand.ry = hand.sy; hand.rD = hand.D; }
  else { const k = Math.min(1, dt * (mouseMode ? 40 : 14)); hand.rx += (hand.sx - hand.rx) * k; hand.ry += (hand.sy - hand.ry) * k; hand.rD += (hand.D - hand.rD) * k; }
  const show = G.on && hand.present && !hand.open;
  gun.root.visible = show;
  if (show) poseGun(now); else { ctx.tracker.hint.beaver = null; }

  fxs.update(dt, new THREE.Vector3(0, -9.8, 0).applyQuaternion(camW.quaternion.clone().invert()));
  const lum = ctx.tracker.lum, ex = Math.max(.5, Math.min(1.5, .55 + lum * 1.1)); rW.toneMappingExposure = ex; rG.toneMappingExposure = ex;

  // katmanlar: dünya -> el (tamamı) -> tabanca -> el (kabzayı saran kısım) -> efektler
  rW.render(sceneW, camW);
  hAx.clearRect(0, 0, W, H); hBx.clearRect(0, 0, W, H);
  const mA = ctx.tracker.maskA, mB = ctx.tracker.maskB;
  if (show && !mouseMode && video.readyState >= 2 && mA) {
    for (const [x, m] of [[hAx, mA], [hBx, mB]]) {
      x.save(); x.drawImage(video, vox, voy, VW * vs, VH * vs);
      x.globalCompositeOperation = 'destination-in'; x.drawImage(m, vox, voy, VW * vs, VH * vs); x.restore();
    }
  }
  rG.render(sceneG, camG);

  fx.clearRect(0, 0, W, H);
  if (S.dbg) drawDbg();
  if (G.on && G.mode === 'timer' && G.state === 'wait') { fx.fillStyle = '#0006'; fx.fillRect(0, 0, W, H); }
  ui.tick(dt);
  if (G.on && !ui.tipping && !hand.present && !mouseMode) ui.tip('Sağ elini tabanca tutar gibi arka kameranın önüne uzat', .6);
  const acc = G.shots ? Math.round(G.hits / G.shots * 100) + '%' : '–';
  ui.hud({ ammo: ws.ammo, mag: wdef.mag, big: G.mode === 'timer' ? G.time.toFixed(2) : String(G.shots), bigL: G.mode === 'timer' ? (G.state === 'wait' ? 'hazır ol' : 'saniye') : 'atış',
    score: G.pts, acc, track: mouseMode ? 'fare' : hand.src, ads: 0, showFps: S.showFps, det: mouseMode ? 0 : ctx.tracker.stats.rate });
}

function drawDbg() {
  const tr = ctx.tracker, c = tr.lastCrop;
  if (c && !mouseMode) { fx.strokeStyle = '#f0f'; fx.lineWidth = 2; fx.strokeRect(c.x * vs + vox, c.y * vs + voy, c.w * vs, c.h * vs); }
  if (hand.lm) { fx.fillStyle = '#3f6'; for (const p of hand.lm) { fx.beginPath(); fx.arc(p.x, p.y, 3, 0, 7); fx.fill(); } }
  if (hand.present) { fx.strokeStyle = '#ff0'; fx.lineWidth = 2; fx.beginPath(); fx.arc(hand.sx, hand.sy, 10, 0, 7); fx.stroke(); }
  if (hand.blob) { fx.strokeStyle = '#0ff'; fx.beginPath(); fx.arc(hand.blob.x, hand.blob.y, 6, 0, 7); fx.stroke(); }
  if (shot.aim && hand.present) { fx.fillStyle = '#f33'; fx.beginPath(); fx.arc(shot.aim.x, shot.aim.y, 3, 0, 7); fx.fill(); }
  if (!mouseMode && tr.maskA) { fx.globalAlpha = .35; fx.drawImage(tr.maskA, vox, voy, VW * vs, VH * vs); fx.globalAlpha = 1; }
  fx.fillStyle = '#fff'; fx.font = '14px system-ui'; fx.shadowColor = '#000'; fx.shadowBlur = 4;
  fx.fillText(`takip: ${hand.src}  mesafe: ${hand.D.toFixed(2)} m  bükülme: ${hand.bend.toFixed(0)}°  tetik: ${hand.trig}  avuç: ${hand.open}  yatma: ${(hand.cant / D2R).toFixed(0)}°  jiroskop: ${gyro ? 'var' : 'yok'}`, 12, H - 70);
  fx.shadowBlur = 0;
}
