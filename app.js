import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildGlock } from './glock.js';
import { buildRange, FLOOR } from './range.js';

const $ = id => document.getElementById(id);
const video = $('cam');
const bg = $('bg'), bgx = bg.getContext('2d');
const hA = $('handA'), hAx = hA.getContext('2d'), hB = $('handB'), hBx = hB.getContext('2d');
const fxc = $('fx'), fx = fxc.getContext('2d');
const D2R = Math.PI / 180;
let W = 0, H = 0, DPR = 1;

// ---------- ayarlar ----------
const S = { fov: 64, zoom: 1.4, dist: 1, anchor: 'room', dbg: false };
try { Object.assign(S, JSON.parse(localStorage.getItem('poligonAyar') || '{}')); } catch {}
const save = () => { try { localStorage.setItem('poligonAyar', JSON.stringify(S)); } catch {} };

// ---------- çizim katmanları ----------
const mkR = c => { const r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true }); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; return r; };
const rW = mkR($('glW')), rG = mkR($('glG'));
rW.shadowMap.enabled = true; rW.shadowMap.type = THREE.PCFSoftShadowMap;
const sceneW = new THREE.Scene(), sceneG = new THREE.Scene();
const camW = new THREE.PerspectiveCamera(40, 1, .02, 200), camG = new THREE.PerspectiveCamera(40, 1, .005, 50);
sceneW.environment = new THREE.PMREMGenerator(rW).fromScene(new RoomEnvironment(), .04).texture;
sceneG.environment = new THREE.PMREMGenerator(rG).fromScene(new RoomEnvironment(), .04).texture;
sceneG.add(new THREE.HemisphereLight(0xffffff, 0x302820, .9));
const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(-.4, 1, .3); sceneG.add(key);
const flashLight = new THREE.PointLight(0xffb060, 0, .7, 2); sceneG.add(flashLight);

const gun = buildGlock(); sceneG.add(gun.root); gun.root.visible = false;
const range = buildRange(sceneW); range.setScale(S.dist);

function resize() {
  DPR = 1; W = bg.clientWidth || innerWidth; H = bg.clientHeight || innerHeight;
  for (const c of [bg, hA, hB, fxc]) { c.width = W * DPR; c.height = H * DPR; c.getContext('2d').setTransform(DPR, 0, 0, DPR, 0, 0); }
  for (const r of [rW, rG]) { r.setPixelRatio(Math.min(1.25, devicePixelRatio || 1)); r.setSize(W, H, false); }
}
addEventListener('resize', resize); resize();

// ---------- kamera geometrisi ----------
let vs = 1, vox = 0, voy = 0, Fs = 1000, VW = 1280, VH = 720;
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

// ---------- jiroskop: hedefler odada sabit ----------
let gyro = null;
addEventListener('deviceorientation', e => { if (e.alpha != null) gyro = { a: e.alpha, b: e.beta, g: e.gamma }; });
const zee = new THREE.Vector3(0, 0, 1), eul = new THREE.Euler(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(-Math.sqrt(.5), 0, 0, Math.sqrt(.5));
const qDev = new THREE.Quaternion();
function deviceQuat(q) {
  const o = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * D2R;
  eul.set(gyro.b * D2R, gyro.a * D2R, -gyro.g * D2R, 'YXZ'); q.setFromEuler(eul); q.multiply(q1); q.multiply(q0.setFromAxisAngle(zee, -o)); return q;
}
function recenter() {
  if (gyro && S.anchor === 'room') {
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(deviceQuat(qDev));
    range.world.rotation.y = Math.atan2(-f.x, -f.z);
    camW.quaternion.copy(qDev);
  } else { range.world.rotation.y = 0; camW.quaternion.identity(); }
}

// ---------- ses ----------
let ac, verb, noise;
function audio() {
  if (ac) { ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    noise = ac.createBuffer(1, ac.sampleRate * .5, ac.sampleRate); const n = noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    verb = ac.createConvolver(); const ir = ac.createBuffer(2, ac.sampleRate * 1.3, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4); }
    verb.buffer = ir; const vg = ac.createGain(); vg.gain.value = .35; verb.connect(vg).connect(ac.destination);
  } catch {}
}
function burst({ t = 0, dur = .2, type = 'lowpass', f0 = 3000, f1 = 300, vol = .8, rev = .4 }) {
  if (!ac) return; const at = ac.currentTime + t;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; f.type = type; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + dur);
  g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.001, at + dur);
  s.connect(f).connect(g); g.connect(ac.destination); if (rev) { const r = ac.createGain(); r.gain.value = rev; g.connect(r).connect(verb); }
  s.start(at); s.stop(at + dur + .05);
}
function tone(freq, dur, vol, t = 0, type = 'sine', slide) {
  if (!ac) return; const at = ac.currentTime + t, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, at); if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + dur);
  g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.0008, at + dur);
  o.connect(g).connect(ac.destination); o.start(at); o.stop(at + dur + .05);
}
const sound = {
  shot() { burst({ dur: .03, type: 'highpass', f0: 2500, f1: 1800, vol: 1, rev: .2 }); burst({ dur: .32, f0: 4200, f1: 180, vol: .9, rev: .9 }); tone(110, .12, .9, 0, 'sine', 45); },
  steel(d, base) { const t = d / 343; [1, 2.76, 5.4, 8.93].forEach((m, i) => tone(base * m, 1.4 / (i + 1), .22 / (i + 1), t)); },
  paper(d) { burst({ t: d / 343, dur: .05, type: 'bandpass', f0: 900, f1: 600, vol: .25, rev: 0 }); },
  click() { burst({ dur: .02, type: 'highpass', f0: 3000, f1: 2500, vol: .5, rev: 0 }); },
  mag(out) { burst({ dur: .06, type: 'bandpass', f0: out ? 1200 : 1800, f1: 900, vol: .6, rev: 0 }); burst({ t: .04, dur: .05, type: 'bandpass', f0: 2600, f1: 1500, vol: .35, rev: 0 }); },
  slide() { burst({ dur: .07, type: 'bandpass', f0: 2200, f1: 900, vol: .7, rev: .1 }); burst({ t: .06, dur: .05, type: 'highpass', f0: 3500, f1: 3000, vol: .4, rev: 0 }); },
  beep() { tone(2900, .32, .35, 0, 'square'); },
};

