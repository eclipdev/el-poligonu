// CameraManager + CameraCapabilityDetector
let current = null; // { facing, stream }

export function stopCamera(video) {
  if (current) { current.stream.getTracks().forEach(t => t.stop()); current = null; }
  if (video) video.srcObject = null;
}

export async function openCamera(video, facing = 'environment') {
  if (current && current.facing === facing && video.srcObject === current.stream) return current.stream;
  stopCamera(video);
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Bu tarayıcı kameraya erişemiyor (https gerekli)');
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  current = { facing, stream };
  video.srcObject = stream; await video.play();
  return stream;
}

export function cameraError(e) {
  const n = e && e.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'Kamera izni verilmedi. Tarayıcı ayarlarından izin verip yeniden dene ya da fare ile oyna.';
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'Bu cihazda istenen kamera bulunamadı. Ayarlardan diğer kamerayı seç.';
  if (n === 'NotReadableError') return 'Kamera başka bir uygulama ya da sekme tarafından kullanılıyor.';
  return 'Kamera açılamadı: ' + ((e && e.message) || e);
}

// Ön ve arka kamera aynı anda açılabiliyor mu? Çoğu cihazda hayır; varsayım yapmadan dener.
export async function detectCapabilities() {
  const out = { cameras: 0, front: false, back: false, concurrent: false, error: null };
  try {
    const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
    out.cameras = devs.length;
    const streams = [];
    try {
      streams.push(await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: 'user' } } })); out.front = true;
    } catch {}
    try {
      streams.push(await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: 'environment' } } })); out.back = true;
    } catch {}
    out.concurrent = out.front && out.back && streams.length === 2 && streams.every(s => s.getVideoTracks()[0]?.readyState === 'live');
    streams.forEach(s => s.getTracks().forEach(t => t.stop()));
    if (!out.front && !out.back && out.cameras) { // masaüstü: tek web kamerası
      const s = await navigator.mediaDevices.getUserMedia({ video: true }); s.getTracks().forEach(t => t.stop()); out.front = true;
    }
  } catch (e) { out.error = cameraError(e); }
  return out;
}
