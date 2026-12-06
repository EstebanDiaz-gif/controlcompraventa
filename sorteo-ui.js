// Sorteo (semanal, mensual o de una sola vez): tarjeta en Clientes (configurar, sortear, fotos de ganadores) y números para las compras de la caja.
// Los datos y las reglas del sorteo están en sorteo.js (los comparte con el servidor y el catálogo).
import { doc, getDoc, getDocs, setDoc, deleteDoc, onSnapshot, collection, query, where, runTransaction } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { cfgSorteo, semBase, semSiguiente, semAnterior, cuandoTxt, frecTxt, tituloSorteo, reglaTxt, basesPorDefecto, fmtNum, sortear, DIAS, numerosPara, bolillero, premioActual } from './sorteo.js';
import { pintarVivo } from './sorteo-vivo.js';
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
    if (d.exists() && (d.data().gan || d.data().ini)) { sem = semSiguiente(cfg, sem); if (!sem) return []; R = doc(db, 'stores', sid, 'sorteo', sem); d = await tr.get(R); }
    const c0 = d.exists() ? (+d.data().c || 0) : 0, at = Date.now(), out = [];
    tr.set(R, { c: c0 + n, sem }, { merge: true });
    for (let i = 1; i <= n; i++) { const num = c0 + i; out.push(num); tr.set(doc(db, 'stores', sid, 'snum', sem + '-' + num), { sem, num, k, n: String(quien.n || '').slice(0, 60), at, src: 'caja' }); }
    return out.map(fmtNum);
  });
}