// ---------- efektler ----------
function spriteTex(draw) { const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const flashTex = spriteTex(x => {
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(.25, 'rgba(255,200,90,.9)'); g.addColorStop(1, 'rgba(255,120,0,0)');
  x.fillStyle = g; x.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? 22 : 64; x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } x.fill();
});
const smokeTex = spriteTex(x => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(210,210,210,.55)'); g.addColorStop(1, 'rgba(210,210,210,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
const dustTex = spriteTex(x => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(150,125,95,.7)'); g.addColorStop(1, 'rgba(150,125,95,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
flash.visible = false; sceneG.add(flash);
const fxList = [];
function puff(scene, tex, pos, vel, size, grow, life, op) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: op })); s.position.copy(pos); s.scale.setScalar(size); scene.add(s);
  fxList.push({ s, vel, grow, life, max: life, op, scene });
}
const brass = new THREE.MeshStandardMaterial({ color: 0xc8a04a, metalness: .95, roughness: .28 });
const caseGeo = new THREE.CylinderGeometry(.0049, .0049, .019, 12);
const casings = [];

// ---------- el takibi (algılama worker.js içinde) ----------
const worker = new Worker(new URL('./worker.js', import.meta.url));
let wReady = false, wBusy = false, wInit = null;
function loadModel() {
  if (!wInit) wInit = new Promise((res, rej) => {
    worker.onmessage = e => { if (e.data.type === 'ready') { wReady = true; window.__deleg = e.data.deleg; worker.onmessage = onResult; res(); } else if (e.data.type === 'error') rej(new Error(e.data.msg)); };
    worker.onerror = e => rej(new Error(e.message || 'worker'));
    worker.postMessage({ type: 'init', cpu: location.search.includes('cpu') });
  });
  return wInit;
}
async function startCam() {
  const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  video.srcObject = s; await video.play();
}

class OneEuro {
  constructor(minCut, beta) { this.minCut = minCut; this.beta = beta; this.x = null; this.dx = 0; }
  f(x, dt) {
    if (this.x == null) { this.x = x; return x; }
    const a = c => 1 / (1 + 1 / (2 * Math.PI * c * dt));
    this.dx += a(1) * ((x - this.x) / dt - this.dx);
    this.x += a(this.minCut + this.beta * Math.abs(this.dx)) * (x - this.x); return this.x;
  }
  reset() { this.x = null; this.dx = 0; }
}
const fX = new OneEuro(1.4, .012), fY = new OneEuro(1.4, .012), fD = new OneEuro(.6, .2);

