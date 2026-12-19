// SHOOT giriş noktası: menü, ayarlar, mod geçişi.
import { S, save } from './core/settings.js';
import { audio, setVolume } from './core/audio.js';
import { HandTracker } from './core/tracker.js';
import { openCamera, stopCamera, cameraError, detectCapabilities } from './core/camera.js';
import { ui } from './core/ui.js';
import * as AR from './modes/ar.js';
import * as FPS from './modes/fps.js';

const $ = ui.$;
const video = $('cam');
const tracker = new HandTracker(video, { hfov: S.fov });
const ctx = { video, tracker };
let cur = null;
const sel = { exp: S.lastExp || 'fps', mode: S.lastMode || 'free' };

// ---------- menü sekmeleri ----------
document.querySelectorAll('nav.tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('nav.tabs button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('hide', p.id !== 'p-' + b.dataset.p));
  if (b.dataset.p === 'settings') calInfo();
});

// ---------- deneyim ve mod seçimi ----------
function paintSel() {
  document.querySelectorAll('#exp .card').forEach(c => c.classList.toggle('on', c.dataset.v === sel.exp));
  const rx = document.querySelector('#segMode [data-v=reflex]');
  rx.disabled = sel.exp === 'ar'; if (sel.exp === 'ar' && sel.mode === 'reflex') sel.mode = 'free';
  document.querySelectorAll('#segMode button').forEach(b => b.classList.toggle('on', b.dataset.v === sel.mode));
  $('calibBtn').classList.toggle('hide', sel.exp !== 'fps');
}
document.querySelectorAll('#exp .card').forEach(c => c.onclick = () => { sel.exp = c.dataset.v; S.lastExp = sel.exp; save(); paintSel(); });
document.querySelectorAll('#segMode button').forEach(b => b.onclick = () => { if (b.disabled) return; sel.mode = b.dataset.v; S.lastMode = sel.mode; save(); paintSel(); });
paintSel();

// ---------- ayarlar ----------
const slider = (id, fmt, after) => {
  const el = $(id), out = $(id + 'V'); el.value = S[id]; if (out) out.textContent = fmt(S[id]);
  el.oninput = () => { S[id] = +el.value; if (out) out.textContent = fmt(S[id]); save(); after && after(); };
};
const pct = v => Math.round(v * 100) + '%', x2 = v => '×' + (+v).toFixed(2);
slider('sens', x2); slider('dead', v => (v * 100).toFixed(1) + '%'); slider('smooth', pct); slider('accel', x2); slider('turn', x2); slider('adsSens', x2);
slider('fov', v => v + '°', () => tracker.hfov = S.fov); slider('zoom', x2); slider('fovFPS', v => v + '°'); slider('vol', pct, () => setVolume(S.vol));
const seg = (id, key, conv = v => v) => {
  const el = $(id), paint = () => el.querySelectorAll('button').forEach(b => b.classList.toggle('on', String(S[key]) === b.dataset.v));
  el.querySelectorAll('button').forEach(b => b.onclick = () => { S[key] = conv(b.dataset.v); paint(); save(); });
  paint();
};
seg('segCamFPS', 'camFPS'); seg('segDist', 'dist', Number); seg('segAnchor', 'anchor'); seg('segQ', 'quality');
for (const id of ['invertX', 'showFps', 'dbg']) { const el = $(id); el.checked = !!S[id]; el.onchange = () => { S[id] = el.checked; save(); }; }
function calInfo() {
  const c = S.calib;
  $('calInfo').textContent = c && c.t
    ? `Son kalibrasyon: ${new Date(c.t).toLocaleString('tr-TR')} · ${c.facing === 'user' ? 'ön kamera' : 'arka kamera'} · rahat mesafe ${c.D0.toFixed(2)} m, nişan mesafesi ${c.Dads.toFixed(2)} m.`
    : 'Henüz kalibrasyon yapılmadı. İlk FPS oyununda otomatik başlar.';
}
$('calNow').onclick = () => { sel.exp = 'fps'; paintSel(); play({ calibrate: true }); };
$('calReset').onclick = () => { S.calib = null; save(); calInfo(); };
$('capBtn').onclick = async () => {
  $('capOut').textContent = 'Deneniyor...';
  stopCamera(video);
  const r = await detectCapabilities();
  S.concurrent = r.concurrent; save();
  $('capOut').textContent = r.error ? r.error
    : `${r.cameras} kamera bulundu · ön: ${r.front ? 'var' : 'yok'} · arka: ${r.back ? 'var' : 'yok'} · aynı anda: ${r.concurrent ? 'açılabiliyor' : 'açılamıyor'}.` + (r.concurrent ? '' : ' Bu cihazda ADS tek kamerayla (el derinliğinden) çalışır.');
};
calInfo();

// ---------- oyun başlatma ----------
const status = s => { $('status').textContent = s; };
async function play({ calibrate = false, mouse = false } = {}) {
  audio(); setVolume(S.vol);
  const exp = sel.exp, mode = sel.mode;
  const facing = exp === 'ar' ? 'environment' : S.camFPS;
  if (!mouse) {
    try { status('Kamera açılıyor...'); await openCamera(video, facing); }
    catch (e) { status(cameraError(e) + ' "Kamerasız oyna" ile fare ve klavyeyle devam edebilirsin.'); return; }
    try { if (!tracker.ready) { status('El takibi yükleniyor (ilk seferde birkaç saniye)...'); await tracker.load(); } }
    catch (e) { status('El takibi yüklenemedi: ' + (e.message || e) + '. İnternet bağlantısını kontrol et ya da kamerasız oyna.'); return; }
    tracker.reset();
  } else stopCamera(video);
  status('');
  $('menu').classList.add('hide'); ui.hideResult(); $('hud').classList.remove('hide');
  cur = exp === 'ar' ? AR : FPS;
  cur.start(ctx, mode, { mouse, facing, calibrate });
}
function toMenu() {
  if (cur) cur.stop(); cur = null;
  stopCamera(video); // kamera kaynağını bırak (pil, ısınma, diğer sekmeler)
  document.body.dataset.mode = 'menu'; document.body.classList.remove('calibrating');
  $('hud').classList.add('hide'); ui.hideResult(); $('tip').classList.add('hide'); $('calib').classList.add('hide');
  $('menu').classList.remove('hide'); calInfo();
}
$('playBtn').onclick = () => play();
$('calibBtn').onclick = () => play({ calibrate: true });
$('mouseBtn').onclick = () => play({ mouse: true });
$('menuBtn').onclick = toMenu; $('resMenu').onclick = toMenu; $('calCancel').onclick = toMenu;
$('magBtn').onclick = () => { audio(); cur && cur.reload(); };
$('resetBtn').onclick = () => cur && cur.resetTargets();
$('centerBtn').onclick = () => { AR.recenter(); ui.tip('Hedefler önüne alındı'); };
$('calBtn').onclick = () => FPS.startCalibration();
$('calSkip').onclick = () => FPS.skipCalibrationStep();
addEventListener('keydown', e => { if (e.code === 'Escape' && cur && !document.pointerLockElement && e.shiftKey) toMenu(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && cur) toMenu(); });

window.__shoot = { S, tracker, AR, FPS, sel, play, toMenu };
