// El algılama ve ten maskesi: ana iş parçacığını kilitlememek için burada çalışır.
// Tüm konumlar analiz pikseli cinsinden (AW x AH).
const AW = 256;
let AH = 144, lmk = null, cv, cx, mA, mAx, mB, mBx, imA, imB;
const skin = { cb: 110, cr: 150, tol: 17, learned: false };

function size(h) {
  if (cv && AH === h) return;
  AH = h;
  cv = new OffscreenCanvas(AW, AH); cx = cv.getContext('2d', { willReadFrequently: true });
  mA = new OffscreenCanvas(AW, AH); mAx = mA.getContext('2d');
  mB = new OffscreenCanvas(AW, AH); mBx = mB.getContext('2d');
  imA = mAx.createImageData(AW, AH); imB = mBx.createImageData(AW, AH);
}

async function init(cpu) {
  const base = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const vision = await import(base + '/vision_bundle.mjs');
  const files = await vision.FilesetResolver.forVisionTasks(base + '/wasm');
  const o = {
    baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', delegate: cpu ? 'CPU' : 'GPU' },
    runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: .35, minHandPresenceConfidence: .35, minTrackingConfidence: .35,
  };
  let deleg = o.baseOptions.delegate;
  try { lmk = await vision.HandLandmarker.createFromOptions(files, o); }
  catch { o.baseOptions.delegate = deleg = 'CPU'; lmk = await vision.HandLandmarker.createFromOptions(files, o); }
  return deleg;
}

const ycc = (R, G, B) => [128 - .1687 * R - .3313 * G + .5 * B, 128 + .5 * R - .4187 * G - .0813 * B];

function frame(m) {
  const { bmp, full, crop, ts, ctr, rr, beaver, up } = m;
  size(Math.round(AW * full.height / full.width));
  let lm = null;
  const t0 = performance.now();
  if (lmk) { const r = lmk.detectForVideo(bmp, ts); if (r.landmarks && r.landmarks.length) lm = r.landmarks[0].map(p => ({ x: crop.x + p.x * crop.w, y: crop.y + p.y * crop.h, z: p.z * crop.w })); }
  bmp.close();
  const det = performance.now() - t0;
  cx.drawImage(full, 0, 0, AW, AH); full.close();
  const px = cx.getImageData(0, 0, AW, AH).data;

  let ls = 0; for (let i = 0; i < px.length; i += 64) ls += px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11;
  const lum = ls / (px.length / 64) / 255;

  // ten rengini avuçtan öğren
  let center = null;
  if (lm) {
    let cb = 0, cr = 0, n = 0, cu = 0, cvv = 0;
    for (const i of [0, 5, 9, 13, 17]) {
      const u = Math.round(lm[i].x * AW), v = Math.round(lm[i].y * AH); cu += lm[i].x * AW / 5; cvv += lm[i].y * AH / 5;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const uu = u + dx, vv = v + dy; if (uu < 0 || vv < 0 || uu >= AW || vv >= AH) continue;
        const k = (vv * AW + uu) * 4, [b, r] = ycc(px[k], px[k + 1], px[k + 2]); cb += b; cr += r; n++;
      }
    }
    if (n) { const a = skin.learned ? .1 : .6; skin.cb += (cb / n - skin.cb) * a; skin.cr += (cr / n - skin.cr) * a; skin.tol = 13; skin.learned = true; }
    center = { u: cu, v: cvv };
  } else if (ctr && skin.learned) center = ctr;

  // maske: A = elin tamamı, B = kabzayı saran kısım (kunduz kuyruğunun altı)
  const A = imA.data, B = imB.data; A.fill(0); B.fill(0);
  let cnt = 0, su = 0, sv = 0;
  if (center && rr > 0) {
    const r2 = rr * rr;
    const u0 = Math.max(0, Math.floor(center.u - rr)), u1 = Math.min(AW - 1, Math.ceil(center.u + rr));
    const v0 = Math.max(0, Math.floor(center.v - rr)), v1 = Math.min(AH - 1, Math.ceil(center.v + rr));
    for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
      if ((u - center.u) ** 2 + (v - center.v) ** 2 > r2) continue;
      const k = (v * AW + u) * 4, R = px[k], G = px[k + 1], Bb = px[k + 2];
      if (.299 * R + .587 * G + .114 * Bb < 30) continue;
      const [cb, cr] = ycc(R, G, Bb);
      if (cr - cb < 16 || Math.abs(cb - skin.cb) > skin.tol || Math.abs(cr - skin.cr) > skin.tol) continue; // beyaz ve gri yüzeyler ten sayılmaz
      A[k + 3] = 255; cnt++; su += u; sv += v;
      if (beaver && (u - beaver.u) * up.x + (v - beaver.v) * up.y < 0) B[k + 3] = 255;
    }
  }
  mAx.putImageData(imA, 0, 0); mBx.putImageData(imB, 0, 0);
  const ma = mA.transferToImageBitmap(), mb = mB.transferToImageBitmap();
  postMessage({ type: 'res', lm, blob: cnt > 25 ? { u: su / cnt, v: sv / cnt, cnt } : null, lum, det, ma, mb, AW, AH }, [ma, mb]);
}

onmessage = async e => {
  const m = e.data;
  if (m.type === 'init') {
    try { postMessage({ type: 'ready', deleg: await init(m.cpu) }); }
    catch (err) { postMessage({ type: 'error', msg: String(err && err.message || err) }); }
  } else if (m.type === 'frame') {
    try { frame(m); } catch (err) { try { m.bmp.close(); m.full.close(); } catch {} postMessage({ type: 'res', lm: null, blob: null, lum: .5, det: 0, err: String(err && err.message || err) }); }
  }
};
