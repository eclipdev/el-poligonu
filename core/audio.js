// AudioManager: bütün sesler sentez, dosya yok.
let ac, verb, noise, master;
export let volume = 1;
export function setVolume(v) { volume = v; if (master) master.gain.value = v; }
export function audio() {
  if (ac) { ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = volume; master.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * .5, ac.sampleRate); const n = noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    verb = ac.createConvolver(); const ir = ac.createBuffer(2, ac.sampleRate * 1.3, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4); }
    verb.buffer = ir; const vg = ac.createGain(); vg.gain.value = .35; verb.connect(vg).connect(master);
  } catch {}
}
function burst({ t = 0, dur = .2, type = 'lowpass', f0 = 3000, f1 = 300, vol = .8, rev = .4 }) {
  if (!ac) return; const at = ac.currentTime + t;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; f.type = type; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + dur);
  g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.001, at + dur);
  s.connect(f).connect(g); g.connect(master); if (rev) { const r = ac.createGain(); r.gain.value = rev; g.connect(r).connect(verb); }
  s.start(at); s.stop(at + dur + .05);
}
function tone(freq, dur, vol, t = 0, type = 'sine', slide) {
  if (!ac) return; const at = ac.currentTime + t, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, at); if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + dur);
  g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.0008, at + dur);
  o.connect(g).connect(master); o.start(at); o.stop(at + dur + .05);
}
export const sound = {
  shot() { burst({ dur: .03, type: 'highpass', f0: 2500, f1: 1800, vol: 1, rev: .2 }); burst({ dur: .32, f0: 4200, f1: 180, vol: .9, rev: .9 }); tone(110, .12, .9, 0, 'sine', 45); },
  steel(d, base) { const t = d / 343; [1, 2.76, 5.4, 8.93].forEach((m, i) => tone(base * m, 1.4 / (i + 1), .22 / (i + 1), t)); },
  paper(d) { burst({ t: d / 343, dur: .05, type: 'bandpass', f0: 900, f1: 600, vol: .25, rev: 0 }); },
  click() { burst({ dur: .02, type: 'highpass', f0: 3000, f1: 2500, vol: .5, rev: 0 }); },
  mag(out) { burst({ dur: .06, type: 'bandpass', f0: out ? 1200 : 1800, f1: 900, vol: .6, rev: 0 }); burst({ t: .04, dur: .05, type: 'bandpass', f0: 2600, f1: 1500, vol: .35, rev: 0 }); },
  slide() { burst({ dur: .07, type: 'bandpass', f0: 2200, f1: 900, vol: .7, rev: .1 }); burst({ t: .06, dur: .05, type: 'highpass', f0: 3500, f1: 3000, vol: .4, rev: 0 }); },
  beep() { tone(2900, .32, .35, 0, 'square'); },
  ping() { tone(1320, .08, .25, 0, 'triangle'); },
  pop() { burst({ dur: .05, type: 'bandpass', f0: 700, f1: 400, vol: .4, rev: 0 }); },
};
