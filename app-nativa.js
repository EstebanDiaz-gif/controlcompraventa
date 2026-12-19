// Aviso de actualización de las apps de Pekeron (Android y Windows). En el navegador no hace nada.
// - Android: la app dice su versión en el user agent ("PekeronApp/N"); la última está en el nombre de la release
//   "apps" de GitHub ("… versión N"). Si hay una nueva, el botón baja la APK y Android pregunta si instalarla.
// - Windows: la app se actualiza sola (la baja en segundo plano y la instala al cerrarse); acá solo se ofrece
//   reiniciar para tenerla ya.
const REPO = 'EstebanDiaz-gif/controlcompraventa';
const APK = 'https://github.com/' + REPO + '/releases/download/apps/Pekeron-Android.apk';
const CACHE = 'pk_appver', NO = 'pk_appver_no';

export function versionAndroid(ua) { const m = /PekeronApp\/(\d+)/.exec(ua || ''); return m ? +m[1] : 0; }
export function versionDeRelease(nombre) { const m = /versi[oó]n\s+(\d+)/i.exec(nombre || ''); return m ? +m[1] : 0; }

function aviso(texto, boton, alTocar) {
  if (document.getElementById('pkupd')) return;
  const d = document.createElement('div'); d.id = 'pkupd';
  d.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(86px + env(safe-area-inset-bottom,0px));z-index:94;max-width:460px;margin:0 auto;background:#1D3FAF;color:#fff;border-radius:16px;padding:12px 14px;display:flex;gap:10px;align-items:center;box-shadow:0 8px 24px rgba(0,0,0,.25);font-size:14px';
  d.innerHTML = '<div style="flex:1;line-height:1.3">' + texto + '</div>' +
    '<button type="button" data-u="si" style="border:0;border-radius:10px;background:#fff;color:#1D3FAF;font:inherit;font-weight:800;padding:9px 12px;cursor:pointer">' + boton + '</button>' +
    '<button type="button" data-u="no" aria-label="Después" style="border:0;background:transparent;color:#fff;font-size:20px;line-height:1;padding:4px;cursor:pointer;opacity:.8">×</button>';
  document.body.appendChild(d);
  d.addEventListener('click', (e) => { const b = e.target.closest('[data-u]'); if (!b) return; d.remove(); if (b.dataset.u === 'si') alTocar(); else alTocar(true); });
}

async function ultimaAndroid() {
  try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (c && Date.now() - c.t < 6 * 3600e3) return c.v; } catch (e) { /* sin caché */ }
  const r = await fetch('https://api.github.com/repos/' + REPO + '/releases/tags/apps', { headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) return 0;
  const v = versionDeRelease((await r.json()).name);
  try { localStorage.setItem(CACHE, JSON.stringify({ t: Date.now(), v })); } catch (e) { /* nada */ }
  return v;
}

export function revisarActualizacion() {
  if (typeof window === 'undefined') return;
  const W = window.pekeronNativo;
  if (W && W.tipo === 'windows' && W.version) {
    const ofrecer = () => aviso('<b>Hay una actualización de la app.</b> Se instala sola al cerrar Pekeron, o ahora mismo:', 'Reiniciar', (no) => { if (!no) W.reiniciar(); });
    W.version().then((r) => { if (r && r.lista) ofrecer(); }).catch(() => {});
    if (W.alActualizar) W.alActualizar(ofrecer);
    return;
  }
  const mia = versionAndroid(navigator.userAgent);
  if (!mia) return;
  ultimaAndroid().then((ult) => {
    if (!(ult > mia)) return;
    let no = 0; try { no = +localStorage.getItem(NO) || 0; } catch (e) { /* nada */ }
    if (no === ult) return; // ya dijo "después" a esta versión
    aviso('<b>Hay una actualización de la app.</b> Se baja y Android te pregunta si instalarla (no se pierde nada).', 'Actualizar', (despues) => {
      if (despues) { try { localStorage.setItem(NO, String(ult)); } catch (e) { /* nada */ } return; }
      location.href = APK;
    });
  }).catch(() => {});
}