// X: db, $, esc, money, sid(), tienda(), isAdm(), fail(e), wa(tel), user()
export function createSorteo(X) {
  const { esc } = X;
  let cfg = null, unC = null, unS = null, unP = null, unV = null, sidOn = '', semOn = '', semDoc = null, pendDoc = null, alCambiar = () => {};
  // Pantalla vinculada: si el sorteo se maneja desde otro aparato (el celu), esta (la compu) lo muestra sola.
  let controlando = false, visor = null, visorFotos = null, visorNo = '';
  function start(cb) {
    alCambiar = cb || alCambiar;
    const sid = X.sid(); if (unC && sidOn === sid) return; stop(); sidOn = sid; cfg = null;
    unC = onSnapshot(doc(X.db, 'stores', sid, 'public', 'sorteo'), (sn) => { cfg = cfgSorteo(sn.exists() ? sn.data() : {}); cfg._raw = sn.exists() ? sn.data() : {}; escucharSem(); alCambiar(); }, () => { cfg = cfgSorteo({}); alCambiar(); });
    unV = onSnapshot(doc(X.db, 'stores', sid, 'public', 'vivo'), (sn) => verVivo(sn.exists() ? sn.data() : null), () => {});
  }
  function cerrarVisor() { if (!visor) return; clearInterval(visor._gira); visor.remove(); visor = null; try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) { /* */ } }
  // Se abre sola cuando otro aparato empieza a sortear y se va actualizando. Si la cerrás, no vuelve hasta el próximo sorteo.
  // Al terminar queda el resultado en pantalla hasta que la cierres.
  function verVivo(V) {
    if (controlando) return;
    if (!V || !V.at) { cerrarVisor(); return; }
    if (V.fin) { if (visor) pintaVisor(V); return; }
    if (Date.now() - V.at > 6 * 3600000) { cerrarVisor(); return; }
    if (!visor && visorNo === V.sem) return;
    if (!visor) {
      visor = document.createElement('div'); document.body.appendChild(visor);
      if (!visorFotos) getDoc(doc(X.db, 'stores', X.sid(), 'public', 'sorteo_fotos')).then((f) => { visorFotos = f.exists() ? f.data() : {}; pintaVisor(V); }).catch(() => { visorFotos = {}; });
    }
    pintaVisor(V);
  }
  function pintaVisor(V) {
    if (!visor) return;
    pintarVivo(visor, V, { fotos: visorFotos || {}, foto: cfg && cfg.foto, cerrar: () => { visorNo = V.sem; cerrarVisor(); } });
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
  function stop() { if (unV) { unV(); unV = null; } cerrarVisor(); visorFotos = null; visorNo = ''; if (unC) { unC(); unC = null; } if (unS) { unS(); unS = null; } if (unP) { unP(); unP = null; } semOn = ''; }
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
    const curso = (x) => x && x.ini && !x.gan, entregados = (x) => premioActual(x && x.res), nP = Math.max(1, cfg.premios.length), enCurso = curso(semDoc) || (pend && curso(pendDoc));
    const linea = enCurso ? '🔴 Sorteo en curso: <b>' + entregados(curso(semDoc) ? semDoc : pendDoc) + ' de ' + nP + '</b> ' + (nP === 1 ? 'premio entregado' : 'premios entregados')
      : ya ? 'Ya se sorteó: ' + (nP > 1 ? 'el premio mayor lo ganó' : 'ganó') + ' el <b>' + fmtNum(semDoc.gan) + '</b> (' + esc(semDoc.gn || '') + ')'
      : fin ? (pendDoc && pendDoc.gan ? 'Terminó: ganó el <b>' + fmtNum(pendDoc.gan) + '</b> (' + esc(pendDoc.gn || '') + ')' : 'Este sorteo ya terminó.')
      : 'Sorteo ' + cuandoTxt(cfg, sem);
    return '<div class="card" style="border:2px solid #16A34A">' + cab(fin && !pend ? 'Armar otro' : 'Cambiar') +
      '<div style="display:flex;gap:12px;align-items:center;margin-top:10px">' + (cfg.foto ? '<img src="' + cfg.foto + '" alt="" style="width:64px;height:64px;border-radius:14px;object-fit:cover;flex:none">' : '') +
      '<div style="min-width:0"><b style="font-size:16px">' + esc(cfg.premioTxt || 'Premio') + '</b><div class="k" style="margin-top:2px">' + linea + '</div>' +
      '<div class="k" style="margin-top:2px">' + esc(frecTxt(cfg)) + '</div>' +
      (fin ? '' : '<div class="k" style="margin-top:2px">' + (c === null ? '' : '<b>' + c + '</b> ' + (c === 1 ? 'número' : 'números') + ' en juego · ') + esc(reglaTxt(cfg)) + '</div>') + '</div></div>' + est +
      ((pend || !fin || ya) ? '<button type="button" class="go" data-so="sortear" style="margin-top:12px;background:#16A34A;color:#fff">' + (ya && !enCurso ? '🏆 Ver el resultado' : enCurso ? '🔴 Seguir el sorteo en vivo' : pend ? '🔴 Sortear el ' + esc(prev.split('-').reverse().slice(0, 2).map(Number).join('/')) + ' en vivo' : '🔴 Sortear en vivo') + '</button>' : '') +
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
    // Si no tocan las bases, se guardan vacías y se arman solas con los premios y la fecha (también al mostrarlas).
    let basesMias = !!c.bases;
    const hoy = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
    // Premios: del más chico al mayor (el último es el premio mayor). Las fotos van aparte (public/sorteo_fotos) para no pasar el límite de Firebase.
    const nid = () => Math.random().toString(36).slice(2, 8);
    let L = c.premios.length ? c.premios.map((x) => ({ id: x.id, n: x.n, foto: '' })) : [{ id: nid(), n: '', foto: '' }];
    if (c.foto && L.length) L[L.length - 1].foto = c.foto;
    const MAXP = 25;
    const sel = (v, a) => (v === a ? ' selected' : '');
    const o = dlg('<b style="font-size:19px">🍀 Sorteo para tus clientes</b>' +
      '<label style="display:flex;align-items:center;gap:10px;margin-top:14px;font-weight:700"><input type="checkbox" id="so_on"' + (c.on || !raw.premio && !raw.premios ? ' checked' : '') + ' style="width:22px;height:22px;margin:0"> Sorteo activado</label>' +
      '<label>¿Qué se sortea?</label><div class="k" style="margin-top:0">Si son varios premios, ponelos del más chico al más grande: el último es el <b>premio mayor</b> y se sortea al final.</div>' +
      '<div id="so_pl"></div><button type="button" class="go alt" id="so_pa" style="margin-top:8px">+ Agregar otro premio</button>' +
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
      '<label>Cuando sale un número</label>' +
      [['0', 'Se le avisa por WhatsApp', 'No hace falta que esté en el local: tiene días para retirar el premio.'], ['1', 'Tiene que estar presente', 'Se sortea en el local. Si no está, se descarta y se vuelve a sortear el mismo premio.']].map((r) =>
        '<label style="display:flex;gap:10px;align-items:flex-start;margin-top:8px;font-weight:700;border:1.5px solid var(--line);border-radius:14px;padding:10px 12px"><input type="radio" name="so_pr" value="' + r[0] + '"' + ((c.pres ? '1' : '0') === r[0] ? ' checked' : '') + ' style="width:20px;height:20px;margin:2px 0 0"><span>' + r[1] + '<small style="display:block;font-weight:500;color:var(--mut)">' + r[2] + '</small></span></label>').join('') +
      '<div id="so_pw"><label>Si no está, se descarta…</label><select id="so_au"><option value="todos"' + sel(c.aus, 'todos') + '>Ese número y todos sus otros números</option><option value="num"' + sel(c.aus, 'num') + '>Solo ese número (puede volver a salir con otro)</option></select>' +
      '<div class="k" style="margin-top:4px">Si descartás todos y la persona llega más tarde, con <b>↩️ Llegó</b> le devolvés los números que todavía no salieron.</div></div>' +
      '<label id="so_rpw" style="display:flex;align-items:flex-start;gap:10px;margin-top:14px;font-weight:700"><input type="checkbox" id="so_rp"' + (c.rep ? ' checked' : '') + ' style="width:22px;height:22px;margin:0"> <span>Una persona puede ganar más de un premio<small style="display:block;font-weight:500;color:var(--mut)">Cada número es una chance: si ganó un premio chico, puede ganar también el mayor. Destildalo para que cada persona gane uno solo.</small></span></label>' +
      '<label style="display:flex;align-items:flex-start;gap:10px;margin-top:14px;font-weight:700"><input type="checkbox" id="so_g"' + (c.gratis ? ' checked' : '') + ' style="width:22px;height:22px;margin:0"> <span>Número gratis sin compra<small style="display:block;font-weight:500;color:var(--mut)">Uno por persona por sorteo, con un QR para el mostrador. Así el sorteo es "sin obligación de compra", como pide la ley.</small></span></label>' +
      '<label>Bases del sorteo (las ven los clientes)</label><textarea id="so_b" rows="8" maxlength="3000" style="width:100%;font:inherit;font-size:14px;line-height:1.4;border-radius:14px;padding:10px 12px;box-sizing:border-box">' + esc(c.bases || basesPorDefecto(c, X.tienda())) + '</textarea>' +
      '<div class="k" style="margin-top:6px">Te recomendamos consultar las bases con tu contador o abogado. En algunas provincias hay que avisarle a la lotería.</div>' +
      '<div class="k" id="so_er" style="color:#B42318;margin-top:6px"></div><button class="go" id="so_ok">Guardar</button><button class="x" data-cerrar="1" style="display:block;margin:12px auto 0;font-size:14px;text-decoration:underline">Cancelar</button>');
    const $q = (s) => o.querySelector(s), er = (m) => { $q('#so_er').textContent = m || ''; };
    const regla = () => (o.querySelector('input[name="so_r"]:checked') || {}).value || 'compra';
    const pres = () => ((o.querySelector('input[name="so_pr"]:checked') || {}).value === '1');
    let frec = c.frec;
    const temp = () => cfgSorteo({ on: true, frec, dia: +$q('#so_d').value, dm: +$q('#so_dm').value, fecha: $q('#so_fe').value, hora: $q('#so_h').value || '20:00',
      premios: L.filter((x) => x.n.trim()), pres: pres(), aus: $q('#so_au').value, rep: $q('#so_rp').checked });
    const fq = () => {
      $q('#so_mw').style.display = regla() === 'compra' ? 'none' : '';
      $q('#so_pw').style.display = pres() ? '' : 'none';
      $q('#so_rpw').style.display = L.length > 1 ? 'flex' : 'none';
      o.querySelectorAll('[data-fq]').forEach((b) => b.classList.toggle('on', b.dataset.fq === frec));
      $q('#so_w1').style.display = frec === 'sem' ? '' : 'none'; $q('#so_w2').style.display = frec === 'mes' ? '' : 'none'; $q('#so_w3').style.display = frec === 'una' ? '' : 'none';
      const t = temp(), sb = semBase(t, Date.now());
      $q('#so_fk').innerHTML = frec === 'una' && !$q('#so_fe').value ? 'Elegí la fecha del sorteo.' : sb ? '📅 El primero: <b>' + esc(cuandoTxt(t, sb)) + '</b>' : 'Esa fecha ya pasó.';
      if (!basesMias) $q('#so_b').value = basesPorDefecto(t, X.tienda());
    };
    const filaFoto = (x) => (x.foto ? '<img src="' + x.foto + '" alt="" style="width:100%;height:100%;object-fit:cover">' : '📷');
    function pintaPremios() {
      const n = L.length;
      $q('#so_pl').innerHTML = L.map((x, i) => '<div style="display:flex;gap:8px;align-items:center;margin-top:8px">' +
        '<label title="Foto del premio" style="width:52px;height:52px;border-radius:12px;background:var(--bg);flex:none;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:20px;cursor:pointer">' + filaFoto(x) + '<input type="file" accept="image/*" data-spf="' + i + '" hidden></label>' +
        '<div style="flex:1;min-width:0"><small style="display:block;font-size:12px;font-weight:800;color:' + (n > 1 && i === n - 1 ? '#B45309' : 'var(--mut)') + '">' + (n > 1 && i === n - 1 ? '🏆 PREMIO MAYOR' : n > 1 ? 'Premio ' + (i + 1) : 'Premio') + '</small>' +
        '<input data-spn="' + i + '" maxlength="120" placeholder="' + (i === 0 ? 'Ej: Un combo de $20.000 en productos' : 'Ej: Una moto 110') + '" value="' + esc(x.n) + '" style="margin:2px 0 0"></div>' +
        (i > 0 ? '<button type="button" class="x" data-spu="' + i + '" aria-label="Subir" style="font-size:18px;padding:6px">↑</button>' : '') +
        (n > 1 ? '<button type="button" class="x" data-spx="' + i + '" aria-label="Quitar" style="font-size:18px;padding:6px;color:#B42318">✕</button>' : '') + '</div>').join('');
      $q('#so_pa').style.display = n >= MAXP ? 'none' : '';
    }
    pintaPremios();
    // Las fotos de los premios se cargan aparte.
    getDoc(doc(X.db, 'stores', X.sid(), 'public', 'sorteo_fotos')).then((sn) => { const F = sn.exists() ? sn.data() : {}; L.forEach((x) => { if (F[x.id]) x.foto = F[x.id]; }); pintaPremios(); }).catch(() => {});
    $q('#so_pl').addEventListener('input', (e) => { const i = e.target.dataset.spn; if (i !== undefined) { L[+i].n = e.target.value; fq(); } });
    $q('#so_pl').addEventListener('change', (e) => {
      const i = e.target.dataset.spf; if (i === undefined) return; const f = e.target.files && e.target.files[0]; if (!f) return;
      er('Achicando la foto…'); fotoChica(f, 400, 32000).then((u) => { L[+i].foto = u; pintaPremios(); er(''); }).catch((x) => er(x.message));
    });
    $q('#so_pl').addEventListener('click', (e) => {
      const b = e.target.closest('[data-spu],[data-spx]'); if (!b) return;
      if (b.dataset.spu) { const i = +b.dataset.spu; [L[i - 1], L[i]] = [L[i], L[i - 1]]; }
      else L.splice(+b.dataset.spx, 1);
      pintaPremios(); fq();
    });
    $q('#so_pa').onclick = () => { if (L.length >= MAXP) return; L.push({ id: nid(), n: '', foto: '' }); pintaPremios(); fq(); const u = o.querySelector('[data-spn="' + (L.length - 1) + '"]'); if (u) u.focus(); };
    $q('#so_b').oninput = () => { basesMias = true; };
    $q('#so_fq').onclick = (e) => { const b = e.target.closest('[data-fq]'); if (b) { frec = b.dataset.fq; fq(); } };
    ['#so_d', '#so_dm', '#so_fe', '#so_h', '#so_au', '#so_rp'].forEach((x) => { $q(x).onchange = fq; $q(x).oninput = fq; });
    o.querySelectorAll('input[name="so_r"],input[name="so_pr"]').forEach((r) => { r.onchange = fq; }); fq();
    $q('#so_ok').onclick = () => {
      const P = L.map((x) => Object.assign({}, x, { n: x.n.trim() })).filter((x) => x.n), r = regla(), monto = Math.round(+$q('#so_m').value || 0), on = $q('#so_on').checked;
      if (on && !P.length) { er('Escribí qué se sortea.'); return; }
      if (on && P.some((x) => x.n.length < 3)) { er('Escribí bien el nombre de cada premio.'); return; }
      if (r !== 'compra' && !(monto > 0)) { er('Escribí el monto.'); return; }
      const fe = $q('#so_fe').value;
      if (on && frec === 'una' && (!fe || !semBase(cfgSorteo({ frec, fecha: fe, hora: $q('#so_h').value || '20:00' }), Date.now()))) { er('Elegí una fecha que todavía no pasó.'); return; }
      const mayor = P[P.length - 1] || {}, fotos = {}; P.forEach((x) => { if (x.foto) fotos[x.id] = x.foto; });
      const d = { on, premios: P.map((x) => ({ id: x.id, n: x.n })), premio: mayor.n || '', foto: mayor.foto || '', frec, dm: +$q('#so_dm').value, fecha: frec === 'una' ? fe : '', dia: +$q('#so_d').value, hora: $q('#so_h').value || '20:00',
        regla: r, monto: r === 'compra' ? 0 : monto, pres: pres(), aus: $q('#so_au').value, rep: $q('#so_rp').checked, gratis: $q('#so_g').checked, bases: basesMias ? $q('#so_b').value.trim() : '' };
      $q('#so_ok').disabled = true;
      Promise.all([setDoc(doc(X.db, 'stores', X.sid(), 'public', 'sorteo'), d, { merge: true }), setDoc(doc(X.db, 'stores', X.sid(), 'public', 'sorteo_fotos'), fotos)])
        .then(() => o.remove()).catch((e) => { $q('#so_ok').disabled = false; X.fail(e); });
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
        '<h1>🍀 ' + esc(tituloSorteo(cfg)) + ' de ' + esc(X.tienda() || '') + '</h1><h2>' + (cfg && cfg.premios.length > 1 ? 'Se sortean <b>' + cfg.premios.length + ' premios</b>. Premio mayor: <b>' + esc(cfg.premio) + '</b>' : 'Se sortea: <b>' + esc((cfg && cfg.premio) || '') + '</b>') + '<br>' + esc(cfg ? frecTxt(cfg) : '') + '</h2>' +
        '<img src="' + img + '"><p><b>Escaneá con la cámara del celu y pedí tu número gratis.</b><br>Uno por persona por sorteo. Sin obligación de compra.<br>Con cada compra sumás más números.</p></body></html>');
      w.document.close(); setTimeout(() => w.print(), 400);
    };
  }
  function ganDlg() {
    const g = (cfg && cfg.gan) || [];
    const o = dlg('<b style="font-size:19px">🏅 Ganadores</b><div class="k" style="margin-top:4px">Subí la foto del ganador con su premio: se ve en tu catálogo y le da confianza a los clientes.</div>' +
      (g.length ? g.map((x, i) => '<div class="it" style="align-items:center"><div style="display:flex;gap:10px;align-items:center"><div style="width:56px;height:56px;border-radius:12px;background:var(--bg);overflow:hidden;flex:none;display:flex;align-items:center;justify-content:center">' + (x.foto ? '<img src="' + x.foto + '" alt="" style="width:100%;height:100%;object-fit:cover">' : '📷') + '</div>' +
        '<div><b>' + esc(x.n || '') + '</b><small>' + (x.p ? esc(x.p) + ' · ' : '') + esc(x.sem ? x.sem.split('-').reverse().slice(0, 2).join('/') : '') + ' · N° ' + fmtNum(x.num || 0) + '</small></div></div>' +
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
  // Sorteo EN VIVO: el celu (o la compu) del dueño maneja y la tele, el catálogo y vivo.html muestran lo mismo (public/vivo).
  const linkVivo = () => 'https://pekeronapp.com/vivo.html?s=' + encodeURIComponent(X.sid());
  async function sortearPantalla() {
    if (!cfg || !cfg.on) return;
    // Primero el que quedó sin hacer (si hay); si no, el próximo. Si el de una sola vez ya pasó, el de su fecha.
    const sem = pendiente() || !semAhora() ? semPrev() : semAhora(), sig = cfg.frec === 'una' ? null : semSiguiente(cfg, sem);
    if (!sem) return;
    const sid = X.sid(), R = doc(X.db, 'stores', sid, 'sorteo', sem), VR = doc(X.db, 'stores', sid, 'public', 'vivo');
    const P = cfg.premios.length ? cfg.premios : [{ id: 'p0', n: cfg.premio || 'Premio' }], nP = P.length;
    const el = document.createElement('div'); document.body.appendChild(el);
    controlando = true; cerrarVisor();
    let cerrado = false;
    const cerrar = () => {
      cerrado = true; controlando = false; clearInterval(el._gira); clearTimeout(tm); el.remove(); try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) { /* */ }
      // Si se abrió y se cerró sin sortear nada, se saca el aviso "en vivo" (el catálogo y la otra pantalla dejan de mostrarlo).
      if (abierto && !res.length) deleteDoc(VR).catch(() => {});
    };
    const msj = (h) => { el.className = 'sv'; el.innerHTML = '<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100%;gap:16px;padding:24px;text-align:center"><div style="font-size:20px;font-weight:800;max-width:560px">' + h + '</div><button type="button" class="sv-btn" id="sx_x">Cerrar</button></div>'; el.querySelector('#sx_x').onclick = cerrar; };
    msj('Cargando los números…');
    let nums = [], d = {}, fotos = {}, tm = null, abierto = false, res = [];
    try {
      const [sn, ds, fs] = await Promise.all([getDocs(query(collection(X.db, 'stores', sid, 'snum'), where('sem', '==', sem))), getDoc(R), getDoc(doc(X.db, 'stores', sid, 'public', 'sorteo_fotos')).catch(() => null)]);
      sn.forEach((x) => nums.push(x.data())); d = ds.exists() ? ds.data() : {}; fotos = fs && fs.exists() ? fs.data() : {};
    } catch (e) { msj(/permission/i.test(String(e && (e.code || e.message))) ? 'Falta publicar las reglas nuevas de Firebase para el sorteo (avisale a Pekeron App).' : 'No se pudieron cargar los números. Revisá la conexión.'); return; }
    if (cerrado) return;
    nums.sort((a, b) => a.num - b.num);
    // Resultado guardado (si se cortó a la mitad, sigue donde quedó). Los sorteos viejos (un solo premio) solo tenían gan.
    res = Array.isArray(d.res) ? d.res.slice() : d.gan ? [{ p: nP - 1, num: d.gan, k: d.gk || '', n: d.gn || '', at: d.gat || 0, st: 'ok' }] : [];
    let aus = Array.isArray(d.aus) ? d.aus.slice() : [];
    const ultimo = () => res[res.length - 1];
    let estado = premioActual(res) >= nP ? 'fin' : ultimo() && ultimo().st === 'esp' ? 'salio' : ultimo() ? ultimo().st : 'listo';
    if (estado === 'anul') estado = 'listo';
    const idx = () => Math.min(premioActual(res), nP - 1), pool = () => bolillero(cfg, nums, res, aus);
    const nomTel = {}; nums.forEach((x) => { if (x.k) nomTel[x.k] = x.n; });
    const V = () => {
      const u = ultimo();
      return { sem, at: Date.now(), tienda: X.tienda() || '', titulo: tituloSorteo(cfg), cuando: cuandoTxt(cfg, sem), premios: P.map((x) => ({ id: x.id, n: x.n })), idx: idx(), estado,
        num: u ? u.num : 0, nom: u ? nombreCorto(u.n) : '', res: res.map((r) => ({ p: r.p, num: r.num, nom: nombreCorto(r.n), st: r.st })), max: nums.length ? nums[nums.length - 1].num : 0, quedan: pool().length, pres: cfg.pres, fin: estado === 'fin' };
    };
    const publicar = () => setDoc(VR, V()).catch((e) => console.warn('vivo', e && e.code));
    const guardar = (extra) => setDoc(R, Object.assign({ res, aus, ini: d.ini || Date.now() }, extra || {}), { merge: true }).then(() => { d.ini = d.ini || Date.now(); }).catch(X.fail);
    const premioTxt = (p) => (nP > 1 && p === nP - 1 ? 'el premio mayor (' + P[p].n + ')' : P[p] ? P[p].n : 'el premio');
    const waDe = (r) => (r && r.k ? 'https://wa.me/' + X.wa(r.k) + '?text=' + encodeURIComponent('¡Hola ' + String(r.n || '').split(' ')[0] + '! 🎉 Ganaste ' + premioTxt(r.p) + ' en el sorteo de ' + (X.tienda() || 'nuestro local') + ' con el número ' + fmtNum(r.num) + '. Pasá a retirarlo con tu DNI. ¡Felicitaciones!') : '');
    function terminar() {
      estado = 'fin';
      const w = res.find((r) => r.st === 'ok' && r.p === nP - 1) || res.filter((r) => r.st === 'ok').pop(), u = X.user() || {}, at = Date.now();
      guardar(w ? { gan: w.num, gk: w.k || '', gn: w.n || '', gat: at, gby: u.uid || '', gtot: nums.length } : {});
      if (w) { const l = ((cfg && cfg.gan) || []).filter((x) => x.sem !== sem); l.unshift({ sem, num: w.num, n: nombreCorto(w.n), at, p: P[w.p] ? P[w.p].n : '' }); setDoc(doc(X.db, 'stores', sid, 'public', 'sorteo'), { gan: l.slice(0, 8) }, { merge: true }).catch(X.fail); }
    }
    function girar() {
      const L = pool(); if (!L.length) return;
      estado = 'gira'; publicar(); pinta(L);
      tm = setTimeout(() => {
        if (cerrado) return;
        const g = sortear(L), ok = !cfg.pres;
        res.push({ p: idx(), num: g.num, k: g.k || '', n: g.n || '', at: Date.now(), st: ok ? 'ok' : 'esp' });
        estado = ok ? 'ok' : 'salio';
        if (ok && premioActual(res) >= nP) terminar(); else guardar();
        publicar(); pinta();
      }, 3400);
    }
    function decidir(esta) {
      const u = ultimo(); if (!u || u.st !== 'esp') return;
      u.st = esta ? 'ok' : 'aus'; estado = u.st;
      if (!esta && cfg.aus === 'todos' && u.k && aus.indexOf(u.k) < 0) aus.push(u.k);
      if (esta && premioActual(res) >= nP) terminar(); else guardar();
      publicar(); pinta();
    }
    function anular() {
      const u = ultimo(); if (!u || u.st !== 'ok') return;
      if (!confirm('¿Anular el número ' + fmtNum(u.num) + ' y volver a sortear ' + premioTxt(u.p) + '? Queda registrado.')) return;
      const eraFin = estado === 'fin'; u.st = 'anul'; estado = 'listo';
      guardar(eraFin ? { gan: null, gk: null, gn: null } : {});
      if (eraFin) setDoc(doc(X.db, 'stores', sid, 'public', 'sorteo'), { gan: ((cfg && cfg.gan) || []).filter((x) => x.sem !== sem) }, { merge: true }).catch(X.fail);
      publicar(); pinta();
    }
    function compartir() {
      const t = '🔴 ¡Estamos sorteando EN VIVO! Mirá el sorteo de ' + (X.tienda() || 'nuestro local') + ' desde tu celu: ' + linkVivo();
      window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank', 'noopener');
    }
    function tele() {
      let img = ''; try { img = qrCanvas(linkVivo(), 500, 2).toDataURL(); } catch (e) { /* */ }
      const o = dlg('<div style="text-align:center"><b style="font-size:19px">📺 Mostrarlo en la tele o en la compu</b><div class="k" style="margin:4px 0 12px">Abrí este link en el navegador de la tele, de la compu o de otro celu: se ve el sorteo en vivo, en pantalla grande. Vos lo seguís manejando desde acá.</div>' +
        (img ? '<img src="' + img + '" alt="QR del sorteo en vivo" style="width:220px;height:220px;border-radius:14px;background:#fff;padding:8px">' : '') +
        '<div style="margin-top:10px;font-weight:800;word-break:break-all">' + esc(linkVivo()) + '</div><button class="go" id="sv_cp">Copiar el link</button><button class="x" data-cerrar="1" style="display:block;margin:12px auto 0;font-size:14px;text-decoration:underline">Cerrar</button></div>');
      o.style.zIndex = 95;
      o.querySelector('#sv_cp').onclick = (e) => { try { navigator.clipboard.writeText(linkVivo()); e.target.textContent = '¡Copiado!'; } catch (x) { /* */ } };
    }
    function pinta(girarCon) {
      if (cerrado) return;
      const L = pool(), i = idx(), u = ultimo(), mayor = nP > 1 && i === nP - 1;
      const b = (id, cls, txt, st) => '<button type="button" class="sv-go ' + (cls || '') + '" data-sx="' + id + '"' + (st ? ' style="' + st + '"' : '') + '>' + txt + '</button>';
      let ctl = '';
      if (estado === 'salio') ctl = '<div class="sv-ctl">' + b('si', 'sv-si', '✅ Está acá') + b('no', 'sv-no', '❌ No está') + '</div>';
      else if (estado === 'fin') ctl = '<div class="sv-ctl">' + (!cfg.pres && u && u.st === 'ok' && u.k ? '<a class="sv-go sv-wa" href="' + waDe(u) + '" target="_blank" rel="noopener">💬 Avisarle por WhatsApp</a>' : '') + '</div>' +
        (!cfg.pres && u && u.st === 'ok' ? '<button type="button" class="sv-btn" data-sx="anul">Anular y volver a sortear</button>' : '');
      else if (estado !== 'gira') {
        ctl = '<div class="sv-ctl">' + (!cfg.pres && estado === 'ok' && u && u.k ? '<a class="sv-go sv-wa" href="' + waDe(u) + '" target="_blank" rel="noopener">💬 Avisarle</a>' : '') +
          (L.length ? b('go', '', '🎰 ' + (mayor ? 'Sortear el premio mayor' : nP > 1 ? 'Sortear el premio ' + (i + 1) : res.length ? 'Volver a sortear' : 'Sortear ahora')) : '<div class="sv-sub">No quedan números en el bolillero.</div>') + '</div>' +
          (!cfg.pres && estado === 'ok' && u ? '<button type="button" class="sv-btn" data-sx="anul">Anular el último y volver a sortear</button>' : '');
      }
      ctl += '<div class="sv-ctl" style="margin-top:4px"><button type="button" class="sv-btn" data-sx="comp">📣 Compartir el vivo</button><button type="button" class="sv-btn" data-sx="tele">📺 Ver en la tele</button></div>';
      let lado = '';
      if (cfg.pres && cfg.aus === 'todos' && aus.length && estado !== 'fin') lado = '<div class="sv-aus"><b>No estaban</b> (sus números no participan):<br>' + aus.map((k) => '<button type="button" class="sv-btn" data-sxl="' + esc(k) + '">↩️ Llegó ' + esc(nombreCorto(nomTel[k])) + '</button>').join('') + '</div>';
      const v = V();
      pintarVivo(el, v, { fotos, foto: cfg.foto, control: ctl, lado, cerrar, girarCon, wa: (g) => waDe(res.find((r) => r.p === g.p && r.num === g.num && r.st === 'ok')) });
      el.querySelectorAll('[data-sx]').forEach((x) => { x.onclick = () => { const a = x.dataset.sx; if (a === 'go') girar(); else if (a === 'si') decidir(true); else if (a === 'no') decidir(false); else if (a === 'anul') anular(); else if (a === 'comp') compartir(); else if (a === 'tele') tele(); }; });
      el.querySelectorAll('[data-sxl]').forEach((x) => { x.onclick = () => { aus = aus.filter((k) => k !== x.dataset.sxl); guardar(); publicar(); pinta(); }; });
    }
    if (!nums.length && !res.length) { msj('Todavía no hay números para este sorteo.<div style="font-size:15px;font-weight:500;color:#C9CFEA;margin-top:8px">Los clientes reciben números al escanear el QR cuando pagan (o con el QR del número gratis).</div>'); return; }
    if (estado !== 'fin') publicar();
    abierto = true;
    pinta();
  }
  function clic(b) {
    const a = b.dataset.so;
    if (a === 'cfg') cfgDlg(); else if (a === 'qrg') qrGratisDlg(); else if (a === 'gan') ganDlg(); else if (a === 'sortear') sortearPantalla();
  }
  // Una línea para el botón de Clientes: en qué está el sorteo.
  function estadoCorto() { if (!cfg) return ''; if (!cfg.on) return 'Para armar'; if (pendiente()) return '⏰ Falta sortear'; const sem = semAhora(); return !sem || (cfg.frec === 'una' && semDoc && semDoc.gan) ? 'Terminado' : 'En marcha'; }
  return { start, stop, card, clic, cfg: cfgAhora, estado: estadoCorto, pend: pendiente };
}
