// AimController + ADSController: elin kalibre edilmiş rahat konumuna göre nişan açısı ve kademeli ADS.
const D2R = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const REACH = .22;      // rahat konumdan bu kadar (kare genişliği oranı) uzaklaşınca nişan sınıra varır
export const MAX_YAW = 42 * D2R, MAX_PITCH = 30 * D2R;

export function defaultCalib(facing) {
  return { x0: .5, y0: .55, D0: facing === 'user' ? .45 : .35, Dads: facing === 'user' ? .6 : .25, t: 0 };
}

export class AimController {
  constructor() { this.reset(); }
  reset() { this.yaw = 0; this.pitch = 0; this.body = 0; this.ads = 0; this.lost = 0; this.tx = 0; this.ty = 0; this.kick = 0; }
  // hand: takipçi çıktısı (video-normalize), mirror: ön kamera görüntüsü aynalı değilse true
  update(dt, hand, calib, S, mirror) {
    if (hand.present) {
      this.lost = 0;
      let dx = (hand.x - calib.x0) * (mirror ? -1 : 1) * (S.invertX ? -1 : 1);
      let dy = hand.y - calib.y0;
      // ölü bölge: küçük titreşimler nişanı oynatmaz
      const m = Math.hypot(dx, dy), dz = S.dead;
      const k = m > dz ? (m - dz) / m : 0; dx *= k; dy *= k;
      const reach = REACH / S.sens;
      const nx = dx / reach, ny = dy / reach;
      this.tx = clamp(nx, -1, 1); this.ty = clamp(ny, -1, 1);
      // kenarda tutulan el vücudu döndürür (dış %20)
      const edge = Math.abs(nx) - .8;
      if (edge > 0 && S.turn > 0) this.body -= Math.sign(nx) * Math.min(1, edge * 2.5) * 1.6 * S.turn * dt;
      // hıza bağlı yumuşatma: yavaşken titreşim süzülür, hızlıyken gecikme azalır
      const base = 4 + (1 - S.smooth) * 18, a = 1 - Math.exp(-(base + S.accel * 140 * hand.speed) * dt);
      this.yaw += (-this.tx * MAX_YAW - this.yaw) * a;
      this.pitch += (-this.ty * MAX_PITCH - this.pitch) * a;
      // ADS: rahat derinlikten "yüze yakın" derinliğe doğru kademeli (iki yön de çalışır)
      const span = calib.Dads - calib.D0;
      let t = Math.abs(span) > .01 ? (hand.D - calib.D0) / span : 0;
      t = clamp((t - .15) / (.85 / S.adsSens), 0, 1);
      this.ads += (t - this.ads) * (1 - Math.exp(-10 * dt));
    } else {
      // takip kaybı: son geçerli nişan korunur, ADS yavaşça bırakılır
      this.lost += dt;
      if (this.lost > .6) this.ads += (0 - this.ads) * (1 - Math.exp(-3 * dt));
    }
    // geri tepme tırmanışı yavaşça geri döner
    this.kick *= Math.exp(-6 * dt);
  }
  get lookYaw() { return this.body + this.yaw; }
  get lookPitch() { return clamp(this.pitch + this.kick, -MAX_PITCH - .2, MAX_PITCH + .2); }
}

// Kalibrasyon: elin sabit durduğu anları toplar.
export class Calibrator {
  constructor() { this.samples = []; this.stable = 0; }
  // true dönerse yeterince sabit örnek toplandı
  feed(dt, hand, need = 1.2) {
    if (!hand.present) { this.samples.length = 0; this.stable = 0; return false; }
    this.samples.push({ x: hand.x, y: hand.y, D: hand.D });
    if (this.samples.length > 90) this.samples.shift();
    const n = Math.min(this.samples.length, 20), last = this.samples.slice(-n);
    const mx = last.reduce((a, s) => a + s.x, 0) / n, my = last.reduce((a, s) => a + s.y, 0) / n;
    const spread = Math.max(...last.map(s => Math.hypot(s.x - mx, s.y - my)));
    this.stable = spread < .025 && hand.speed < .25 ? this.stable + dt : 0;
    return this.stable >= need;
  }
  mean() {
    const n = Math.min(this.samples.length, 20), last = this.samples.slice(-n);
    const avg = k => last.reduce((a, s) => a + s[k], 0) / n;
    return { x: avg('x'), y: avg('y'), D: avg('D') };
  }
  clear() { this.samples.length = 0; this.stable = 0; }
}
