// Atış alanı: karton IPSC hedefleri, devrilen çelik popper'lar, sallanan gong.
// Birim metre. Dünya: kamera başlangıçta orijinde, zemin y = -FLOOR.
import * as THREE from 'three';

export const FLOOR = 1.35;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { c, x, t };
}
function normUV(geo) {
  geo.computeBoundingBox(); const b = geo.boundingBox, p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / (b.max.y - b.min.y));
  uv.needsUpdate = true; return b;
}
const shapeOf = pts => { const s = new THREE.Shape(); pts.forEach(([a, b], i) => i ? s.lineTo(a, b) : s.moveTo(a, b)); s.closePath(); return s; };

const wood = new THREE.MeshStandardMaterial({ color: 0x8b6b47, roughness: .92 });
const steelDark = new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: .6, metalness: .6 });

// ---------- IPSC karton hedef (46 x 76 cm) ----------
// dış hat, santimetre, alt orta orijin
const IPSC = [[-15, 0], [15, 0], [23, 8], [23, 50], [15, 58], [7.5, 58], [7.5, 73.5], [5, 76], [-5, 76], [-7.5, 73.5], [-7.5, 58], [-15, 58], [-23, 50], [-23, 8]];
const PX = 11; // cm başına piksel
function ipscZone(x, y) { // cm
  if (y > 58) return (Math.abs(x) <= 4.5 && y >= 63 && y <= 71) ? 'A' : 'C';
  if (Math.abs(x) <= 7.5 && y >= 26 && y <= 54) return 'A';
  if (Math.abs(x) <= 15 && y >= 8 && y <= 56) return 'C';
  return 'D';
}
function paintIPSC(x) {
  const W = 46 * PX, H = 76 * PX;
    x.fillStyle = '#b98f5f'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${90 + Math.random() * 60},${60 + Math.random() * 40},${30 + Math.random() * 20},${Math.random() * .18})`; x.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 6, 1); }
    const P = (cx, cy) => [(cx + 23) * PX, H - cy * PX];
    const dashed = pts => { x.setLineDash([7, 5]); x.strokeStyle = 'rgba(70,45,22,.75)'; x.lineWidth = 2; x.beginPath(); pts.forEach(([a, b], i) => { const [u, v] = P(a, b); i ? x.lineTo(u, v) : x.moveTo(u, v); }); x.closePath(); x.stroke(); };
    dashed([[-7.5, 26], [7.5, 26], [7.5, 54], [-7.5, 54]]);
    dashed([[-15, 8], [15, 8], [15, 52], [11, 56], [-11, 56], [-15, 52]]);
    dashed([[-4.5, 63], [4.5, 63], [4.5, 71], [-4.5, 71]]);
    x.setLineDash([]); x.fillStyle = 'rgba(70,45,22,.6)'; x.font = 'bold 26px Arial'; x.textAlign = 'center';
    for (const [t, a, b] of [['A', 0, 47], ['C', 11, 30], ['C', 0, 60.5], ['D', 19, 30]]) { const [u, v] = P(a, b); x.fillText(t, u, v); }
}
function makeIPSC() {
  const W = 46 * PX, H = 76 * PX;
  const T = canvasTex(W, H, paintIPSC);
  const geo = new THREE.ShapeGeometry(shapeOf(IPSC.map(([a, b]) => [a / 100, b / 100])));
  normUV(geo);
  const mat = new THREE.MeshStandardMaterial({ map: T.t, roughness: .95, side: THREE.DoubleSide });
  const card = new THREE.Mesh(geo, mat); card.castShadow = true;
  const grp = new THREE.Group();
  card.position.y = .92; grp.add(card);
  for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(.035, .95, .02), wood); st.position.set(s * .14, .47, -.012); st.castShadow = true; grp.add(st); }
  const base = new THREE.Mesh(new THREE.BoxGeometry(.5, .06, .3), steelDark); base.position.y = .03; base.castShadow = true; grp.add(base);
  const t = {
    kind: 'paper', grp, mesh: card, hits: 0, tex: T,
    hit(local) { // local: card yerel koordinatı (metre)
      const cx = local.x * 100, cy = local.y * 100, zone = ipscZone(cx, cy);
      const u = (cx + 23) * PX, v = H - cy * PX, x = T.x;
      x.fillStyle = 'rgba(40,25,10,.55)'; x.beginPath(); x.arc(u, v, 7.5, 0, 7); x.fill();
      x.fillStyle = '#120c07'; x.beginPath(); x.arc(u, v, 4.8, 0, 7); x.fill();
      T.t.needsUpdate = true; this.hits++;
      return { zone, pts: { A: 5, C: 3, D: 1 }[zone] };
    },
    reset() { paintIPSC(T.x); T.t.needsUpdate = true; this.hits = 0; },
    dispose() { geo.dispose(); mat.dispose(); T.t.dispose(); },
  };
  card.userData.t = t;
  return t;
}

// ---------- çelik popper (85 cm) ----------
function makePopper() {
  const s = new THREE.Shape();
  s.moveTo(-.15, 0); s.lineTo(.15, 0); s.quadraticCurveTo(.13, .35, .055, .6); s.lineTo(.05, .66);
  s.absarc(0, .75, .1, -Math.PI / 2 + .5, Math.PI * 1.5 - .5, false); s.lineTo(-.05, .66); s.lineTo(-.055, .6); s.quadraticCurveTo(-.13, .35, -.15, 0);
  const geo = new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: false, curveSegments: 20 });
  const T = canvasTex(256, 512, (x, w, h) => { x.fillStyle = '#ecebe4'; x.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * .05})`; x.fillRect(Math.random() * w, Math.random() * h, 3, 3); } });
  // ön yüz UV'si
  geo.computeBoundingBox(); const b = geo.boundingBox, p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / (b.max.y - b.min.y));
  const mat = new THREE.MeshStandardMaterial({ map: T.t, roughness: .55, metalness: .25 });
  const plate = new THREE.Mesh(geo, mat); plate.castShadow = true; plate.position.z = -.006;
  const pivot = new THREE.Group(); pivot.position.y = .07; pivot.add(plate);
  const grp = new THREE.Group(); grp.add(pivot);
  const base = new THREE.Mesh(new THREE.BoxGeometry(.4, .07, .35), steelDark); base.position.y = .035; base.castShadow = true; grp.add(base);
  const t = {
    kind: 'popper', grp, mesh: plate, down: false, ang: 0, vel: 0, timer: 0,
    hit(local) {
      const u = (local.x - b.min.x) / (b.max.x - b.min.x) * 256, v = (1 - (local.y - b.min.y) / (b.max.y - b.min.y)) * 512;
      const x = T.x; x.fillStyle = 'rgba(80,80,80,.85)';
      for (let i = 0; i < 9; i++) { const a = Math.random() * 7, r = 3 + Math.random() * 10; x.beginPath(); x.arc(u + Math.cos(a) * r, v + Math.sin(a) * r, 1 + Math.random() * 2.5, 0, 7); x.fill(); }
      x.fillStyle = 'rgba(60,60,60,.9)'; x.beginPath(); x.arc(u, v, 4, 0, 7); x.fill(); T.t.needsUpdate = true;
      const first = !this.down; if (first) { this.down = true; this.vel = -1.2; this.timer = 0; }
      return { zone: 'çelik', pts: first ? 5 : 0, steel: true };
    },
    update(dt, autoReset) {
      if (this.down) { this.vel -= 9 * dt; this.ang = Math.max(-1.5, this.ang + this.vel * dt); if (this.ang <= -1.5) this.vel = 0; this.timer += dt; if (autoReset && this.timer > 2.4) this.reset(); }
      pivot.rotation.x = this.ang;
    },
    reset() { this.down = false; this.ang = 0; this.vel = 0; pivot.rotation.x = 0; T.x.fillStyle = '#ecebe4'; T.x.fillRect(0, 0, 256, 512); T.t.needsUpdate = true; },
  };
  plate.userData.t = t;
  return t;
}

