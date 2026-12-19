// WeaponManager: her silah bir tanım. Yeni silah = yeni kayıt (model, şarjör, geri tepme, ses, ADS konumu).
import { buildGlock } from '../glock.js';

export const WEAPONS = {
  glock17: {
    id: 'glock17', name: 'Glock 17', type: 'Tabanca', caliber: '9×19 mm',
    mag: 17, minInterval: 110, auto: false, reloadMs: 860,
    recoil: { kick: 11, back: .9, climb: .012 },   // dönme darbesi, geri itme, FPS'te nişan tırmanması (rad)
    spread: .0015,                                // rad, kalça atışında x4
    slideTravel: 30,                              // mm
    sound: 'pistol',
    // FPS görünümü: kalça ve nişan konumu (kamera uzayı, metre)
    hip: { x: .12, y: -.13, z: -.36 },
    ads: { z: -.30, fovMul: .62 },
    build: buildGlock,
  },
};

export function getWeapon(id) { return WEAPONS[id] || WEAPONS.glock17; }

// Silah durumu (mühimmat, geri tepme yayları, sürgü, şarjör değiştirme)
export class WeaponState {
  constructor(def) { this.def = def; this.reset(); }
  reset() { Object.assign(this, { ammo: this.def.mag, recoil: 0, recoilV: 0, back: 0, backV: 0, slide: 0, locked: false, reload: 0, last: 0 }); }
  canFire(now) { return this.reload <= 0 && now - this.last >= this.def.minInterval; }
  fire(now) {
    this.last = now; this.ammo--;
    this.recoilV += this.def.recoil.kick + Math.random() * 2; this.backV += this.def.recoil.back; this.slide = 1.0001;
    if (this.ammo === 0) this.locked = true;
  }
  startReload(onDone) {
    if (this.reload > 0 || this.ammo === this.def.mag) return false;
    this.reload = .0001;
    setTimeout(() => { this.ammo = this.def.mag; const wasLocked = this.locked; this.locked = false; onDone && onDone(wasLocked); }, this.def.reloadMs);
    return true;
  }
  update(dt) {
    this.recoilV += (-170 * this.recoil - 17 * this.recoilV) * dt; this.recoil += this.recoilV * dt;
    this.backV += (-260 * this.back - 26 * this.backV) * dt; this.back += this.backV * dt;
    if (this.slide > 0 && !this.locked) this.slide = Math.max(0, this.slide - dt / .075);
    if (this.locked) this.slide = .93;
    if (this.reload > 0) { this.reload += dt / (this.def.reloadMs / 820); if (this.reload >= 1) this.reload = 0; }
  }
}
