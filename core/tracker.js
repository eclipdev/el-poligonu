// HandTrackingManager: algılama worker.js'te, burada kırpma seçimi, ölçüm ve yumuşatma.
// Çıktı ekrandan bağımsız: x, y video karesine göre 0–1, D metre, lm video-normalize (z: video genişliği birimi).
const D2R = Math.PI / 180;

export class OneEuro {
  constructor(minCut, beta) { this.minCut = minCut; this.beta = beta; this.x = null; this.dx = 0; }
  f(x, dt) {
    if (this.x == null) { this.x = x; return x; }
    const a = c => 1 / (1 + 1 / (2 * Math.PI * c * dt));
    this.dx += a(1) * ((x - this.x) / dt - this.dx);
    this.x += a(this.minCut + this.beta * Math.abs(this.dx)) * (x - this.x); return this.x;
  }
  reset() { this.x = null; this.dx = 0; }
}

const angle = (a, b) => { const d = Math.hypot(...a) * Math.hypot(...b); return d ? Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / d))) : 0; };

export class HandTracker {
  constructor(video, { hfov = 64 } = {}) {
    this.video = video; this.hfov = hfov;
    this.worker = new Worker(new URL('../worker.js', import.meta.url));
    this.ready = false; this.busy = false; this.initP = null;
    this.maskA = null; this.maskB = null; this.AW = 256; this.AH = 144;
    this.lum = .5; this.lastRes = performance.now(); this.lastVid = -1;
    this.scanStep = 0; this.lastCrop = null; this.bendRef = 30;
    this.stats = { det: 0, results: 0, rate: 0, t0: performance.now(), n: 0 };
    this.fX = new OneEuro(1.4, .012); this.fY = new OneEuro(1.4, .012); this.fD = new OneEuro(.5, .08);
    this.hint = { beaver: null, up: null };
    this.allowSkin = true;   // FPS kapatır: renk tahmini nişanı sıçratıyor
    this.dHist = []; this.pend = null; this.trigN = 0;
    this.reset();
  }
  reset() {
    this.hand = {
      present: false, src: 'yok', x: .5, y: .5, D: .42, lastSeen: -9, lastLm: -9, lmBox: null, areaLm: 0, lm: null,
      bend: 0, trig: false, open: false, cant: 0, kArea: 0, off: { x: 0, y: 0 }, blob: null, speed: 0, conf: 0,
    };
  }
  get VW() { return this.video.videoWidth || 1280; }
  get VH() { return this.video.videoHeight || 720; }
  get Fv() { return (this.VW / 2) / Math.tan(this.hfov * D2R / 2); } // odak uzaklığı, video pikseli

  load(cpu = location.search.includes('cpu')) {
    if (!this.initP) this.initP = new Promise((res, rej) => {
      this.worker.onmessage = e => {
        if (e.data.type === 'ready') { this.ready = true; this.delegate = e.data.deleg; this.worker.onmessage = ev => this.onResult(ev.data); res(); }
        else if (e.data.type === 'error') rej(new Error(e.data.msg));
      };
      this.worker.onerror = e => rej(new Error(e.message || 'worker'));
      this.worker.postMessage({ type: 'init', cpu });
    });
    return this.initP;
  }

  // Her çizim karesinde çağrılır; worker boşsa ve yeni kamera karesi varsa gönderir.
  pump(now) {
    const v = this.video, h = this.hand;
    if (h.present && now / 1000 - h.lastSeen > .3) { h.present = false; h.src = 'yok'; }
    if (!this.ready || this.busy || v.readyState < 2 || v.currentTime === this.lastVid) return;
    this.lastVid = v.currentTime; this.busy = true;
    const VW = this.VW, VH = this.VH, AW = this.AW;
    const c = this.pickCrop(now);
    if (!c.full) { c.x = Math.round(Math.max(0, Math.min(VW - c.w, c.x))); c.y = Math.round(Math.max(0, Math.min(VH - c.h, c.y))); c.w = Math.round(Math.min(c.w, VW)); c.h = Math.round(Math.min(c.h, VH)); }
    this.lastCrop = c;
    const fresh = now / 1000 - h.lastLm < .8;
    const toA = (x, y) => ({ u: x * AW, v: y * this.AH });
    const ctr = fresh ? toA(h.x - h.off.x, h.y - h.off.y) : null;
    const rr = .125 * this.Fv / h.D * AW / VW;
    const beaver = this.hint.beaver ? toA(this.hint.beaver.x, this.hint.beaver.y) : null;
    Promise.all([
      createImageBitmap(v, c.x, c.y, c.w, c.h, { resizeWidth: c.full ? 480 : 320, resizeHeight: c.full ? Math.round(480 * VH / VW) : 320, resizeQuality: 'medium' }),
      createImageBitmap(v, { resizeWidth: 256, resizeHeight: Math.round(256 * VH / VW), resizeQuality: 'low' }),
    ]).then(([bmp, full]) => {
      this.worker.postMessage({ type: 'frame', bmp, full, crop: { x: c.x / VW, y: c.y / VH, w: c.w / VW, h: c.h / VH }, ts: performance.now(), ctr, rr, beaver, up: this.hint.up || { x: 0, y: -1 } }, [bmp, full]);
    }).catch(() => { this.busy = false; });
  }

