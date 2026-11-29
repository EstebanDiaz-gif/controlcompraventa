// Sorteo (semanal, mensual o de una sola vez): tarjeta en Clientes (configurar, sortear, fotos de ganadores) y números para las compras de la caja.
// Los datos y las reglas del sorteo están en sorteo.js (los comparte con el servidor y el catálogo).
import { doc, getDoc, getDocs, setDoc, onSnapshot, collection, query, where, runTransaction } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { cfgSorteo, semBase, semSiguiente, semAnterior, cuandoTxt, frecTxt, tituloSorteo, reglaTxt, basesPorDefecto, fmtNum, sortear, DIAS, numerosPara } from './sorteo.js';
import { qrCanvas } from './qr.js';
import { telKey } from './clientes.js';

// Achica una foto a `lado` px (JPEG) y devuelve un data URL que no pase de `max` caracteres.
export function fotoChica(file, lado, max) {
  return new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        let l = lado;
        for (let i = 0; i < 6; i++) {
          const k = Math.min(1, l / Math.max(im.width, im.height)), c = document.createElement('canvas');
          c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          const u = c.toDataURL('image/jpeg', i < 3 ? 0.78 : 0.65);
          if (u.length <= max) { ok(u); return; }
          l = Math.round(l * 0.8);
        }
        no(new Error('La foto es muy pesada.'));
      };
      im.onerror = () => no(new Error('No se pudo leer la foto.'));
      im.src = r.result;
    };
    r.onerror = () => no(new Error('No se pudo leer la foto.'));
    r.readAsDataURL(file);
  });
}
// "Ana Pérez" → "Ana P." (para mostrar al ganador en el catálogo sin el apellido completo)
export const nombreCorto = (n) => { const p = String(n || '').trim().split(/\s+/); return p[0] ? p[0] + (p[1] ? ' ' + p[1][0].toUpperCase() + '.' : '') : 'Cliente'; };

// Números para una compra hecha en la caja con el cliente elegido (teléfono). Devuelve los números ('0347') o [].
export async function numerosCaja(db, sid, cfgRaw, tot, quien) {
  const cfg = cfgSorteo(cfgRaw), n = numerosPara(cfg, tot), k = telKey(quien && quien.tel);
  if (!n || !k) return [];
  let sem = semBase(cfg, Date.now()); if (!sem) return [];
  return runTransaction(db, async (tr) => {
    let R = doc(db, 'stores', sid, 'sorteo', sem), d = await tr.get(R);
    if (d.exists() && d.data().gan) { sem = semSiguiente(cfg, sem); if (!sem) return []; R = doc(db, 'stores', sid, 'sorteo', sem); d = await tr.get(R); }
    const c0 = d.exists() ? (+d.data().c || 0) : 0, at = Date.now(), out = [];
    tr.set(R, { c: c0 + n, sem }, { merge: true });
    for (let i = 1; i <= n; i++) { const num = c0 + i; out.push(num); tr.set(doc(db, 'stores', sid, 'snum', sem + '-' + num), { sem, num, k, n: String(quien.n || '').slice(0, 60), at, src: 'caja' }); }
    return out.map(fmtNum);
  });
}

