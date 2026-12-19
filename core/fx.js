// Görsel efektler: namlu alevi, duman, kovan, toz.
import * as THREE from 'three';

function spriteTex(draw) { const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const radial = (x, a, b) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, 128, 128); };
let T = null;
function textures() {
  if (T) return T;
  T = {
    flash: spriteTex(x => {
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(.25, 'rgba(255,200,90,.9)'); g.addColorStop(1, 'rgba(255,120,0,0)');
      x.fillStyle = g; x.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? 22 : 64; x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } x.fill();
    }),
    smoke: spriteTex(x => radial(x, 'rgba(210,210,210,.55)', 'rgba(210,210,210,0)')),
    dust: spriteTex(x => radial(x, 'rgba(150,125,95,.7)', 'rgba(150,125,95,0)')),
    spark: spriteTex(x => radial(x, 'rgba(255,230,160,1)', 'rgba(255,160,40,0)')),
  };
  return T;
}

export class Effects {
  constructor(gunScene) {
    const t = textures(); this.t = t; this.gunScene = gunScene;
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: t.flash, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.flash.visible = false; gunScene.add(this.flash);
    this.light = new THREE.PointLight(0xffb060, 0, .9, 2); gunScene.add(this.light);
    this.list = []; this.casings = [];
    this.brass = new THREE.MeshStandardMaterial({ color: 0xc8a04a, metalness: .95, roughness: .28 });
    this.caseGeo = new THREE.CylinderGeometry(.0049, .0049, .019, 12);
  }
  puff(scene, kind, pos, vel, size, grow, life, op) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.t[kind], transparent: true, depthWrite: false, opacity: op, blending: kind === 'spark' ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.position.copy(pos); s.scale.setScalar(size); scene.add(s);
    this.list.push({ s, vel, grow, life, max: life, op, scene });
  }
  muzzle(gun, dir) {
    const mz = gun.root.localToWorld(gun.muzzle.clone());
    this.flash.position.copy(mz).addScaledVector(dir, .025); this.flash.scale.setScalar(.05 + Math.random() * .04);
    this.flash.material.rotation = Math.random() * 6; this.flash.visible = true; this.flash.userData.t = .045;
    this.light.position.copy(mz); this.light.intensity = 6;
    this.puff(this.gunScene, 'smoke', mz.clone(), dir.clone().multiplyScalar(.25).add(new THREE.Vector3(0, .08, 0)), .03, .25, 1.3, .5);
    // kovan sağa-yukarı
    const c = new THREE.Mesh(this.caseGeo, this.brass); c.position.copy(gun.root.localToWorld(gun.port.clone()));
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(gun.root.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(gun.root.quaternion);
    // silah yereli: x ileri, z sağ
    const side = new THREE.Vector3(0, 0, 1).applyQuaternion(gun.root.quaternion);
    c.userData = { v: side.multiplyScalar(1.6 + Math.random() * .6).addScaledVector(up, 1.2 + Math.random() * .5).addScaledVector(right, -.05), w: new THREE.Vector3(Math.random() * 30, Math.random() * 30, Math.random() * 30), life: 1.3 };
    this.gunScene.add(c); this.casings.push(c);
  }
  update(dt, gravity) {
    if (this.flash.visible) { this.flash.userData.t -= dt; if (this.flash.userData.t <= 0) this.flash.visible = false; }
    this.light.intensity = Math.max(0, this.light.intensity - dt * 120);
    for (const c of [...this.casings]) {
      const u = c.userData; u.v.addScaledVector(gravity, dt); c.position.addScaledVector(u.v, dt); c.rotation.x += u.w.x * dt; c.rotation.y += u.w.y * dt; u.life -= dt;
      if (u.life <= 0) { this.gunScene.remove(c); this.casings.splice(this.casings.indexOf(c), 1); }
    }
    for (const p of [...this.list]) {
      p.life -= dt; p.s.position.addScaledVector(p.vel, dt); p.s.scale.multiplyScalar(1 + p.grow * dt); p.s.material.opacity = p.op * Math.max(0, p.life / p.max);
      if (p.life <= 0) { p.scene.remove(p.s); p.s.material.dispose(); this.list.splice(this.list.indexOf(p), 1); }
    }
  }
}