// ---------- asılı gong (20 cm) ----------
function makeGong() {
  const grp = new THREE.Group();
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.05, 1.6, .05), wood); p.position.set(s * .3, .8, 0); p.castShadow = true; grp.add(p); }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(.7, .05, .05), wood); bar.position.y = 1.6; grp.add(bar);
  const swing = new THREE.Group(); swing.position.y = 1.58; grp.add(swing);
  for (const s of [-1, 1]) { const ch = new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, .2, 4), steelDark); ch.position.set(s * .06, -.1, 0); swing.add(ch); }
  const T = canvasTex(256, 256, (x) => { x.fillStyle = '#e6c84c'; x.fillRect(0, 0, 256, 256); });
  const geo = new THREE.CylinderGeometry(.1, .1, .01, 40); geo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ map: T.t, roughness: .5, metalness: .3 });
  const plate = new THREE.Mesh(geo, mat); plate.position.y = -.3; plate.castShadow = true; swing.add(plate);
  const t = {
    kind: 'gong', grp, mesh: plate, ang: 0, vel: 0, hits: 0,
    hit(local) {
      const u = (local.x / .2 + .5) * 256, v = (.5 - local.y / .2) * 256;
      T.x.fillStyle = 'rgba(70,70,70,.85)'; for (let i = 0; i < 8; i++) { const a = Math.random() * 7, r = 2 + Math.random() * 8; T.x.beginPath(); T.x.arc(u + Math.cos(a) * r, v + Math.sin(a) * r, 1 + Math.random() * 2, 0, 7); T.x.fill(); }
      T.t.needsUpdate = true; this.vel -= 3; this.hits++;
      return { zone: 'gong', pts: 5, steel: true };
    },
    update(dt) { this.vel += (-30 * this.ang - 1.2 * this.vel) * dt; this.ang += this.vel * dt; swing.rotation.x = this.ang; },
    reset() { this.hits = 0; T.x.fillStyle = '#e6c84c'; T.x.fillRect(0, 0, 256, 256); T.t.needsUpdate = true; },
  };
  plate.userData.t = t;
  return t;
}

