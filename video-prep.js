// Prepara un video para las historias del catálogo, en el navegador (sin subir el original):
// - Usa hasta los primeros 30 segundos.
// - Lo achica a calidad celular (lado largo ≤ 1280, corto ≤ 720) y ~1,5 Mbps, así pesa 3 a 6 MB.
// - Saca una portada (JPG chiquito) para el círculo y la lista.
// Si ya es un MP4 liviano y corto, lo sube tal cual (más rápido y sin perder calidad).

export const MAX_SEG = 30, MAX_BYTES = 15 * 1024 * 1024;
const CANDIDATOS = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

// Tamaño de salida: mantiene la proporción, lado largo ≤ 1280 y corto ≤ 720, en números pares.
export function medidas(w, h) {
  if (!(w > 0) || !(h > 0)) return { w: 720, h: 1280 };
  const k = Math.min(1, 1280 / Math.max(w, h), 720 / Math.min(w, h));
  const par = (n) => Math.max(2, Math.round(n * k / 2) * 2);
  return { w: par(w), h: par(h) };
}
export function formato(soporta) {
  for (const t of CANDIDATOS) { try { if (soporta(t)) return t; } catch (e) { /* sigue */ } }
  return '';
}

const espera = (el, ev, ms) => new Promise((ok, ko) => {
  let t = 0; const fin = (f) => (x) => { clearTimeout(t); el.removeEventListener(ev, a); el.removeEventListener('error', b); f(x); };
  const a = fin(ok), b = fin(() => ko(new Error('No pude leer ese video. Probá con otro.')));
  el.addEventListener(ev, a); el.addEventListener('error', b); t = setTimeout(() => b(), ms || 15000);
});
async function ir(v, s) { if (Math.abs(v.currentTime - s) < 0.01 && v.readyState >= 2) return; v.currentTime = s; await espera(v, 'seeked'); }
function portada(v, lado) {
  const m = medidas(v.videoWidth, v.videoHeight), k = Math.min(1, lado / Math.max(m.w, m.h));
  const c = document.createElement('canvas'); c.width = Math.round(m.w * k); c.height = Math.round(m.h * k);
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob((b) => ok(b), 'image/jpeg', 0.72));
}

export async function prepararVideo(file, prog) {
  prog = prog || (() => {});
  if (!file || !/^video\//.test(file.type || 'video/')) throw new Error('Elegí un archivo de video.');
  const url = URL.createObjectURL(file), v = document.createElement('video');
  v.src = url; v.playsInline = true; v.setAttribute('playsinline', ''); v.muted = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
  v.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0'; document.body.appendChild(v);
  try {
    await espera(v, 'loadedmetadata');
    if (!(v.videoWidth > 0)) await espera(v, 'loadeddata');
    const total = isFinite(v.duration) ? v.duration : MAX_SEG, dur = Math.min(MAX_SEG, total);
    if (!(dur > 0.4)) throw new Error('El video está vacío o es muy corto.');
    await ir(v, Math.min(0.6, dur / 3));
    const poster = await portada(v, 400);
    const chico = Math.max(v.videoWidth, v.videoHeight) <= 1280;
    if (file.type === 'video/mp4' && file.size <= 8 * 1024 * 1024 && total <= MAX_SEG + 0.5 && chico) return { blob: file, type: 'video/mp4', dur: Math.round(total), poster, w: v.videoWidth, h: v.videoHeight };
    const out = await recodificar(v, dur, prog);
    if (out.blob.size > MAX_BYTES) throw new Error('El video quedó muy pesado. Probá con uno más corto.');
    return Object.assign(out, { dur: Math.round(dur), poster });
  } finally { try { v.pause(); } catch (e) { /* nada */ } v.remove(); URL.revokeObjectURL(url); }
}

async function recodificar(v, dur, prog) {
  if (typeof MediaRecorder === 'undefined') throw new Error('Este navegador no puede preparar videos. Probá desde Chrome o Safari actualizados.');
  const mime = formato((t) => MediaRecorder.isTypeSupported(t));
  if (!mime) throw new Error('Este navegador no puede preparar videos. Probá desde Chrome o Safari actualizados.');
  const m = medidas(v.videoWidth, v.videoHeight), c = document.createElement('canvas'); c.width = m.w; c.height = m.h;
  const ctx = c.getContext('2d'), stream = c.captureStream(30);
  // Sonido: pasa por WebAudio a la grabación (no se escucha mientras se prepara). Si el navegador no deja, sale sin sonido.
  let ac = null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      ac = new AC(); const src = ac.createMediaElementSource(v), dst = ac.createMediaStreamDestination(); src.connect(dst);
      const tr = dst.stream.getAudioTracks()[0]; if (tr) stream.addTrack(tr);
      v.muted = false; await ac.resume();
    }
  } catch (e) { v.muted = true; }
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1500000, audioBitsPerSecond: 96000 });
  const partes = []; rec.ondataavailable = (e) => { if (e.data && e.data.size) partes.push(e.data); };
  const listo = new Promise((ok) => { rec.onstop = ok; });
  await ir(v, 0);
  try { await v.play(); } catch (e) { v.muted = true; await v.play(); }
  rec.start(1000);
  await new Promise((ok) => {
    let fin = false;
    const cuadro = () => {
      if (fin) return;
      ctx.drawImage(v, 0, 0, m.w, m.h); prog(Math.min(1, v.currentTime / dur));
      if (v.ended || v.currentTime >= dur) { fin = true; ok(); return; }
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(cuadro); else requestAnimationFrame(cuadro);
    };
    v.addEventListener('ended', () => { if (!fin) { fin = true; ok(); } }, { once: true });
    cuadro();
  });
  v.pause(); rec.stop(); await listo;
  stream.getTracks().forEach((t) => t.stop()); if (ac) ac.close().catch(() => {});
  const type = mime.split(';')[0];
  return { blob: new Blob(partes, { type }), type, w: m.w, h: m.h };
}