let maskA = null, maskB = null, AW = 256, AH = 144;
const hand = {
  src: 'yok', present: false, sx: 0, sy: 0, D: .42, lastSeen: -9, lastLm: -9, lmBox: null, areaLm: 0, lm: null,
  bend: 0, trig: false, open: false, cant: 0, kArea: 0, off: { x: 0, y: 0 }, blob: null,
};
let bendRef = 30, openFrames = 0, lum = .5, lastRes = performance.now();
const toA = (X, Y) => ({ u: (X - vox) / vs * AW / VW, v: (Y - voy) / vs * AH / VH });
const fromV = (x, y) => ({ x: x * vs + vox, y: y * vs + voy });
const fromA = (u, v) => ({ x: u / AW * VW * vs + vox, y: v / AH * VH * vs + voy });

// El algılayıcı kareyi 192 piksele küçültür; kol uzatılınca el orada kaybolur.
// Bu yüzden elin çevresinden (ya da ararken ortadan) kare bir parça kesip büyütüyoruz.
let scanStep = 0, lastCrop = null;
function pickCrop(now) {
  const ts = now / 1000;
  if (ts - hand.lastLm < .6 && hand.lmBox) {
    const b = hand.lmBox; // video pikseli
    const want = Math.max(VH * .45, Math.min(VH, Math.max(b.w, b.h) * 2.4));
    const L = lastCrop;
    // çerçeve sabit kalsın: el içerideyse ve boyut uygunsa aynı kırpmayı kullan (algılayıcı izlemeye devam eder)
    if (L && L.track && b.cx - b.w / 2 > L.x + L.w * .08 && b.cx + b.w / 2 < L.x + L.w * .92 && b.cy - b.h / 2 > L.y + L.h * .08 && b.cy + b.h / 2 < L.y + L.h * .92 && want / L.w > .7 && want / L.w < 1.35) return L;
    return { x: b.cx - want / 2, y: b.cy - want / 2, w: want, h: want, track: true };
  }
  // ararken sırayla: tüm kare, sol yarı, sağ yarı, ortanın altı
  const steps = [[0, 0, 0], [.29, .5, 1], [.71, .5, 1], [.5, .62, .75]];
  const [fx, fy, f] = steps[scanStep++ % steps.length];
  if (!f) return { x: 0, y: 0, w: VW, h: VH, full: true };
  const size = VH * f;
  return { x: VW * fx - size / 2, y: VH * fy - size / 2, w: size, h: size };
}
function sendFrame(now) {
  if (!wReady || wBusy || video.readyState < 2) return;
  wBusy = true;
  const c = pickCrop(now);
  if (!c.full) { c.x = Math.round(Math.max(0, Math.min(VW - c.w, c.x))); c.y = Math.round(Math.max(0, Math.min(VH - c.h, c.y))); c.w = Math.round(Math.min(c.w, VW)); c.h = Math.round(Math.min(c.h, VH)); }
  lastCrop = c;
  // maske için: elin beklenen yeri, yumruk yarıçapı, kunduz kuyruğu çizgisi (yalnızca el yeni görüldüyse)
  const fresh = now / 1000 - hand.lastLm < .8;
  const ctr = fresh ? toA(hand.sx - hand.off.x, hand.sy - hand.off.y) : null;
  const rr = .125 * Fs / hand.D / vs * AW / VW;
  const beaver = hand.beaverS ? toA(hand.beaverS.x, hand.beaverS.y) : null;
  const side = c.full ? 480 : 320;
  Promise.all([
    createImageBitmap(video, c.x, c.y, c.w, c.h, { resizeWidth: c.full ? side : side, resizeHeight: c.full ? Math.round(side * VH / VW) : side, resizeQuality: 'medium' }),
    createImageBitmap(video, { resizeWidth: 256, resizeHeight: Math.round(256 * VH / VW), resizeQuality: 'low' }),
  ]).then(([bmp, full]) => {
    worker.postMessage({ type: 'frame', bmp, full, crop: { x: c.x / VW, y: c.y / VH, w: c.w / VW, h: c.h / VH }, ts: performance.now(), ctr, rr, beaver, up: hand.upS || { x: 0, y: -1 } }, [bmp, full]);
  }).catch(() => { wBusy = false; });
}