// X: db, $, esc, money, sid(), tienda(), isAdm(), fail(e), wa(tel), user()
export function createSorteo(X) {
  const { esc } = X;
  let cfg = null, unC = null, unS = null, unP = null, sidOn = '', semOn = '', semDoc = null, pendDoc = null, alCambiar = () => {};
  function start(cb) {
    alCambiar = cb || alCambiar;
    const sid = X.sid(); if (unC && sidOn === sid) return; stop(); sidOn = sid; cfg = null;
    unC = onSnapshot(doc(X.db, 'stores', sid, 'public', 'sorteo'), (sn) => { cfg = cfgSorteo(sn.exists() ? sn.data() : {}); cfg._raw = sn.exists() ? sn.data() : {}; escucharSem(); alCambiar(); }, () => { cfg = cfgSorteo({}); alCambiar(); });
  }
  // Se escuchan el próximo sorteo y el anterior (por si quedó sin hacer: sus números esperan a que se sortee).
  const semAhora = () => (cfg && cfg.on ? semBase(cfg, Date.now()) : null);
  const semPrev = () => (cfg && cfg.on ? semAnterior(cfg, semAhora()) : null);
  function escucharSem() {
    if (!cfg || !cfg.on) return;
    const sem = semAhora(), prev = semPrev(), key = sem + '|' + prev; if ((unS || unP) && semOn === key) return;
    if (unS) { unS(); unS = null; } if (unP) { unP(); unP = null; } semOn = key; semDoc = sem ? null : {}; pendDoc = null;
    if (sem) unS = onSnapshot(doc(X.db, 'stores', X.sid(), 'sorteo', sem), (sn) => { semDoc = sn.exists() ? sn.data() : {}; alCambiar(); }, () => { semDoc = {}; });
    if (prev) unP = onSnapshot(doc(X.db, 'stores', X.sid(), 'sorteo', prev), (sn) => { pendDoc = sn.exists() ? sn.data() : null; alCambiar(); }, () => { pendDoc = null; });
  }
  function stop() { if (unC) { unC(); unC = null; } if (unS) { unS(); unS = null; } if (unP) { unP(); unP = null; } semOn = ''; }
  // Sorteo que quedó sin hacer (pasó la hora, tiene números y no tiene ganador).
  const pendiente = () => !!(pendDoc && (+pendDoc.c || 0) > 0 && !pendDoc.gan);
  // Para la caja: la config si hoy las compras dan números (activado y con un sorteo por delante).
  const cfgAhora = () => { if (!cfg || !cfg.on) return cfg; escucharSem(); const fin = !semAhora() || (cfg.frec === 'una' && semDoc && semDoc.gan); return fin ? Object.assign({}, cfg, { on: false }) : cfg; };
  const linkGratis = () => 'https://pekeronapp.com/cliente.html?s=' + encodeURIComponent(X.sid()) + '&g=1';

  function card() {
    const tit = cfg ? tituloSorteo(cfg) : 'Sorteo', cab = (btn) => '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font-size:17px">🍀 ' + tit + '</b><button type="button" class="x" data-so="cfg" style="font-size:14px;font-weight:800;text-decoration:underline;color:var(--sell)">' + btn + '</button></div>';
    if (!cfg) return '<div class="card"><b style="font-size:17px">🍀 Sorteo</b><div class="k" style="margin-top:4px">Cargando…</div></div>';
    if (!cfg.on) return '<div class="card">' + cab('Armar el sorteo') +
      '<div class="k" style="margin-top:4px">Cada compra le da al cliente un número y sorteás un premio: todas las semanas, una vez por mes o una sola vez en la fecha que elijas. Los clientes escanean el QR al pagar y reciben su número solos. Hace que vuelvan y te arma la lista de clientes.</div></div>';
    escucharSem();
    const sem = semAhora(), c = sem && semDoc ? (+semDoc.c || 0) : null, ya = sem && semDoc && semDoc.gan, pend = pendiente(), prev = semPrev();
    const fin = !sem || (cfg.frec === 'una' && ya); // el de una sola vez ya pasó
    let est;
    if (pend) est = '<div class="bn warn" style="margin:10px 0 0">⏰ Falta hacer el sorteo ' + esc(cuandoTxt(cfg, prev)) + ': tiene <b>' + (+pendDoc.c) + '</b> ' + (+pendDoc.c === 1 ? 'número' : 'números') + ' esperando. Tocá <b>Sortear</b>.</div>';
    else est = '';
    const linea = ya ? 'Ya se sorteó: ganó el <b>' + fmtNum(semDoc.gan) + '</b> (' + esc(semDoc.gn || '') + ')'
      : fin ? (pendDoc && pendDoc.gan ? 'Terminó: ganó el <b>' + fmtNum(pendDoc.gan) + '</b> (' + esc(pendDoc.gn || '') + ')' : 'Este sorteo ya terminó.')
      : 'Sorteo ' + cuandoTxt(cfg, sem);
    return '<div class="card" style="border:2px solid #16A34A">' + cab(fin && !pend ? 'Armar otro' : 'Cambiar') +
      '<div style="display:flex;gap:12px;align-items:center;margin-top:10px">' + (cfg.foto ? '<img src="' + cfg.foto + '" alt="" style="width:64px;height:64px;border-radius:14px;object-fit:cover;flex:none">' : '') +
      '<div style="min-width:0"><b style="font-size:16px">' + esc(cfg.premio || 'Premio') + '</b><div class="k" style="margin-top:2px">' + linea + '</div>' +
      '<div class="k" style="margin-top:2px">' + esc(frecTxt(cfg)) + '</div>' +
      (fin ? '' : '<div class="k" style="margin-top:2px">' + (c === null ? '' : '<b>' + c + '</b> ' + (c === 1 ? 'número' : 'números') + ' en juego · ') + esc(reglaTxt(cfg)) + '</div>') + '</div></div>' + est +
      ((pend || !fin || ya) ? '<button type="button" class="go" data-so="sortear" style="margin-top:12px;background:#16A34A;color:#fff">🎰 ' + (pend ? 'Sortear el ' + esc(prev.split('-').reverse().slice(0, 2).map(Number).join('/')) : ya ? 'Ver el resultado' : 'Sortear') + '</button>' : '') +
      '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">' + (cfg.gratis && !fin ? '<button type="button" class="go alt" data-so="qrg" style="margin:0;flex:1">📄 QR del número gratis</button>' : '') +
      '<button type="button" class="go alt" data-so="gan" style="margin:0;flex:1">🏅 Ganadores y fotos</button></div>' +
      (!fin && X.pubCq && !X.pubCq() ? '<div class="bn warn" style="margin:10px 0 0">Para que los clientes reciban sus números solos, activá arriba "Que el cliente sume sus compras con un QR".</div>' : '') + '</div>';
  }
  function dlg(html, ancho) {
    const o = document.createElement('div');
    o.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:60;display:flex;align-items:flex-start;justify-content:center;padding:14px;overflow:auto';
    o.innerHTML = '<div style="background:var(--card);color:var(--ink);border-radius:22px;padding:20px;max-width:' + (ancho || 480) + 'px;width:100%;margin:auto">' + html + '</div>';
    document.body.appendChild(o);
    o.addEventListener('click', (e) => { if (e.target === o || (e.target.dataset && e.target.dataset.cerrar)) o.remove(); });
    return o;
  }
  function cfgDlg() {
    const c = cfg || cfgSorteo({}), raw = (cfg && cfg._raw) || {};
    // Si no tocan las bases, se guardan vacías y se arman solas con el premio y la fecha (también al mostrarlas).
    let basesMias = !!c.bases;
    let foto = c.foto;
    const hoy = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
    const o = dlg('<b style="font-size:19px">🍀 Sorteo para tus clientes</b>' +
      '<label style="display:flex;align-items:center;gap:10px;margin-top:14px;font-weight:700"><input type="checkbox" id="so_on"' + (c.on || !raw.premio ? ' checked' : '') + ' style="width:22px;height:22px;margin:0"> Sorteo activado</label>' +
      '<label>¿Qué se sortea?</label><input id="so_p" maxlength="120" placeholder="Ej: Un combo de $20.000 en productos" value="' + esc(c.premio) + '">' +
      '<div style="display:flex;gap:10px;align-items:center;margin-top:10px"><div id="so_fv" style="width:64px;height:64px;border-radius:14px;background:var(--bg);flex:none;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:24px">' + (foto ? '<img src="' + foto + '" alt="" style="width:100%;height:100%;object-fit:cover">' : '🎁') + '</div>' +
      '<label class="go alt" style="margin:0;flex:1;text-align:center;cursor:pointer">📷 ' + (foto ? 'Cambiar la foto del premio' : 'Agregar foto del premio') + '<input type="file" id="so_f" accept="image/*" hidden></label></div>' +
      '<label>¿Cada cuánto se sortea?</label><div class="clseg" id="so_fq" style="margin-top:0">' + [['sem', 'Cada semana'], ['mes', 'Cada mes'], ['una', 'Una sola vez']].map((x) => '<button type="button" data-fq="' + x[0] + '"' + (c.frec === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>').join('') + '</div>' +
      '<div class="row"><div id="so_w1"><label>Día</label><select id="so_d">' + DIAS.map((d, i) => '<option value="' + i + '"' + (i === c.dia ? ' selected' : '') + '>Los ' + d + (i === 0 || i === 6 ? 's' : '') + '</option>').join('') + '</select></div>' +
      '<div id="so_w2"><label>Día del mes</label><select id="so_dm"><option value="0"' + (c.dm === 0 ? ' selected' : '') + '>El último día del mes</option>' + Array.from({ length: 28 }, (_, i) => '<option value="' + (i + 1) + '"' + (c.dm === i + 1 ? ' selected' : '') + '>El día ' + (i + 1) + '</option>').join('') + '</select></div>' +
      '<div id="so_w3"><label>Fecha</label><input id="so_fe" type="date" min="' + hoy + '" value="' + (c.fecha && c.fecha >= hoy ? c.fecha : '') + '"></div>' +
      '<div><label>Hora</label><input id="so_h" type="time" value="' + c.hora + '"></div></div>' +
      '<div class="k" id="so_fk" style="margin-top:6px"></div>' +
      '<label>¿Cómo se ganan números?</label>' +
      [['compra', 'Uno por compra', 'Da igual si compra $1 o $100.000'], ['min', 'Uno por compra desde un monto', 'Por ejemplo, compras desde $3.000'], ['cada', 'Más números si compra más', 'Por ejemplo, uno cada $3.000']].map((r) =>
        '<label style="display:flex;gap:10px;align-items:flex-start;margin-top:8px;font-weight:700;border:1.5px solid var(--line);border-radius:14px;padding:10px 12px"><input type="radio" name="so_r" value="' + r[0] + '"' + (c.regla === r[0] ? ' checked' : '') + ' style="width:20px;height:20px;margin:2px 0 0"><span>' + r[1] + '<small style="display:block;font-weight:500;color:var(--mut)">' + r[2] + '</small></span></label>').join('') +
      '<div id="so_mw"><label>Monto ($)</label><input id="so_m" type="number" inputmode="numeric" min="1" value="' + (c.monto || '') + '" placeholder="Ej: 3000"></div>' +
      '<label style="display:flex;align-items:flex-start;gap:10px;margin-top:14px;font-weight:700"><input type="checkbox" id="so_g"' + (c.gratis ? ' checked' : '') + ' style="width:22px;height:22px;margin:0"> <span>Número gratis sin compra<small style="display:block;font-weight:500;color:var(--mut)">Uno por persona por sorteo, con un QR para el mostrador. Así el sorteo es "sin obligación de compra", como pide la ley.</small></span></label>' +
      '<label>Bases del sorteo (las ven los clientes)</label><textarea id="so_b" rows="8" maxlength="3000" style="width:100%;font:inherit;font-size:14px;line-height:1.4;border-radius:14px;padding:10px 12px;box-sizing:border-box">' + esc(c.bases || basesPorDefecto(c, X.tienda())) + '</textarea>' +
      '<div class="k" style="margin-top:6px">Te recomendamos consultar las bases con tu contador o abogado. En algunas provincias hay que avisarle a la lotería.</div>' +
      '<div class="k" id="so_er" style="color:#B42318;margin-top:6px"></div><button class="go" id="so_ok">Guardar</button><button class="x" data-cerrar="1" style="display:block;margin:12px auto 0;font-size:14px;text-decoration:underline">Cancelar</button>');
    const $q = (s) => o.querySelector(s), er = (m) => { $q('#so_er').textContent = m || ''; };
    const regla = () => (o.querySelector('input[name="so_r"]:checked') || {}).value || 'compra';
    const ver = () => { $q('#so_mw').style.display = regla() === 'compra' ? 'none' : ''; };
    o.querySelectorAll('input[name="so_r"]').forEach((r) => { r.onchange = ver; }); ver();
    let frec = c.frec;
    const fq = () => {
      o.querySelectorAll('[data-fq]').forEach((b) => b.classList.toggle('on', b.dataset.fq === frec));
      $q('#so_w1').style.display = frec === 'sem' ? '' : 'none'; $q('#so_w2').style.display = frec === 'mes' ? '' : 'none'; $q('#so_w3').style.display = frec === 'una' ? '' : 'none';
      const t = cfgSorteo({ frec, dia: +$q('#so_d').value, dm: +$q('#so_dm').value, fecha: $q('#so_fe').value, hora: $q('#so_h').value || '20:00' }), sb = semBase(t, Date.now());
      $q('#so_fk').innerHTML = frec === 'una' && !$q('#so_fe').value ? 'Elegí la fecha del sorteo.' : sb ? '📅 El primero: <b>' + esc(cuandoTxt(t, sb)) + '</b>' : 'Esa fecha ya pasó.';
      if (!basesMias) { t.premio = $q('#so_p').value.trim(); $q('#so_b').value = basesPorDefecto(t, X.tienda()); }
    };
    $q('#so_b').oninput = () => { basesMias = true; };
    $q('#so_p').addEventListener('input', () => fq());
    $q('#so_fq').onclick = (e) => { const b = e.target.closest('[data-fq]'); if (b) { frec = b.dataset.fq; fq(); } };
    ['#so_d', '#so_dm', '#so_fe', '#so_h'].forEach((x) => { $q(x).onchange = fq; $q(x).oninput = fq; }); fq();
    $q('#so_f').onchange = (e) => { const f = e.target.files && e.target.files[0]; if (!f) return; er('Achicando la foto…'); fotoChica(f, 700, 140000).then((u) => { foto = u; $q('#so_fv').innerHTML = '<img src="' + u + '" alt="" style="width:100%;height:100%;object-fit:cover">'; er(''); }).catch((x) => er(x.message)); };
    $q('#so_ok').onclick = () => {
      const premio = $q('#so_p').value.trim(), r = regla(), monto = Math.round(+$q('#so_m').value || 0), on = $q('#so_on').checked;
      if (on && premio.length < 3) { er('Escribí qué se sortea.'); return; }
      if (r !== 'compra' && !(monto > 0)) { er('Escribí el monto.'); return; }
      const fe = $q('#so_fe').value;
      if (on && frec === 'una' && (!fe || !semBase(cfgSorteo({ frec, fecha: fe, hora: $q('#so_h').value || '20:00' }), Date.now()))) { er('Elegí una fecha que todavía no pasó.'); return; }
      const d = { on, premio, foto: foto || '', frec, dm: +$q('#so_dm').value, fecha: frec === 'una' ? fe : '', dia: +$q('#so_d').value, hora: $q('#so_h').value || '20:00', regla: r, monto: r === 'compra' ? 0 : monto, gratis: $q('#so_g').checked, bases: basesMias ? $q('#so_b').value.trim() : '' };
      $q('#so_ok').disabled = true;
      setDoc(doc(X.db, 'stores', X.sid(), 'public', 'sorteo'), d, { merge: true }).then(() => o.remove()).catch((e) => { $q('#so_ok').disabled = false; X.fail(e); });
    };
  }
  function qrGratisDlg() {
    let img = ''; try { img = qrCanvas(linkGratis(), 600, 2).toDataURL(); } catch (e) { /* */ }
    const o = dlg('<div style="text-align:center"><b style="font-size:19px">📄 Número gratis para el sorteo</b><div class="k" style="margin:4px 0 12px">Imprimilo y pegalo en el mostrador: quien quiera participar sin comprar lo escanea y recibe un número (uno por persona por sorteo).</div>' +
      (img ? '<img src="' + img + '" alt="QR del número gratis" style="width:260px;height:260px;border-radius:14px;background:#fff;padding:8px">' : '') +
      '<div class="k" style="margin-top:8px;word-break:break-all">' + esc(linkGratis()) + '</div><button class="go" id="sq_pr">🖨️ Imprimir el cartel</button><button class="x" data-cerrar="1" style="display:block;margin:12px auto 0;font-size:14px;text-decoration:underline">Cerrar</button></div>');
    o.querySelector('#sq_pr').onclick = () => {
      const w = window.open('', '_blank'); if (!w) return;
      w.document.write('<html><head><meta charset="utf-8"><title>Sorteo</title><style>body{font-family:Arial,sans-serif;text-align:center;padding:30px}h1{font-size:34px;margin:0 0 6px}h2{font-size:22px;font-weight:normal;margin:0 0 20px}img{width:340px;height:340px}p{font-size:16px}</style></head><body>' +
        '<h1>🍀 ' + esc(tituloSorteo(cfg)) + ' de ' + esc(X.tienda() || '') + '</h1><h2>Se sortea: <b>' + esc((cfg && cfg.premio) || '') + '</b><br>' + esc(cfg ? frecTxt(cfg) : '') + '</h2>' +
        '<img src="' + img + '"><p><b>Escaneá con la cámara del celu y pedí tu número gratis.</b><br>Uno por persona por sorteo. Sin obligación de compra.<br>Con cada compra sumás más números.</p></body></html>');
      w.document.close(); setTimeout(() => w.print(), 400);
    };
  }
  function ganDlg() {
    const g = (cfg && cfg.gan) || [];
    const o = dlg('<b style="font-size:19px">🏅 Ganadores</b><div class="k" style="margin-top:4px">Subí la foto del ganador con su premio: se ve en tu catálogo y le da confianza a los clientes.</div>' +
      (g.length ? g.map((x, i) => '<div class="it" style="align-items:center"><div style="display:flex;gap:10px;align-items:center"><div style="width:56px;height:56px;border-radius:12px;background:var(--bg);overflow:hidden;flex:none;display:flex;align-items:center;justify-content:center">' + (x.foto ? '<img src="' + x.foto + '" alt="" style="width:100%;height:100%;object-fit:cover">' : '📷') + '</div>' +
        '<div><b>' + esc(x.n || '') + '</b><small>' + esc(x.sem ? x.sem.split('-').reverse().slice(0, 2).join('/') : '') + ' · N° ' + fmtNum(x.num || 0) + '</small></div></div>' +
        '<label class="go alt" style="margin:0;width:auto;padding:8px 12px;font-size:14px;cursor:pointer">' + (x.foto ? 'Cambiar' : '+ Foto') + '<input type="file" accept="image/*" data-sog="' + i + '" hidden></label></div>').join('') : '<div class="empty">Todavía no hubo sorteos.</div>') +
      '<div class="k" id="sg_er" style="margin-top:6px"></div><button class="x" data-cerrar="1" style="display:block;margin:12px auto 0;font-size:14px;text-decoration:underline">Cerrar</button>');
    o.addEventListener('change', (e) => {
      const i = e.target.dataset && e.target.dataset.sog; if (i === undefined) return;
      const f = e.target.files && e.target.files[0]; if (!f) return;
      o.querySelector('#sg_er').textContent = 'Subiendo la foto…';
      fotoChica(f, 520, 70000).then((u) => {
        const l = ((cfg && cfg.gan) || []).slice(); l[+i] = Object.assign({}, l[+i], { foto: u });
        return setDoc(doc(X.db, 'stores', X.sid(), 'public', 'sorteo'), { gan: l }, { merge: true });
      }).then(() => { o.remove(); ganDlg(); }).catch((x) => { o.querySelector('#sg_er').textContent = x.message || 'No se pudo subir.'; });
    });
  }
  // Pantalla del sorteo: grande, para mostrar en la compu o en la tele (o transmitir en vivo).
  async function sortearPantalla() {
    if (!cfg || !cfg.on) return;
    // Primero el que quedó sin hacer (si hay); si no, el próximo. Si el de una sola vez ya pasó, el de su fecha.
    const sem = pendiente() || !semAhora() ? semPrev() : semAhora(), sig = cfg.frec === 'una' ? null : semSiguiente(cfg, sem);
    if (!sem) return;
    const R = doc(X.db, 'stores', X.sid(), 'sorteo', sem);
    const o = document.createElement('div');
    o.style.cssText = 'position:fixed;inset:0;z-index:90;background:#0B1A4F;color:#FFF6E9;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px;text-align:center;overflow:auto';
    document.body.appendChild(o);
    const pinta = (h) => { o.innerHTML = '<button type="button" id="sx_x" aria-label="Cerrar" style="position:absolute;top:16px;right:16px;width:48px;height:48px;border-radius:50%;border:0;background:rgba(255,255,255,.12);color:#fff;font-size:26px;cursor:pointer">×</button>' +
      '<div style="font-size:18px;font-weight:700;color:#C9CFEA">' + esc(X.tienda() || '') + ' · sorteo ' + esc(cuandoTxt(cfg, sem)) + '</div>' +
      (cfg.foto ? '<img src="' + cfg.foto + '" alt="" style="width:150px;height:150px;border-radius:24px;object-fit:cover">' : '') +
      '<div style="font-size:15px;font-weight:800;letter-spacing:3px;color:#FFD6AA">SE SORTEA</div><div style="font-size:clamp(28px,5vw,52px);font-weight:900;line-height:1.1;max-width:900px">' + esc(cfg.premio) + '</div>' + h;
      o.querySelector('#sx_x').onclick = () => { clearInterval(tm); o.remove(); }; };
    let tm = null;
    pinta('<div style="font-size:18px">Cargando los números…</div>');
    let nums = [], d = {};
    try {
      const [sn, ds] = await Promise.all([getDocs(query(collection(X.db, 'stores', X.sid(), 'snum'), where('sem', '==', sem))), getDoc(R)]);
      sn.forEach((x) => nums.push(x.data())); d = ds.exists() ? ds.data() : {};
    } catch (e) { pinta('<div class="bn warn" style="max-width:520px">' + (/permission/i.test(String(e && (e.code || e.message))) ? 'Falta publicar las reglas nuevas de Firebase para el sorteo (avisale a Pekeron App).' : 'No se pudieron cargar los números. Revisá la conexión.') + '</div>'); return; }
    nums.sort((a, b) => a.num - b.num);
    const caja = (num, color, borde, extra) => '<div style="background:#102468;border:3px solid ' + borde + ';border-radius:36px;padding:28px 40px;min-width:min(560px,90vw)"><div style="font-size:16px;font-weight:800;letter-spacing:2px;color:#C9CFEA">' + extra + '</div>' +
      '<div id="sx_n" style="font-size:clamp(90px,14vw,170px);font-weight:900;letter-spacing:8px;line-height:1;color:' + color + ';font-variant-numeric:tabular-nums">' + num + '</div></div>';
    const ganador = (g) => {
      const tel = g.k ? X.wa(g.k) : '', nom = String(g.n || '').split(' ')[0];
      const msg = '¡Hola ' + nom + '! 🎉 Ganaste el sorteo de ' + (X.tienda() || 'nuestro local') + ' con el número ' + fmtNum(g.num) + '. Se sorteó: ' + cfg.premio + '. Pasá a retirarlo con tu DNI. ¡Felicitaciones!';
      pinta(caja(fmtNum(g.num), '#FFD6AA', '#FFD6AA', 'NÚMERO GANADOR') + '<div style="font-size:34px;font-weight:900">¡Ganó ' + esc(nombreCorto(g.n)) + '!</div>' +
        '<div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center">' + (tel ? '<a href="https://wa.me/' + esc(tel) + '?text=' + encodeURIComponent(msg) + '" target="_blank" rel="noopener" style="background:#25D366;color:#0B3B1E;font-weight:900;font-size:18px;padding:16px 26px;border-radius:16px;text-decoration:none">💬 Avisarle por WhatsApp</a>' : '') +
        '<button type="button" id="sx_otra" style="border:2px solid rgba(255,246,233,.5);background:transparent;color:#FFF6E9;font:inherit;font-weight:800;font-size:16px;padding:14px 22px;border-radius:16px;cursor:pointer">Volver a sortear</button></div>' +
        '<div style="font-size:14px;color:#C9CFEA">Sorteado entre ' + nums.length + ' números.' + (sig ? ' Los números nuevos ya van al próximo sorteo (' + esc(cuandoTxt(cfg, sig)) + ').' : '') + '</div>');
      o.querySelector('#sx_otra').onclick = () => { if (confirm('¿Volver a sortear? Usalo solo si el ganador no puede retirar el premio. Queda registrado.')) girar(true); };
    };
    const girar = (otra) => {
      if (!nums.length) return;
      let k = 0; pinta(caja('····', '#FFF6E9', 'rgba(255,246,233,.2)', 'SORTEANDO…') + '<div style="font-size:16px;color:#C9CFEA">' + nums.length + ' números en juego</div>');
      const n = o.querySelector('#sx_n'), fin = Date.now() + 3200;
      tm = setInterval(() => {
        if (Date.now() < fin) { n.textContent = fmtNum(nums[Math.floor(Math.random() * nums.length)].num); k++; return; }
        clearInterval(tm);
        const g = sortear(nums), u = X.user() || {}, at = Date.now();
        const reg = { gan: g.num, gk: g.k || '', gn: g.n || '', gat: at, gby: u.uid || '', gtot: nums.length };
        if (otra) reg.ant = (d.ant || []).concat([{ num: d.gan, n: d.gn, at: d.gat }]).slice(-5);
        const l = ((cfg && cfg.gan) || []).filter((x) => x.sem !== sem); l.unshift({ sem, num: g.num, n: nombreCorto(g.n), at });
        Promise.all([setDoc(R, reg, { merge: true }), setDoc(doc(X.db, 'stores', X.sid(), 'public', 'sorteo'), { gan: l.slice(0, 8) }, { merge: true })])
          .then(() => { d = Object.assign({}, d, reg); }).catch(X.fail);
        ganador(g);
      }, 70);
    };
    if (d.gan) { ganador({ num: d.gan, n: d.gn, k: d.gk }); return; }
    if (!nums.length) { pinta('<div style="font-size:22px;font-weight:800;margin-top:10px">Todavía no hay números para este sorteo.</div><div style="color:#C9CFEA;max-width:520px">Los clientes reciben números al escanear el QR cuando pagan (o con el QR del número gratis).</div>'); return; }
    pinta(caja('????', '#FFF6E9', 'rgba(255,246,233,.2)', 'NÚMERO GANADOR') + '<div style="font-size:18px">' + nums.length + ' números en juego</div>' +
      '<button type="button" id="sx_go" style="border:0;border-radius:18px;background:#FFD6AA;color:#102468;font:inherit;font-size:24px;font-weight:900;padding:20px 48px;cursor:pointer">Sortear ahora</button>');
    o.querySelector('#sx_go').onclick = () => girar(false);
  }
  function clic(b) {
    const a = b.dataset.so;
    if (a === 'cfg') cfgDlg(); else if (a === 'qrg') qrGratisDlg(); else if (a === 'gan') ganDlg(); else if (a === 'sortear') sortearPantalla();
  }
  return { start, stop, card, clic, cfg: cfgAhora };
}
