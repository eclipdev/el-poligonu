// Kalıcı ayarlar. Eski "poligonAyar" anahtarı okunup taşınır.
const KEY = 'shootAyar';
export const S = {
  // AR
  fov: 64, zoom: 1.4, dist: 1, anchor: 'room', dbg: false,
  // FPS nişan
  sens: 1, dead: .015, accel: .6, smooth: .5, turn: 1, invertX: false,
  // ADS
  adsSens: 1, adsThr: 1.3,
  // kamera
  camAR: 'environment', camFPS: 'user', fovFPS: 60,
  // genel
  vol: .9, quality: 'auto', showFps: true, weapon: 'glock17',
  calib: null, // { x0, y0, D0, Dads, t }
  concurrent: null, // ön+arka aynı anda açılabiliyor mu (test sonucu)
};
try {
  const old = JSON.parse(localStorage.getItem('poligonAyar') || '{}');
  Object.assign(S, old, JSON.parse(localStorage.getItem(KEY) || '{}'));
} catch {}
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