function onResult(e) {
  const r = e.data; wBusy = false;
  if (r.type !== 'res') return;
  const now = performance.now(), ts = now / 1000, dt = Math.max(.01, (now - lastRes) / 1000); lastRes = now;
  if (window.__prof) { window.__prof.det = (window.__prof.det || 0) + r.det; window.__prof.res = (window.__prof.res || 0) + 1; }
  if (r.AW) { AW = r.AW; AH = r.AH; }
  if (maskA) maskA.close(); if (maskB) maskB.close(); maskA = r.ma || null; maskB = r.mb || null;
  lum += (r.lum - lum) * .1;

  let meas = null;
  if (r.lm) {
    const P = r.lm.map(toScreen); hand.lm = P;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const q of r.lm) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    hand.lmBox = { cx: (x0 + x1) / 2 * VW, cy: (y0 + y1) / 2 * VH, w: (x1 - x0) * VW, h: (y1 - y0) * VH };
    hand.lastLm = ts;
    const c = [0, 5, 9, 13, 17].reduce((a, i) => ({ x: a.x + P[i].x / 5, y: a.y + P[i].y / 5 }), { x: 0, y: 0 });
    const d3 = (a, b) => Math.hypot(P[a].x - P[b].x, P[a].y - P[b].y, P[a].z - P[b].z);
    meas = { x: c.x, y: c.y, D: (Fs * .09 / d3(0, 9) + Fs * .075 / d3(5, 17)) / 2 };
    // tetik: işaret parmağının bükülmesi
    const v = (a, b) => new THREE.Vector3(P[b].x - P[a].x, P[b].y - P[a].y, P[b].z - P[a].z);
    hand.bend = v(5, 6).angleTo(v(6, 8)) / D2R;
    if (!hand.trig) bendRef = Math.min(hand.bend, bendRef + .5);
    hand.trig = hand.trig ? hand.bend > bendRef + 22 : hand.bend > bendRef + 40;
    const ext = (t, p) => d3(t, 0) > d3(p, 0) * 1.1;
    hand.open = ext(8, 6) && ext(12, 10) && ext(16, 14) && ext(20, 18);
    // yatırma: işaret kökü serçe kökünün üstünde durur
    const raw = Math.atan2(P[5].x - P[17].x, -(P[5].y - P[17].y));
    hand.cant += (Math.max(-.6, Math.min(.6, raw * .6)) - hand.cant) * .3;
  } else { hand.lm = null; hand.trig = false; hand.open = false; hand.cant *= .9; }

  const blob = r.blob ? { ...fromA(r.blob.u, r.blob.v), area: r.blob.cnt * (VW * vs / AW) ** 2 } : null;
  hand.blob = blob;
  const fresh = ts - hand.lastLm < .8;
  if (meas) {
    if (blob) {
      hand.areaLm = blob.area;
      hand.off.x += (meas.x - blob.x - hand.off.x) * .15; hand.off.y += (meas.y - blob.y - hand.off.y) * .15;
      const k = meas.D * Math.sqrt(blob.area); hand.kArea = hand.kArea ? hand.kArea + (k - hand.kArea) * .15 : k;
    }
    hand.src = 'eklem';
  } else if (fresh && blob && hand.areaLm && blob.area > hand.areaLm * .45 && blob.area < hand.areaLm * 2.2
             && Math.hypot(blob.x + hand.off.x - hand.sx, blob.y + hand.off.y - hand.sy) < .2 * Fs / hand.D) {
    // eklemler kısa süre kaybolduysa ten rengiyle köprü kur (en fazla 0,8 s)
    meas = { x: blob.x + hand.off.x, y: blob.y + hand.off.y, D: hand.kArea ? hand.kArea / Math.sqrt(blob.area) : Fs * .092 / Math.sqrt(blob.area) };
    hand.src = 'renk';
  }
  if (meas) {
    meas.D = Math.max(.18, Math.min(.8, meas.D));
    hand.sx = fX.f(meas.x, dt); hand.sy = fY.f(meas.y, dt); hand.D = fD.f(meas.D, dt);
    hand.lastSeen = ts; hand.present = true;
  } else if (ts - hand.lastSeen > .3) { hand.present = false; hand.src = 'yok'; fX.reset(); fY.reset(); fD.reset(); }
}

// ---------- tabanca duruşu ----------
const st = { recoil: 0, recoilV: 0, back: 0, backV: 0, slide: 0, locked: false, reload: 0, ammo: 17 };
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
  // nişan hattı (geri tepmeden önce): gez -> arpacık
  shot.origin.copy(gun.rearSight).applyQuaternion(Q).add(Hc);
  shot.dir.copy(f);
  // şarjör değiştirme hareketi ve geri tepme
  const rl = st.reload > 0 ? Math.sin(Math.min(1, st.reload) * Math.PI) : 0;
  const q = Q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rl * .5, 0, st.recoil - rl * .7)));
  gun.root.quaternion.copy(q);
  gun.root.position.copy(Hc).addScaledVector(f, -st.back).add(new THREE.Vector3(0, -rl * .08, 0));
  gun.slide.position.x = -Math.min(1, st.slide) * 30;
  gun.root.updateMatrixWorld(true);
  // el maskesi için ekrandaki kunduz kuyruğu çizgisi
  const bw = gun.root.localToWorld(gun.beaver.clone()), bu = gun.root.localToWorld(gun.beaver.clone().add(new THREE.Vector3(0, .02, 0)));
  hand.beaverS = project(bw, camG); const bus = project(bu, camG);
  const ul = Math.hypot(bus.x - hand.beaverS.x, bus.y - hand.beaverS.y) || 1;
  hand.upS = { x: (bus.x - hand.beaverS.x) / ul, y: (bus.y - hand.beaverS.y) / ul };
  // ekranda nişan noktası (yardım için)
  shot.aim = project(shot.origin.clone().addScaledVector(f, 25), camG);
}

