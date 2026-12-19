// UIManager: HUD, bildirimler, sonuç kartı. İki mod da bunu kullanır.
const $ = id => document.getElementById(id);
let tipT = 0, lastT = 0, fpsN = 0, fpsT = performance.now(), fps = 0;

export const ui = {
  $,
  tip(s, sec = 1.8) { $('tip').textContent = s; $('tip').classList.remove('hide'); tipT = sec; },
  get tipping() { return tipT > 0; },
  last(s) { $('last').textContent = s; $('last').style.opacity = 1; lastT = 1.2; },
  // her karede: zamanlayıcılar ve FPS sayacı
  tick(dt) {
    if (tipT > 0) { tipT -= dt; if (tipT <= 0) $('tip').classList.add('hide'); }
    if (lastT > 0) { lastT -= dt; if (lastT <= 0) $('last').style.opacity = 0; }
    fpsN++; const now = performance.now(); if (now - fpsT > 500) { fps = fpsN * 1000 / (now - fpsT); fpsN = 0; fpsT = now; }
    return fps;
  },
  hud({ ammo, mag, big, bigL, score, acc, track, ads, showFps, det }) {
    $('ammoN').textContent = ammo; $('magN').textContent = '/' + mag;
    $('clock').textContent = big; $('clockL').textContent = bigL;
    $('scoreN').textContent = score; $('accN').textContent = acc;
    const tr = $('trk'); tr.dataset.s = track; tr.querySelector('span').textContent = { eklem: 'El izleniyor', renk: 'El (tahmini)', yok: 'El aranıyor', fare: 'Fare', kapali: 'Kamera kapalı' }[track] || track;
    $('adsBar').style.transform = `scaleX(${ads.toFixed(3)})`; $('adsW').classList.toggle('on', ads > .95);
    $('fpsN').textContent = showFps ? `${fps.toFixed(0)} fps${det ? ' · takip ' + det.toFixed(0) + '/s' : ''}` : '';
  },
  result({ title, big, rows, foot, again }) {
    $('resTitle').textContent = title; $('resT').textContent = big;
    $('resList').innerHTML = rows.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
    $('resSplit').textContent = foot || '';
    $('again').onclick = again;
    $('result').classList.remove('hide');
  },
  hideResult() { $('result').classList.add('hide'); },
};
