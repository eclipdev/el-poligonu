// Glock 17 benzeri tabanca, gerçek ölçülerle (milimetre) kurulur, metreye ölçeklenir.
// Eksenler: x ileri (namlu), y yukarı, z sağ. x=0 kızağın arka yüzü, y=0 kızağın alt çizgisi.
import * as THREE from 'three';

const MM = 0.001;

function noiseTexture(size, base, amp) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), d = x.createImageData(size, size);
  for (let i = 0; i < d.data.length; i += 4) { const v = base + (Math.random() - .5) * amp; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// kesit (z,y) -> x boyunca uzat
function alongX(shape, x0, len) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false, curveSegments: 16 });
  g.rotateY(Math.PI / 2); g.translate(x0, 0, 0); return g;
}
// yan profil (x,y) -> z boyunca, ortalı, yuvarlatılmış kenar
function alongZ(shape, width, bevel) {
  const d = Math.max(.5, width - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * .8, bevelSegments: 3, curveSegments: 12 });
  g.translate(0, 0, -d / 2); return g;
}
const poly = pts => { const s = new THREE.Shape(); pts.forEach(([a, b], i) => i ? s.lineTo(a, b) : s.moveTo(a, b)); s.closePath(); return s; };

export function buildGlock() {
  const root = new THREE.Group();          // dışarıya verilen, metre ölçeğinde
  const g = new THREE.Group(); g.scale.setScalar(MM); root.add(g);
  const slide = new THREE.Group(); g.add(slide);

  const grain = noiseTexture(128, 128, 90); grain.repeat.set(3, 3);
  const M = {
    slide: new THREE.MeshStandardMaterial({ color: 0x2b2d30, metalness: .7, roughness: .4, envMapIntensity: 1 }),
    frame: new THREE.MeshStandardMaterial({ color: 0x1c1d1f, metalness: 0, roughness: .74 }),
    grip: new THREE.MeshStandardMaterial({ color: 0x1b1c1e, metalness: 0, roughness: .9, bumpMap: grain, bumpScale: 1.2 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x070707, metalness: .2, roughness: .8 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x4a4c50, metalness: .85, roughness: .32 }),
    sight: new THREE.MeshStandardMaterial({ color: 0x0e0e0e, metalness: 0, roughness: .65 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf3f1e8, emissive: 0x9a9890, roughness: .5 }),
  };
  const mesh = (geo, mat, parent = g) => { const m = new THREE.Mesh(geo, mat); parent.add(m); return m; };
  const box = (w, h, d, x, y, z, mat, parent = g) => { const m = mesh(new THREE.BoxGeometry(w, h, d), mat, parent); m.position.set(x, y, z); return m; };

  // ---- kızak: köşeleri pahlı kesit (arkadan bakınca Glock'un tanıdık profili)
  const sw = 12.75, sh = 27.5, ch = 3.6;
  const sec = poly([[-sw, 0], [sw, 0], [sw, sh - 6.5], [sw - ch, sh], [-(sw - ch), sh], [-sw, sh - 6.5]]);
  mesh(alongX(sec, 0, 186), M.slide, slide);
  // arka kapak plakası
  box(.4, 17, 13, -.15, 12.5, 0, M.frame, slide);
  // arka tırtıklar (iki yan)
  for (let i = 0; i < 9; i++) for (const z of [-1, 1]) box(1.5, 15.5, .3, 9 + i * 3.4, 11, z * (sw + .1), M.dark, slide);
  // atım penceresi (sağ üst): yan, pah ve üst yüzey
  box(40, 6, .3, 84, 18, sw + .1, M.dark, slide);
  const cham = box(40, .3, Math.hypot(ch, 6.5), 84, sh - 3.25, sw - ch / 2, M.dark, slide);
  cham.position.y += .07; cham.position.z += .13; cham.rotation.x = Math.atan2(6.5, ch);
  box(34, .3, 7.6, 81, sh + .1, 5.3, M.steel, slide); // namlu yatağı (hood)
  box(6, .3, 7.6, 101, sh + .1, 5.3, M.dark, slide);
  // ön yüz: namlu ağzı
  const crown = mesh(new THREE.RingGeometry(4.7, 6.2, 24), M.steel, slide); crown.rotation.y = Math.PI / 2; crown.position.set(186.05, 13, 0);
  const bore = mesh(new THREE.CircleGeometry(4.7, 24), M.dark, slide); bore.rotation.y = Math.PI / 2; bore.position.set(186.06, 13, 0);

  // ---- gez: çentikli (U) arka nişangah, çentiğin çevresi beyaz
  const rs = new THREE.Shape();
  rs.moveTo(-8, 0); rs.lineTo(8, 0); rs.lineTo(6.6, 6.5); rs.lineTo(1.8, 6.5); rs.lineTo(1.8, 5.1);
  rs.absarc(0, 5.1, 1.8, 0, Math.PI, true); rs.lineTo(-1.8, 6.5); rs.lineTo(-6.6, 6.5); rs.closePath();
  const rear = mesh(alongX(rs, 5, 7), M.sight, slide); rear.position.y = sh;
  const upts = [];
  for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI; upts.push(new THREE.Vector3(4.92, sh + 5.1 - Math.sin(a) * 2.75, Math.cos(a) * 2.75)); }
  upts.unshift(new THREE.Vector3(4.92, sh + 6.2, 2.75)); upts.push(new THREE.Vector3(4.92, sh + 6.2, -2.75));
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(upts), 40, .42, 6), M.white, slide);

  // ---- arpacık: siyah direk, arkasında beyaz nokta (gez ile aynı yükseklik: nişan hattı y = 34)
  box(5, 6.5, 3.4, 172.5, sh + 3.25, 0, M.sight, slide);
  const dot = mesh(new THREE.CircleGeometry(1.3, 20), M.white, slide); dot.rotation.y = -Math.PI / 2; dot.position.set(169.94, sh + 3.7, 0);

  // ---- gövde üstü, toz kapağı ve tetik korkuluğu
  const fr = poly([[5, 0], [178, 0], [178, -12], [175, -15], [104, -15], [104, -43], [100, -47], [66, -47], [58, -40], [52, -20], [8, -14], [5, -6]]);
  fr.holes.push(poly([[68, -18], [98, -18], [98, -41], [94, -43.5], [72, -43.5], [64, -36], [62, -24]]));
  mesh(alongZ(fr, 22, 2), M.frame);
  for (const z of [-1, 1]) box(52, 2.4, .3, 146, -10.5, z * 11.05, M.dark); // ray kanalı

  // ---- kabza: 22 derece açılı, parmak yuvalı ön yüz, kunduz kuyruğu
  const gs = new THREE.Shape();
  gs.moveTo(58, -38);
  const A = [58, -38], B = [29, -117];
  for (const t of [.2, .45, .7, 1]) {
    const p = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t], q = [A[0] + (B[0] - A[0]) * (t - .12), A[1] + (B[1] - A[1]) * (t - .12)];
    gs.quadraticCurveTo(q[0] + 2.8, q[1] + 1.1, p[0], p[1]);
  }
  gs.lineTo(27, -121); gs.lineTo(-25, -121); gs.lineTo(-27, -117); gs.lineTo(4, -40);
  gs.quadraticCurveTo(9, -25, 0, -17); gs.lineTo(-7, -12.5); gs.lineTo(-5, -8); gs.lineTo(5, -6); gs.lineTo(52, -20); gs.closePath();
  mesh(alongZ(gs, 29, 3.5), M.grip);
  // şarjör tabanı
  mesh(alongZ(poly([[-27, -121], [28, -121], [29.5, -127.5], [-28.5, -127.5]]), 30, 1.5), M.frame);

  // ---- tetik, sürgü kilidi, söküm mandalı
  mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(81, -16, 0), new THREE.Vector3(77, -27, 0), new THREE.Vector3(74.5, -39, 0)), 12, 2.4, 8), M.frame);
  box(2.2, 7, 1, 79.5, -29, 0, M.dark);
  box(14, 3, 1.2, 78, -2.5, -11.6, M.frame);
  for (const z of [-1, 1]) box(6, 3.5, 1, 99, -5, z * 11.4, M.steel);

  // kabza içindeki el noktası (yumruğun ortası) orijin olsun
  const G = new THREE.Vector3(10, -55, 0);
  g.position.copy(G).multiplyScalar(-MM);

  const P = v => new THREE.Vector3(...v).sub(G).multiplyScalar(MM);
  return {
    root, slide, mats: M,
    rearSight: P([5, 34, 0]),     // nişan hattı: gezin üstü = arpacığın üstü
    frontSight: P([170, 34, 0]),
    muzzle: P([187, 13, 0]),
    port: P([84, 24, 13]),
    beaver: P([-6, -10, 0]),      // kunduz kuyruğu: el bunun altında silahın önüne geçer
    slideMM: MM,
  };
}