// ---------- refleks plakası (yükselip inen yuvarlak çelik) ----------
export function makePlate(radius = .15) {
  const grp = new THREE.Group();
  const post = new THREE.Mesh(new THREE.BoxGeometry(.04, 1, .04), steelDark); post.position.y = -.5; grp.add(post);
  const T = canvasTex(128, 128, x => { x.fillStyle = '#f2efe6'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#ff7a1a'; x.lineWidth = 10; x.beginPath(); x.arc(64, 64, 52, 0, 7); x.stroke(); });
  const geo = new THREE.CylinderGeometry(radius, radius, .012, 32); geo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ map: T.t, roughness: .5, metalness: .3 });
  const plate = new THREE.Mesh(geo, mat); plate.castShadow = true; grp.add(plate);
  const t = {
    kind: 'plate', grp, mesh: plate, up: 0, want: 0, alive: false, hitAt: 0, born: 0,
    hit() { if (!this.alive) return { zone: 'plaka', pts: 0, steel: true }; this.alive = false; this.want = 0; this.hitAt = performance.now(); return { zone: 'plaka', pts: 5, steel: true }; },
    show(now) { this.alive = true; this.want = 1; this.born = now; },
    hide() { this.alive = false; this.want = 0; },
    update(dt) { this.up += (this.want - this.up) * Math.min(1, dt * 14); grp.scale.y = Math.max(.001, this.up); plate.visible = this.up > .05; },
    reset() { this.hide(); this.up = 0; },
  };
  plate.userData.t = t;
  return t;
}

// ---------- alan ----------
// opts: floor (göz ile zemin arası, m), layout [[tür, x, z], ...], lights, shadowFloor, face [x, z] (hedeflerin baktığı nokta)
export function buildRange(scene, opts = {}) {
  const FL = opts.floor ?? FLOOR, face = opts.face || [0, 0];
  const world = new THREE.Group(); scene.add(world);
  let floor = null;
  if (opts.shadowFloor !== false) {
    floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: .32 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -FL; floor.receiveShadow = true; world.add(floor);
  }
  if (opts.lights !== false) {
    const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(-4, 9, 3); sun.castShadow = true;
    sun.shadow.mapSize.set(512, 512); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: .5, far: 40 });
    sun.target.position.set(0, -FL, -10); world.add(sun, sun.target);
    world.add(new THREE.HemisphereLight(0xf2f4ff, 0x5a4a3a, 1.1));
  }

  const targets = [];
  const place = (t, x, z) => { t.grp.position.set(x, -FL, z); t.grp.lookAt(face[0], -FL, face[1]); world.add(t.grp); targets.push(t); };
  const layout = opts.layout || [['paper', -.9, -5], ['paper', 1.1, -6.5], ['popper', -2.1, -9], ['popper', 0, -10], ['popper', 2.1, -9], ['gong', .9, -14]];
  for (const [k, x, z] of layout) place(k === 'paper' ? makeIPSC() : k === 'popper' ? makePopper() : makeGong(), x, z);

  function setScale(s) {
    targets.forEach((t, i) => { const [, x, z] = layout[i]; t.grp.position.set(x * s, -FL, z * s); t.grp.lookAt(face[0], -FL, face[1]); });
  }
  return {
    world, floor, targets, setScale,
    hittables: () => targets.map(t => t.mesh),
    update(dt, autoReset) { targets.forEach(t => t.update && t.update(dt, autoReset)); },
    resetAll() { targets.forEach(t => t.reset()); },
    done() { return targets.every(t => t.kind === 'paper' ? t.hits >= 2 : t.kind === 'popper' ? t.down : t.hits >= 1); },
  };
}