  // El algılayıcı kareyi 192 piksele küçültür; kol uzatılınca el kaybolur. Elin çevresinden kesip büyütüyoruz.
  pickCrop(now) {
    const h = this.hand, VW = this.VW, VH = this.VH;
    if (now / 1000 - h.lastLm < .6 && h.lmBox) {
      const b = h.lmBox;
      const want = Math.max(VH * .45, Math.min(VH, Math.max(b.w, b.h) * 2.4));
      const L = this.lastCrop;
      // el içerideyse aynı kırpma: algılayıcı izleme modunda kalır
      if (L && L.track && b.cx - b.w / 2 > L.x + L.w * .08 && b.cx + b.w / 2 < L.x + L.w * .92 && b.cy - b.h / 2 > L.y + L.h * .08 && b.cy + b.h / 2 < L.y + L.h * .92 && want / L.w > .7 && want / L.w < 1.35) return L;
      return { x: b.cx - want / 2, y: b.cy - want / 2, w: want, h: want, track: true };
    }
    const steps = [[0, 0, 0], [.29, .5, 1], [.71, .5, 1], [.5, .62, .75]];
    const [fx, fy, f] = steps[this.scanStep++ % steps.length];
    if (!f) return { x: 0, y: 0, w: VW, h: VH, full: true };
    const size = VH * f;
    return { x: VW * fx - size / 2, y: VH * fy - size / 2, w: size, h: size };
  }