// ---------- oyun ----------
const G = { on: false, mode: 'free', state: 'idle', wait: 0, time: 0, shots: 0, splits: [], tally: { A: 0, C: 0, D: 0, steel: 0, miss: 0 }, pts: 0, last: 0 };
const ray = new THREE.Raycaster();

function fire() {
  if (!G.on || st.reload > 0) return;
  const now = performance.now();
  if (now - G.last < 110) return; G.last = now;
  if (G.mode === 'timer' && G.state === 'wait') { tip('Bipten önce ateş etme'); return; }
  if (st.ammo <= 0) { sound.click(); tip('Şarjör boş: avucunu aç ya da Şarjör düğmesine dokun'); return; }
  if (!hand.present && !mouseMode) return;
  st.ammo--; G.shots++;
  sound.shot(); navigator.vibrate?.(30);
  st.recoilV += 11 + Math.random() * 2; st.backV += .9; st.slide = 1.0001;
  if (st.ammo === 0) st.locked = true;
  // namlu ağzı efektleri (kamera uzayı)
  const mz = gun.root.localToWorld(gun.muzzle.clone());
  flash.position.copy(mz).addScaledVector(shot.dir, .025); flash.scale.setScalar(.05 + Math.random() * .04); flash.material.rotation = Math.random() * 6; flash.visible = true; flash.userData.t = .045;
  flashLight.position.copy(mz); flashLight.intensity = 6;
  puff(sceneG, smokeTex, mz.clone(), shot.dir.clone().multiplyScalar(.25).add(new THREE.Vector3(0, .08, 0)), .03, .25, 1.3, .5);
  // kovan sağa-yukarı fırlar
  const c = new THREE.Mesh(caseGeo, brass); c.position.copy(gun.root.localToWorld(gun.port.clone()));
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(gun.root.quaternion), upv = new THREE.Vector3(0, 1, 0).applyQuaternion(gun.root.quaternion);
  c.userData.v = right.multiplyScalar(1.6 + Math.random() * .6).addScaledVector(upv, 1.2 + Math.random() * .5).addScaledVector(shot.dir, -.05);
  c.userData.w = new THREE.Vector3(Math.random() * 30, Math.random() * 30, Math.random() * 30); c.userData.life = 1.3;
  sceneG.add(c); casings.push(c);

  // isabet: nişan hattını dünyaya çevir
  const o = shot.origin.clone().applyQuaternion(camW.quaternion), d = shot.dir.clone().applyQuaternion(camW.quaternion);
  ray.set(o, d); ray.far = 120;
  const hit = ray.intersectObjects(range.hittables(), false)[0];
  let label = 'Iska';
  if (hit) {
    const t = hit.object.userData.t, res = t.hit(hit.object.worldToLocal(hit.point.clone()));
    if (res.steel) sound.steel(hit.distance, t.kind === 'gong' ? 330 : 520); else sound.paper(hit.distance);
    puff(sceneW, dustTex, hit.point.clone(), new THREE.Vector3(0, .15, 0), .04, .3, .6, res.steel ? .5 : .35);
    label = res.steel ? (res.pts ? 'Çelik' : 'Çelik (yerde)') : res.zone + ' bölgesi';
    if (res.steel) G.tally.steel++; else G.tally[res.zone]++;
    G.pts += res.pts;
  } else {
    G.tally.miss++;
    if (d.y < 0) { const k = (-FLOOR - o.y) / d.y; if (k < 60) puff(sceneW, dustTex, o.clone().addScaledVector(d, k), new THREE.Vector3(0, .3, 0), .08, .9, 1, .6); }
  }
  if (G.mode === 'timer' && G.state === 'run') { G.splits.push(G.time); if (range.done()) finishTimer(); }
  showLast(label); updHud();
}

function reload() {
  if (st.reload > 0 || st.ammo === 17) return;
  st.reload = .0001; sound.mag(true);
  setTimeout(() => sound.mag(false), 520);
  setTimeout(() => { st.ammo = 17; updHud(); if (st.locked) { st.locked = false; sound.slide(); } }, 860);
}

let lastT = 0;
function showLast(s) { $('last').textContent = s; $('last').style.opacity = 1; lastT = 1.2; }
let tipT = 0;
function tip(s, sec = 1.8) { $('tip').textContent = s; $('tip').classList.remove('hide'); tipT = sec; }
function updHud() {
  $('ammoN').textContent = st.ammo;
  $('clock').textContent = G.mode === 'timer' ? G.time.toFixed(2) : String(G.shots);
  $('clockL').textContent = G.mode === 'timer' ? (G.state === 'wait' ? 'hazır ol' : 'saniye') : 'atış';
}

function startGame(mode) {
  Object.assign(G, { on: true, mode, state: mode === 'timer' ? 'wait' : 'free', wait: 1.6 + Math.random() * 2.2, time: 0, shots: 0, splits: [], tally: { A: 0, C: 0, D: 0, steel: 0, miss: 0 }, pts: 0 });
  Object.assign(st, { ammo: 17, locked: false, slide: 0, reload: 0 });
  range.resetAll(); range.setScale(S.dist); recenter();
  $('menu').classList.add('hide'); $('result').classList.add('hide'); $('hud').classList.remove('hide');
  updHud(); tip(mode === 'timer' ? 'Bip sesini bekle, sonra bütün hedefleri vur' : 'Tabancayı tut, gezle arpacığı hedefe hizala', 2.6);
}
function finishTimer() {
  G.state = 'done';
  const t = G.time, hf = G.pts / Math.max(.01, t);
  $('resT').textContent = t.toFixed(2) + ' s';
  $('resList').innerHTML = [['Atış', G.shots], ['A', G.tally.A], ['C', G.tally.C], ['D', G.tally.D], ['Çelik', G.tally.steel], ['Iska', G.tally.miss], ['Puan', G.pts], ['İsabet faktörü', hf.toFixed(2)]]
    .map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
  $('resSplit').textContent = G.splits.map((s, i) => (i ? (s - G.splits[i - 1]) : s).toFixed(2)).join('  ·  ');
  $('result').classList.remove('hide');
}
function toMenu() { G.on = false; $('hud').classList.add('hide'); $('result').classList.add('hide'); $('menu').classList.remove('hide'); }

// ---------- giriş ----------
let mouseMode = false;
const mouse = { x: 0, y: 0 };
$('touch').addEventListener('pointerdown', e => { audio(); if (mouseMode) { mouse.x = e.clientX; mouse.y = e.clientY; } fire(); });
$('touch').addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
addEventListener('keydown', e => { if (e.key === 'r') reload(); if (e.key === ' ') fire(); });
$('magBtn').onclick = () => { audio(); reload(); };
$('menuBtn').onclick = toMenu;
$('centerBtn').onclick = () => { recenter(); tip('Hedefler önüne alındı'); };
$('resetBtn').onclick = () => { range.resetAll(); G.shots = 0; G.tally = { A: 0, C: 0, D: 0, steel: 0, miss: 0 }; G.pts = 0; updHud(); };
$('again').onclick = () => startGame('timer');
$('resMenu').onclick = toMenu;

// menü ayarları
const seg = (id, key, conv = v => v) => {
  const el = $(id);
  const paint = () => el.querySelectorAll('button').forEach(b => b.classList.toggle('on', String(S[key]) === b.dataset.v));
  el.querySelectorAll('button').forEach(b => b.onclick = () => { S[key] = conv(b.dataset.v); paint(); save(); if (key === 'dist') range.setScale(S.dist); });
  paint();
};
seg('segDist', 'dist', Number); seg('segAnchor', 'anchor');
const slider = (id, key, out, fmt) => { const el = $(id); el.value = S[key]; $(out).textContent = fmt(S[key]); el.oninput = () => { S[key] = +el.value; $(out).textContent = fmt(S[key]); save(); }; };
slider('zoom', 'zoom', 'zoomV', v => '×' + v.toFixed(2)); slider('fov', 'fov', 'fovV', v => v + '°');
$('dbgBtn').onclick = () => { S.dbg = !S.dbg; $('dbgBtn').textContent = 'Takip görünümü: ' + (S.dbg ? 'açık' : 'kapalı'); save(); };
$('dbgBtn').textContent = 'Takip görünümü: ' + (S.dbg ? 'açık' : 'kapalı');