  onResult(r) {
    this.busy = false;
    if (r.type !== 'res') return;
    const h = this.hand, VW = this.VW, VH = this.VH, Fv = this.Fv;
    const now = performance.now(), ts = now / 1000, dt = Math.max(.01, (now - this.lastRes) / 1000); this.lastRes = now;
    const S = this.stats; S.det += r.det; S.results++; S.n++;
    if (now - S.t0 > 1000) { S.rate = S.n * 1000 / (now - S.t0); S.n = 0; S.t0 = now; }
    if (r.AW) { this.AW = r.AW; this.AH = r.AH; }
    if (this.maskA) this.maskA.close(); if (this.maskB) this.maskB.close();
    this.maskA = r.ma || null; this.maskB = r.mb || null;
    this.lum += (r.lum - this.lum) * .1;

    let meas = null;
    if (r.lm) {
      const P = r.lm.map(p => [p.x * VW, p.y * VH, p.z * VW]); // video pikseli
      h.lm = r.lm;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const q of P) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
      h.lmBox = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
      h.lastLm = ts;
      // kadraj kenarı: el yarım görünüyorsa takip zayıflar
      // en az 4 eklem kadraj dışındaysa el gerçekten taşıyor (parmak ucu değmesi sayılmaz)
      const out = k => P.filter(k).length >= 4;
      h.edge = out(q => q[1] > VH) ? 'alt' : out(q => q[1] < 0) ? 'üst' : out(q => q[0] < 0) ? 'sol' : out(q => q[0] > VW) ? 'sağ' : null;
      let cx = 0, cy = 0; for (const i of [0, 5, 9, 13, 17]) { cx += P[i][0] / 5; cy += P[i][1] / 5; }
      const d3 = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1], P[a][2] - P[b][2]);
      // derinlik: el dönünce kısalan kemikler yanıltmasın diye en az kısalan kemiği esas al
      let ppm = 0;
      for (const [a, b, L] of [[0, 5, .092], [0, 9, .09], [0, 17, .078], [5, 17, .075], [5, 9, .025]]) ppm = Math.max(ppm, d3(a, b) / L);
      const Draw = Fv / ppm;
      this.dHist.push(Draw); if (this.dHist.length > 5) this.dHist.shift();
      const Dmed = [...this.dHist].sort((p, q) => p - q)[this.dHist.length >> 1];
      meas = { x: cx, y: cy, D: Dmed };
      const v = (a, b) => [P[b][0] - P[a][0], P[b][1] - P[a][1], P[b][2] - P[a][2]];
      h.bend = angle(v(5, 6), v(6, 8)) / D2R;
      if (!h.trig) this.bendRef = Math.min(h.bend, this.bendRef + .5);
      const want = h.trig ? h.bend > this.bendRef + 22 : h.bend > this.bendRef + 40;
      // tek karelik yanlış bükülme ateş etmesin: iki ardışık sonuç gerekir
      this.trigN = want ? this.trigN + 1 : 0;
      h.trig = h.trig ? want : this.trigN >= 2;
      const ext = (t, p) => d3(t, 0) > d3(p, 0) * 1.1;
      h.open = ext(8, 6) && ext(12, 10) && ext(16, 14) && ext(20, 18);
      const raw = Math.atan2(P[5][0] - P[17][0], -(P[5][1] - P[17][1]));
      h.cant += (Math.max(-.6, Math.min(.6, raw * .6)) - h.cant) * .3;
      // avuç yönelimi: bilekten orta parmak köküne (görüntü düzleminde yaw/pitch ipucu)
      h.palmDir = { x: P[9][0] - P[0][0], y: P[9][1] - P[0][1], z: P[9][2] - P[0][2] };
      h.conf = Math.min(1, h.conf + .34);
    } else { h.lm = null; h.trig = false; h.open = false; h.cant *= .9; h.conf = Math.max(0, h.conf - .2); }

    // ten rengi lekesi (analiz pikseli -> video pikseli)
    const blob = r.blob ? { x: r.blob.u / this.AW * VW, y: r.blob.v / this.AH * VH, area: r.blob.cnt * (VW / this.AW) ** 2 } : null;
    h.blob = blob ? { x: blob.x / VW, y: blob.y / VH } : null;
    const fresh = ts - h.lastLm < .8;
    const hx = h.x * VW, hy = h.y * VH, ox = h.off.x * VW, oy = h.off.y * VH;
    if (meas) {
      if (blob) {
        h.areaLm = blob.area;
        h.off.x += ((meas.x - blob.x) / VW - h.off.x) * .15; h.off.y += ((meas.y - blob.y) / VH - h.off.y) * .15;
        const k = meas.D * Math.sqrt(blob.area); h.kArea = h.kArea ? h.kArea + (k - h.kArea) * .15 : k;
      }
      h.src = 'eklem';
    } else if (this.allowSkin && fresh && blob && h.areaLm && blob.area > h.areaLm * .45 && blob.area < h.areaLm * 2.2
               && Math.hypot(blob.x + ox - hx, blob.y + oy - hy) < .2 * Fv / h.D) {
      // eklemler kısa süre kaybolduysa ten rengiyle köprü (en fazla 0,8 s)
      meas = { x: blob.x + ox, y: blob.y + oy, D: h.kArea ? h.kArea / Math.sqrt(blob.area) : Fv * .092 / Math.sqrt(blob.area) };
      h.src = 'renk';
    }
    if (meas && !h.present && h.src !== 'renk' && r.lm) {
      // yeniden bulunan el: tek karelik yanlış algı (yüz, kumaş) olmasın diye iki tutarlı sonuç bekle
      const P = this.pend, nx = meas.x / VW, ny = meas.y / VH;
      const okP = P && Math.hypot(nx - P.x, ny - P.y) < .08 && Math.abs(meas.D / P.D - 1) < .3;
      if (!okP) { this.pend = { x: nx, y: ny, D: meas.D }; h.src = 'yok'; return; }
      this.dHist = [meas.D];
    } else if (meas && h.present && h.src === 'eklem') {
      // ani sıçrama (başka el, yanlış algı): yeni konum bir sonraki sonuçla doğrulanınca kabul edilir
      const jump = Math.hypot(meas.x / VW - h.x, meas.y / VH - h.y);
      if (jump > .14) {
        const P = this.pend;
        if (!P || Math.hypot(meas.x / VW - P.x, meas.y / VH - P.y) > .07) { this.pend = { x: meas.x / VW, y: meas.y / VH, D: meas.D }; h.lastSeen = ts; return; }
        this.fX.reset(); this.fY.reset();
      }
    }
    this.pend = null;
    if (meas) {
      meas.D = Math.max(.18, Math.min(1.2, meas.D));
      const px = h.x, py = h.y;
      h.x = this.fX.f(meas.x / VW, dt); h.y = this.fY.f(meas.y / VH, dt); h.D = this.fD.f(meas.D, dt);
      if (h.present) h.speed = Math.hypot(h.x - px, h.y - py) / dt; // kare genişliği / s
      h.lastSeen = ts; h.present = true;
    } else if (ts - h.lastSeen > .3) { h.present = false; h.src = 'yok'; h.speed = 0; this.fX.reset(); this.fY.reset(); this.fD.reset(); this.dHist.length = 0; }
  }
}