async function go(mode) {
  audio(); mouseMode = false;
  const s = $('status');
  try {
    if (!video.srcObject) { s.textContent = 'Kamera açılıyor...'; await startCam(); fit(); }
    if (!wReady) { s.textContent = 'El takibi yükleniyor (ilk seferde birkaç saniye)...'; await loadModel(); }
    s.textContent = ''; startGame(mode);
  } catch (e) { s.textContent = 'Kamera ya da el takibi açılamadı: ' + (e.message || e) + '. Sayfa https ile açılmalı ve kamera izni verilmeli.'; }
}
$('startFree').onclick = () => go('free');
$('startTimer').onclick = () => go('timer');
$('mouseBtn').onclick = () => { audio(); mouseMode = true; startGame('free'); tip('Fare ile nişan al, tıkla: ateş, R: şarjör', 3); };

// ---------- döngü ----------
let prev = performance.now(), lastVid = -1;
const PR = window.__prof = { bg: 0, an: 0, w: 0, h: 0, g: 0, n: 0 }; let _t = 0; const tk = k => { const n = performance.now(); PR[k] += n - _t; _t = n; };
let lastDraw = 0;
function loop(now) {
  // kamera 30 kare veriyor: daha sık çizmek GPU'yu el algılamadan çalar
  if (now - lastDraw < 30) { requestAnimationFrame(loop); return; }
  lastDraw = now;
  const dt = Math.min(.05, (now - prev) / 1000) || .016; prev = now;
  _t = performance.now(); PR.n++;
  fit();
  // arka plan: kamera görüntüsü (ya da kamerasız modda düz bir poligon duvarı)
  if (video.readyState >= 2) bgx.drawImage(video, vox, voy, VW * vs, VH * vs);
  else { const g = bgx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#59626b'); g.addColorStop(.52, '#9aa0a3'); g.addColorStop(.53, '#7b7264'); g.addColorStop(1, '#4b443b'); bgx.fillStyle = g; bgx.fillRect(0, 0, W, H); }

  tk('bg');
  if (!mouseMode && video.currentTime !== lastVid && !wBusy) { lastVid = video.currentTime; sendFrame(now); }
  if (!mouseMode && hand.present && performance.now() / 1000 - hand.lastSeen > .3) { hand.present = false; hand.src = 'yok'; }
  if (mouseMode) { hand.present = true; hand.D = .42; hand.sx = mouse.x; hand.sy = mouse.y + .089 * Fs / (hand.D / S.zoom); hand.src = 'fare'; }

  tk('an');
  // jiroskop
  if (gyro && S.anchor === 'room') camW.quaternion.slerp(deviceQuat(qDev), .5);

  if (G.on) {
    if (G.mode === 'timer') {
      if (G.state === 'wait') { G.wait -= dt; if (G.wait <= 0) { G.state = 'run'; G.time = 0; sound.beep(); } }
      else if (G.state === 'run') G.time += dt;
    }
    if (hand.present && !mouseMode) {
      if (hand.trig && !hand.trigWas) fire(); hand.trigWas = hand.trig;
      openFrames = hand.open ? openFrames + 1 : 0; if (openFrames === 5) reload();
    }
    updHud();
  }
  range.update(dt, G.mode === 'free');

  // geri tepme yayı
  st.recoilV += (-170 * st.recoil - 17 * st.recoilV) * dt; st.recoil += st.recoilV * dt;
  st.backV += (-260 * st.back - 26 * st.backV) * dt; st.back += st.backV * dt;
  if (st.slide > 0 && !st.locked) st.slide = Math.max(0, st.slide - dt / .075);
  if (st.locked) st.slide = .93;
  if (st.reload > 0) { st.reload += dt / 1.05; if (st.reload >= 1) st.reload = 0; }

  // algılamalar arasında silah zıplamasın
  if (hand.rx == null || !hand.present) { hand.rx = hand.sx; hand.ry = hand.sy; hand.rD = hand.D; }
  else { const k = Math.min(1, dt * (mouseMode ? 40 : 14)); hand.rx += (hand.sx - hand.rx) * k; hand.ry += (hand.sy - hand.ry) * k; hand.rD += (hand.D - hand.rD) * k; }
  const show = G.on && hand.present && !hand.open;
  gun.root.visible = show;
  if (show) poseGun(now);

  // efektler
  if (flash.visible) { flash.userData.t -= dt; if (flash.userData.t <= 0) flash.visible = false; }
  flashLight.intensity = Math.max(0, flashLight.intensity - dt * 120);
  const gW = new THREE.Vector3(0, -9.8, 0).applyQuaternion(camW.quaternion.clone().invert());
  for (const c of [...casings]) {
    const u = c.userData; u.v.addScaledVector(gW, dt); c.position.addScaledVector(u.v, dt); c.rotation.x += u.w.x * dt; c.rotation.y += u.w.y * dt; u.life -= dt;
    if (u.life <= 0) { sceneG.remove(c); casings.splice(casings.indexOf(c), 1); }
  }
  for (const p of [...fxList]) {
    p.life -= dt; p.s.position.addScaledVector(p.vel, dt); p.s.scale.multiplyScalar(1 + p.grow * dt); p.s.material.opacity = p.op * Math.max(0, p.life / p.max);
    if (p.life <= 0) { p.scene.remove(p.s); p.s.material.dispose(); fxList.splice(fxList.indexOf(p), 1); }
  }

  // ışık: kamera görüntüsünün parlaklığına uy
  const ex = Math.max(.5, Math.min(1.5, .55 + lum * 1.1)); rW.toneMappingExposure = ex; rG.toneMappingExposure = ex;

  // katmanlar: dünya -> el (tamamı) -> tabanca -> el (kabzayı saran kısım) -> efektler
  _t = performance.now(); rW.render(sceneW, camW); tk('w');
  hAx.clearRect(0, 0, W, H); hBx.clearRect(0, 0, W, H);
  if (show && !mouseMode && video.readyState >= 2 && maskA) {
    for (const [x, m] of [[hAx, maskA], [hBx, maskB]]) {
      x.save(); x.drawImage(video, vox, voy, VW * vs, VH * vs);
      x.globalCompositeOperation = 'destination-in'; x.drawImage(m, vox, voy, VW * vs, VH * vs); x.restore();
    }
  }
  tk('h'); rG.render(sceneG, camG); tk('g');

  fx.clearRect(0, 0, W, H);
  if (S.dbg) drawDbg();
  if (G.on && G.mode === 'timer' && G.state === 'wait') { fx.fillStyle = '#0006'; fx.fillRect(0, 0, W, H); }
  if (tipT > 0) { tipT -= dt; if (tipT <= 0) $('tip').classList.add('hide'); }
  if (G.on && tipT <= 0 && !hand.present && !mouseMode) tip('Sağ elini tabanca tutar gibi arka kameranın önüne uzat', .6);
  if (lastT > 0) { lastT -= dt; if (lastT <= 0) $('last').style.opacity = 0; }
  requestAnimationFrame(loop);
}

function drawDbg() {
  if (lastCrop) { const a = fromV(lastCrop.x, lastCrop.y), b = fromV(lastCrop.x + lastCrop.w, lastCrop.y + lastCrop.h); fx.strokeStyle = '#f0f'; fx.lineWidth = 2; fx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y); }
  if (hand.lm) { fx.fillStyle = '#3f6'; for (const p of hand.lm) { fx.beginPath(); fx.arc(p.x, p.y, 3, 0, 7); fx.fill(); } }
  if (hand.present) { fx.strokeStyle = '#ff0'; fx.lineWidth = 2; fx.beginPath(); fx.arc(hand.sx, hand.sy, 10, 0, 7); fx.stroke(); }
  if (hand.blob) { fx.strokeStyle = '#0ff'; fx.beginPath(); fx.arc(hand.blob.x, hand.blob.y, 6, 0, 7); fx.stroke(); }
  if (shot.aim && hand.present) { fx.fillStyle = '#f33'; fx.beginPath(); fx.arc(shot.aim.x, shot.aim.y, 3, 0, 7); fx.fill(); }
  if (!mouseMode && maskA) { fx.globalAlpha = .35; fx.drawImage(maskA, vox, voy, VW * vs, VH * vs); fx.globalAlpha = 1; }
  fx.fillStyle = '#fff'; fx.font = '14px system-ui'; fx.shadowColor = '#000'; fx.shadowBlur = 4;
  fx.fillText(`takip: ${hand.src}  mesafe: ${hand.D.toFixed(2)} m  bükülme: ${hand.bend.toFixed(0)}° (ref ${bendRef.toFixed(0)})  tetik: ${hand.trig}  avuç: ${hand.open}  yatma: ${(hand.cant / D2R).toFixed(0)}°  jiroskop: ${gyro ? 'var' : 'yok'}`, 12, H - 70);
  fx.shadowBlur = 0;
}

window.__app = { S, hand, G, st, range, gun, shot, camW };
requestAnimationFrame(loop);
