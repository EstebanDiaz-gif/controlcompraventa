// Finanzas 360 · pantalla (etapa 1: tablero, cuentas de dinero, movimientos, gastos por pagar y cierres de caja).
// Es un agregado: solo existe para los negocios que el propietario de Pekeron habilitó (billing/fin) y cuyo
// administrador lo activó (fin/cfg). Lee lo que ya hay (ventas, gastos, fiado, cajas) SIN modificarlo y guarda lo
// suyo en colecciones propias: fin/cfg, fincta (cuentas) y finmov (movimientos, que no se borran: se anulan).
import { collection, doc, setDoc, onSnapshot, query, where, writeBatch, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { aC, aPesos, TIPOS_CTA, saldos, flujoMes, validarMov, reversion, resultado, equilibrio, libre, movsDeCaja, ajusteConteo, gastosAPagar, idsVigentes, hecho, idLibre } from './fin-calc.js';

const VISTAS = [['tab', 'Tablero'], ['ctas', 'Cuentas'], ['movs', 'Movimientos'], ['gas', 'Por pagar'], ['caja', 'Cierres de caja']];
const MEDIOS = [['ef', 'Efectivo'], ['tr', 'Transferencia'], ['qr', 'QR / Mercado Pago'], ['tj', 'Tarjeta']];

const CSS = '#s-fin .fin-nav{display:flex;gap:6px;overflow-x:auto;margin:12px -4px 0;padding:0 4px 2px;scrollbar-width:none}' +
  '#s-fin .fin-nav button{flex:none;border:1.5px solid var(--line,#d9dce6);background:transparent;color:inherit;font:inherit;font-size:14px;font-weight:700;padding:8px 13px;border-radius:999px;cursor:pointer}' +
  '#s-fin .fin-nav button.on{background:var(--ink,#16203a);border-color:var(--ink,#16203a);color:#fff}' +
  '#s-fin .neg{color:#B4351F}#s-fin .pos{color:#1D3FAF}' +
  '#s-fin .fin-et{flex:none;font-size:12px;font-weight:800;padding:3px 9px;border-radius:999px;background:#ECEEF3;color:#4A5266;white-space:nowrap}' +
  '#s-fin .fin-et.ok{background:#E3F4E8;color:#1E6B3A}#s-fin .fin-et.inc{background:#FDECD8;color:#9A4A0B}#s-fin .fin-et.est{background:#E4EAFB;color:#1D3FAF}' +
  '#s-fin .fin-h{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}' +
  '#s-fin .fin-acc{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}#s-fin .fin-acc button{margin:0;padding:11px 4px;font-size:14px}';
function estilos() { if (document.getElementById('fin-css')) return; const st = document.createElement('style'); st.id = 'fin-css'; st.textContent = CSS; document.head.appendChild(st); }

export function createFinanzas(X) {
  const db = X.db, $ = X.$, esc = X.esc;
  const S = { hab: false, cfg: undefined, ctas: [], movs: [], cajas: null, cajasMes: '', mes: X.today().slice(0, 7), vista: 'tab', datos: null, datosMes: '', err: '', paso: 0, ini: null };
  const un = {};
  const off = (k) => { if (un[k]) { un[k](); delete un[k]; } };
  const col = (n) => collection(db, 'stores', X.sid(), n);
  const money = (c) => X.money(aPesos(c));
  const hoy = () => X.today();
  const nid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const ctasAct = () => S.ctas.filter((c) => c.act !== false).sort((a, b) => (a.orden || 0) - (b.orden || 0) || String(a.n).localeCompare(String(b.n)));
  const ctaN = (id) => { const c = S.ctas.find((x) => x.id === id); return c ? c.n : 'Cuenta borrada'; };
  const activo = () => !!(S.hab && S.cfg && S.cfg.on);
  // La pestaña aparece si Pekeron lo habilitó, salvo que el administrador lo haya apagado (se reactiva desde Ajustes).
  const mostrar = () => !!(S.hab && X.adm() && S.cfg !== undefined && !(S.cfg && S.cfg.on === false));
  const enTab = () => X.tab() === 'fin';
  const fallo = (e) => { const p = e && String(e.code || '').indexOf('permission') >= 0; alert(p ? 'No se pudo guardar: Finanzas 360 no está habilitado para este negocio o tu usuario no es administrador.' : 'No se pudo guardar. Revisá la conexión y probá de nuevo.'); };

  // ---------- Datos ----------
  function start(hab) {
    const antes = mostrar();
    S.hab = !!hab;
    if (!S.hab || !X.adm()) { stop(); if (antes) X.changed(); return; }
    if (!un.cfg) un.cfg = onSnapshot(doc(db, 'stores', X.sid(), 'fin', 'cfg'), (s) => { const antes = mostrar(); S.cfg = s.exists() ? s.data() : null; if (antes !== mostrar()) X.changed(); if (enTab()) draw(); }, () => { S.cfg = null; S.err = 'cfg'; if (enTab()) draw(); });
    if (!un.ctas) un.ctas = onSnapshot(col('fincta'), (sn) => { S.ctas = []; sn.forEach((d) => S.ctas.push(d.data())); if (enTab()) draw(); }, () => {});
    if (!un.movs) un.movs = onSnapshot(col('finmov'), (sn) => { S.movs = []; sn.forEach((d) => S.movs.push(d.data())); if (enTab()) draw(); }, () => {});
  }
  function stop() { Object.keys(un).forEach(off); S.cfg = undefined; S.ctas = []; S.movs = []; S.cajas = null; S.cajasMes = ''; S.datos = null; S.datosMes = ''; }
  function escucharCajas() {
    if (S.cajasMes === S.mes && un.cj) return;
    off('cj'); S.cajas = null; S.cajasMes = S.mes;
    un.cj = onSnapshot(query(col('cajas'), where('m', '==', S.mes)), (sn) => { S.cajas = []; sn.forEach((d) => S.cajas.push(d.data())); if (enTab()) draw(); }, () => { S.cajas = []; if (enTab()) draw(); });
  }
  function pedirDatos() {
    if (S.datosMes === S.mes) return;
    S.datosMes = S.mes; S.datos = null;
    const m = S.mes;
    Promise.resolve(X.datosMes(m)).then((d) => { if (S.mes !== m) return; S.datos = d || {}; if (enTab()) draw(); }).catch(() => { if (S.mes !== m) return; S.datos = { err: 1 }; if (enTab()) draw(); });
  }
  const vig = () => idsVigentes(S.movs);
  const porPagar = (mes) => gastosAPagar(X.gastos(), mes, vig(), X.aplica);
  const cajaPasada = (cj) => { const v = vig(); return S.movs.some((m) => m.ref && m.ref.k === 'caja' && m.ref.id === cj.id && v.has(m.id)); };

  // Guarda movimientos nuevos. Ninguno pisa a otro: el id fijo hace que repetir sea imposible.
  function guardarMovs(list) {
    const b = writeBatch(db);
    list.forEach((m) => { const o = Object.assign({}, m, { por: X.uid(), pn: X.nm(), at: serverTimestamp() }); Object.keys(o).forEach((k) => { if (o[k] === undefined || o[k] === '') delete o[k]; }); b.set(doc(col('finmov'), m.id), o); });
    return b.commit();
  }

  // ---------- Pantalla ----------
  function draw() {
    const box = $('s-fin'); if (!box) return; estilos();
    if (!S.hab) { box.innerHTML = '<div class="card"><b>Finanzas 360</b><div class="k" style="margin-top:6px">Este negocio todavía no tiene habilitado Finanzas 360. Pedíselo a Pekeron.</div></div>'; return; }
    if (S.cfg === undefined) { box.innerHTML = '<div class="card"><div class="k">Cargando…</div></div>'; return; }
    if (!activo()) { box.innerHTML = asistente(); return; }
    let h = '<div class="card fin-top"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="font-size:19px">Finanzas 360</b>' + selMes() + '</div>' +
      '<nav class="fin-nav">' + VISTAS.map((v) => '<button type="button" class="' + (S.vista === v[0] ? 'on' : '') + '" data-fv="' + v[0] + '">' + v[1] + '</button>').join('') + '<button type="button" class="' + (S.vista === 'cfg' ? 'on' : '') + '" data-fv="cfg">Ajustes</button></nav></div>';
    if (S.vista === 'tab') h += tablero();
    else if (S.vista === 'ctas') h += cuentas();
    else if (S.vista === 'movs') h += movimientos();
    else if (S.vista === 'gas') h += gastos();
    else if (S.vista === 'caja') h += cierres();
    else if (S.vista === 'cfg') h += config();
    box.innerHTML = h;
    const nv = box.querySelector('.fin-nav'), on = nv && nv.querySelector('.on'); if (on) nv.scrollLeft = Math.max(0, on.offsetLeft - nv.offsetLeft - 24);
  }
  function selMes() {
    const l = []; const d = new Date(S.mes + '-15'); const base = new Date(hoy().slice(0, 7) + '-15');
    for (let i = 0; i < 13; i++) { const x = new Date(base); x.setMonth(base.getMonth() - i); l.push(x.toISOString().slice(0, 7)); }
    if (l.indexOf(S.mes) < 0) l.push(S.mes);
    void d;
    return '<select data-fm="1" style="width:auto;margin:0;padding:8px 34px 8px 12px">' + l.map((m) => '<option value="' + m + '"' + (m === S.mes ? ' selected' : '') + '>' + esc(X.mlabel(m)) + '</option>').join('') + '</select>';
  }
  const fila = (t, v, cls, sub) => '<div class="r2"><span>' + t + (sub ? '<small>' + sub + '</small>' : '') + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + v + '</b></div>';
  const etiqueta = (e) => e === 'confirmado' ? '<span class="fin-et ok">Confirmado</span>' : e === 'incompleto' ? '<span class="fin-et inc">Incompleto</span>' : e === 'estimado' ? '<span class="fin-et est">Estimado</span>' : '<span class="fin-et">Sin datos</span>';

  function tablero() {
    pedirDatos();
    const d = S.datos;
    let h = '';
    // Resultado económico (lo que ganaste)
    if (!d) h += '<div class="card"><div class="k">Calculando el mes…</div></div>';
    else if (d.err) h += '<div class="card"><div class="k">No pude leer las ventas de este mes. Revisá la conexión.</div></div>';
    else {
      const r = resultado({ ventas: aC(d.ventas), costo: aC(d.costo), gastos: aC(X.gtot(S.mes)), otros: aC(d.otros), comApps: aC(d.comApps), sinCosto: d.sinCosto || 0 });
      h += '<div class="card"><div class="fin-h"><b>Lo que ganaste en ' + esc(X.mlabel(S.mes)) + '</b>' + etiqueta(r.estado) + '</div>' +
        '<div class="big ' + (r.neto >= 0 ? 'pos' : 'neg') + '" style="margin:6px 0">' + money(r.neto) + '</div>' +
        '<div class="k" style="margin-bottom:8px">Resultado del mes: ventas menos lo que costó esa mercadería, menos los gastos. Es lo que ganaste, no la plata que tenés.</div>' +
        '<div class="rows">' + fila('Ventas', money(r.ventas), 'pos') + fila('Costo de lo vendido', '−' + money(r.costo), 'neg') +
        fila('Ganancia de las ventas', money(r.bruta), r.bruta >= 0 ? 'pos' : 'neg', r.margen != null ? 'margen ' + Math.round(r.margen * 100) + '%' : '') +
        (r.otros ? fila('Otros ingresos', money(r.otros), 'pos', 'envíos cobrados y servicios') : '') +
        fila('Gastos del mes', '−' + money(r.gastos), 'neg') + (r.comApps ? fila('Comisiones de las apps', '−' + money(r.comApps), 'neg') : '') + '</div>' +
        (r.estado === 'incompleto' ? '<div class="k" style="margin-top:8px">⚠️ Hay ' + d.sinCosto + ' venta(s) de productos sin costo cargado: la ganancia real es menor. Cargá el costo en Stock.</div>' : '') + '</div>';
      // Punto de equilibrio
      const eq = equilibrio(r.gastos, r.margen);
      h += '<div class="card"><div class="fin-h"><b>Cuánto necesitás vender</b>' + etiqueta('estimado') + '</div>' +
        (eq == null ? '<div class="k" style="margin-top:6px">Todavía no se puede calcular: hace falta que haya ventas con costo cargado este mes.</div>'
          : '<div class="rows" style="margin-top:6px">' + fila('Para cubrir los gastos del mes', money(eq), '', 'con tu margen de ' + Math.round(r.margen * 100) + '%') +
            fila('Por día (30 días)', money(Math.ceil(eq / 30))) + fila(r.ventas >= eq ? 'Ya lo superaste por' : 'Te falta vender', money(Math.abs(r.ventas - eq)), r.ventas >= eq ? 'pos' : 'neg') + '</div>') + '</div>';
    }
    // Dinero (lo que tenés)
    const ct = ctasAct(), sal = saldos(S.movs), tot = ct.reduce((a, c) => a + (sal[c.id] || 0), 0);
    const pp = porPagar(hoy().slice(0, 7)), comp = pp.reduce((a, x) => a + x.c, 0), li = libre(tot, comp);
    const deben = aC(X.deben()), inv = X.inventario();
    h += '<div class="card"><b>La plata que tenés</b>' +
      (ct.length ? '<div class="big" style="margin:6px 0">' + money(tot) + '</div><div class="k" style="margin-bottom:8px">Suma de tus cuentas según los movimientos registrados en Finanzas.</div><div class="rows">' +
        ct.map((c) => fila(esc(c.n), money(sal[c.id] || 0), (sal[c.id] || 0) < 0 ? 'neg' : '')).join('') + '</div>'
        : '<div class="k" style="margin-top:6px">Cargá tus cuentas (caja, banco, Mercado Pago) con lo que tienen hoy para ver tu plata real.</div><button class="go" data-fv="ctas">Cargar cuentas</button>') + '</div>';
    h += '<div class="card"><b>Comprometido y por cobrar</b><div class="rows" style="margin-top:6px">' +
      fila('Gastos por pagar este mes', money(comp), comp ? 'neg' : '', pp.length + (pp.length === 1 ? ' pendiente' : ' pendientes')) +
      (ct.length ? fila('Libre después de pagarlos', money(li.libre), li.alcanza ? 'pos' : 'neg') : '') +
      fila('Te deben (fiado)', money(deben), '', 'todavía no es plata en mano') +
      (inv != null ? fila('Mercadería al costo', X.money(inv), '', 'capital en stock') : '') + '</div>' +
      (ct.length && !li.alcanza ? '<div class="k" style="margin-top:8px">⚠️ Lo que tenés en las cuentas no alcanza para los gastos pendientes del mes.</div>' : '') + '</div>';
    const f = flujoMes(S.movs, S.mes);
    if (S.movs.length) h += '<div class="card"><b>Movimiento de plata en ' + esc(X.mlabel(S.mes)) + '</b><div class="rows" style="margin-top:6px">' + fila('Entró', money(f.entra), 'pos') + fila('Salió', '−' + money(f.sale), 'neg') + (f.aj ? fila('Ajustes al contar', money(f.aj), f.aj < 0 ? 'neg' : 'pos') : '') + '</div><div class="k" style="margin-top:8px">Las transferencias entre tus cuentas no se cuentan como entrada ni salida.</div></div>';
    return h;
  }

  function cuentas() {
    const ct = S.ctas.slice().sort((a, b) => (a.act === false) - (b.act === false) || (a.orden || 0) - (b.orden || 0)), sal = saldos(S.movs);
    let h = '<div class="card"><b>Tus cuentas</b><div class="k" style="margin:4px 0 8px">Donde está tu plata: la caja, el banco, Mercado Pago. Tocá una para contar o ajustar.</div>';
    if (!ct.length) h += '<div class="empty">Todavía no cargaste cuentas.</div>';
    ct.forEach((c) => { h += '<div class="it"' + (c.act === false ? ' style="opacity:.55"' : '') + '><div><b>' + esc(c.n) + '</b><small>' + esc((TIPOS_CTA.find((t) => t[0] === c.tipo) || ['', 'Otra'])[1]) + (c.act === false ? ' · desactivada' : '') + '</small></div><div style="text-align:right"><b' + ((sal[c.id] || 0) < 0 ? ' class="neg"' : '') + '>' + money(sal[c.id] || 0) + '</b>' + (c.act !== false ? '<button class="x" data-fa="contar" data-id="' + esc(c.id) + '" style="display:block;font-size:13px;text-decoration:underline">Contar</button>' : '') + '</div></div>'; });
    h += '<button class="go" data-fa="ncta">+ Nueva cuenta</button></div>';
    return h;
  }

  function movimientos() {
    const anu = new Set(S.movs.filter((m) => m.t === 'rev').map((m) => m.rev));
    const l = S.movs.filter((m) => m.m === S.mes).sort((a, b) => String(b.f).localeCompare(String(a.f)) || ((b.at && b.at.toMillis ? b.at.toMillis() : 0) - (a.at && a.at.toMillis ? a.at.toMillis() : 0)));
    let h = '<div class="card"><div class="fin-acc">' +
      [['ing', 'Entró'], ['egr', 'Salió'], ['trf', 'Pasé'], ['aj', 'Ajuste']].map((x) => '<button type="button" class="go alt" data-fa="nmov" data-ft="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
      '<div class="k" style="margin-top:8px">Los gastos del local cargalos en <b>Por pagar</b> (así cuentan en la ganancia). Acá van los otros movimientos: retiros, préstamos, pasar plata entre cuentas.</div></div>';
    h += '<div class="card"><b>Movimientos de ' + esc(X.mlabel(S.mes)) + '</b>';
    if (!l.length) h += '<div class="empty">No hay movimientos este mes.</div>';
    l.forEach((m) => {
      const anulado = anu.has(m.id), sg = m.t === 'ing' ? '+' : m.t === 'egr' ? '−' : m.t === 'aj' ? (m.c >= 0 ? '+' : '−') : '';
      const dest = m.t === 'trf' ? esc(ctaN(m.cta)) + ' → ' + esc(ctaN(m.cta2)) : m.t === 'rev' ? 'Anulación' : esc(ctaN(m.cta));
      h += '<div class="it"' + (anulado || m.t === 'rev' ? ' style="opacity:.55"' : '') + '><div><b>' + esc(m.det || '') + '</b><small>' + m.f.split('-').reverse().join('/') + ' · ' + dest + (m.pn ? ' · ' + esc(m.pn) : '') + (anulado ? ' · anulado' : '') + '</small></div><div style="text-align:right"><b class="' + (m.t === 'ing' || (m.t === 'aj' && m.c > 0) ? 'pos' : m.t === 'trf' || m.t === 'rev' ? '' : 'neg') + '"' + (anulado ? ' style="text-decoration:line-through"' : '') + '>' + sg + money(Math.abs(m.c)) + '</b>' +
        (!anulado && m.t !== 'rev' ? '<button class="x" data-fa="anular" data-id="' + esc(m.id) + '" style="display:block;font-size:13px;text-decoration:underline">Anular</button>' : '') + '</div></div>';
    });
    return h + '</div>';
  }

  function gastos() {
    const pp = porPagar(S.mes);
    let h = '<div class="card"><b>Gastos por pagar · ' + esc(X.mlabel(S.mes)) + '</b><div class="k" style="margin:4px 0 8px">Cargá el gasto cuando llega la boleta y marcalo pagado cuando lo pagás. Así sabés qué está comprometido.</div>';
    if (!pp.length) h += '<div class="empty">No tenés gastos pendientes este mes.</div>';
    pp.forEach((x) => {
      const vence = x.venc ? x.venc.split('-').reverse().join('/') : '', vencido = x.venc && x.venc < hoy();
      h += '<div class="it"><div><b>' + esc(x.g.n) + '</b><small>' + esc(x.g.c || '') + (x.g.r ? ' · fijo mensual' : '') + (vence ? ' · vence ' + vence : '') + (vencido ? ' · <span class="neg">vencido</span>' : '') + '</small></div><div style="text-align:right"><b>' + money(x.c) + '</b><button class="x" data-fa="pagar" data-id="' + esc(x.id) + '" style="display:block;font-size:13px;text-decoration:underline">Pagar</button></div></div>';
    });
    h += '<button class="go" data-fa="ngas">+ Nuevo gasto</button></div>';
    const pag = S.movs.filter((m) => m.m === S.mes && m.ref && m.ref.k === 'gasto' && vig().has(m.id));
    if (pag.length) h += '<div class="card"><b>Pagados este mes desde Finanzas</b>' + pag.map((m) => '<div class="it"><div><b>' + esc(m.det || '') + '</b><small>' + m.f.split('-').reverse().join('/') + ' · ' + esc(ctaN(m.cta)) + '</small></div><div><b class="neg">−' + money(m.c) + '</b></div></div>').join('') + '</div>';
    h += '<div class="note">Los gastos que ya tenías cargados en la pantalla Gastos siguen igual y cuentan en la ganancia. Acá solo aparecen los que cargás como pendientes o como fijos mensuales desde Finanzas.</div>';
    return h;
  }

  function cierres() {
    escucharCajas();
    if (S.cajas === null) return '<div class="card"><div class="k">Cargando cierres…</div></div>';
    const map = (S.cfg && S.cfg.map) || {}, l = S.cajas.filter((c) => c.st === 'closed').sort((a, b) => (b.ci || 0) - (a.ci || 0));
    const sin = l.filter((c) => !cajaPasada(c));
    let h = '<div class="card"><b>Cierres de caja · ' + esc(X.mlabel(S.mes)) + '</b><div class="k" style="margin:4px 0 8px">Pasá cada cierre a tus cuentas: lo cobrado en efectivo va a la caja, las transferencias al banco, etc. Cada cierre se pasa una sola vez.</div>' +
      (!map.ef ? '<div class="k" style="margin-bottom:8px">⚠️ Primero elegí en ⚙️ a qué cuenta va cada medio de cobro.</div>' : '') +
      (sin.length > 1 && map.ef ? '<button class="go" data-fa="pasartodas">Pasar los ' + sin.length + ' cierres pendientes</button>' : '');
    if (!l.length) h += '<div class="empty">No hay cajas cerradas este mes.</div>';
    l.forEach((c) => {
      const p = c.p || {}, ok = cajaPasada(c), cob = (+p.ef || 0) + (+p.tr || 0) + (+p.tj || 0) + (+p.qr || 0);
      h += '<div class="it"><div><b>' + (c.nc ? 'Caja ' + esc(c.nc) + ' · ' : '') + String(c.d || '').split('-').reverse().join('/') + '</b><small>Cobrado ' + X.money(cob) + (c.ret ? ' · sacaron ' + X.money(c.ret) : '') + (c.dif ? ' · ' + (c.dif < 0 ? 'faltó ' : 'sobró ') + X.money(Math.abs(c.dif)) : '') + (c.cbn ? ' · ' + esc(c.cbn) : '') + '</small></div>' +
        (ok ? '<span class="fin-et ok">Pasado</span>' : '<button class="go" data-fa="pasar" data-id="' + esc(c.id) + '" style="margin:0;padding:8px 14px;width:auto"' + (map.ef ? '' : ' disabled') + '>Pasar</button>') + '</div>';
    });
    return h + '</div>';
  }

  function config() {
    const map = (S.cfg && S.cfg.map) || {}, ct = ctasAct();
    const sel = (k) => '<select data-fmap="' + k + '"><option value="">Sin cuenta</option>' + ct.map((c) => '<option value="' + esc(c.id) + '"' + (map[k] === c.id ? ' selected' : '') + '>' + esc(c.n) + '</option>').join('') + '</select>';
    return '<div class="card"><b>A qué cuenta va cada cobro</b><div class="k" style="margin:4px 0 8px">Se usa al pasar los cierres de caja.</div>' + MEDIOS.map((m) => '<label>' + m[1] + '</label>' + sel(m[0])).join('') + '</div>' +
      '<div class="card"><b>Finanzas 360</b><div class="k" style="margin:4px 0 8px">Empezaste el ' + esc(String((S.cfg && S.cfg.ini) || '').split('-').reverse().join('/')) + '. Si lo apagás, la pestaña desaparece pero no se borra nada: al volver a activarlo está todo como lo dejaste.</div><button class="go alt" data-fa="apagar">Apagar Finanzas 360</button></div>' +
      '<div class="note">Finanzas 360 es una herramienta de administración interna. No reemplaza a tu contador ni es un sistema contable o impositivo certificado.</div>';
  }

  // Primera vez: cuentas con lo que tienen hoy y a qué cuenta va cada cobro. Se puede saltear y completar después.
  function asistente() {
    const I = S.ini || (S.ini = { f: hoy(), ctas: [{ id: 'caja', n: 'Caja del local', tipo: 'caja', s: '' }, { id: 'banco', n: 'Banco', tipo: 'banco', s: '' }, { id: 'mp', n: 'Mercado Pago', tipo: 'mp', s: '' }] });
    const reac = S.cfg && S.cfg.ini;
    if (reac) return '<div class="card"><b style="font-size:19px">Finanzas 360</b><div class="k" style="margin:6px 0 10px">Está apagado. Al volver a activarlo seguís con tus cuentas y movimientos como los dejaste.</div><button class="go" data-fa="reactivar">Volver a activar</button></div>';
    return '<div class="card"><b style="font-size:20px">Activá Finanzas 360</b><div class="k" style="margin:6px 0 4px">Además de lo que ganás, vas a ver la plata que tenés, lo que está comprometido y cuánto necesitás vender. No cambia nada de lo que ya usás: ventas, gastos y caja siguen igual.</div></div>' +
      '<div class="card"><b>1. ¿Desde cuándo?</b><div class="k" style="margin:4px 0 0">El día en que contás la plata de tus cuentas.</div><input type="date" id="fi_f" value="' + esc(I.f) + '"></div>' +
      '<div class="card"><b>2. Tus cuentas y cuánto tienen hoy</b><div class="k" style="margin:4px 0 6px">Borrá el nombre de las que no uses. Podés agregar más después.</div>' +
      I.ctas.map((c, i) => '<div style="display:grid;grid-template-columns:1.3fr 1fr;gap:8px;align-items:end"><div><label>Cuenta</label><input data-fic="' + i + '" data-k="n" value="' + esc(c.n) + '" maxlength="40"></div><div><label>Tiene hoy $</label><input data-fic="' + i + '" data-k="s" type="number" inputmode="decimal" value="' + esc(c.s) + '" placeholder="0"></div></div>').join('') + '</div>' +
      '<button class="go" data-fa="activar">Activar Finanzas 360</button><div class="note">Podés cambiar todo después. Finanzas 360 es una herramienta de administración interna, no un sistema contable certificado.</div>';
  }

  // ---------- Acciones ----------
  function modal(html) {
    const o = document.createElement('div');
    o.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:60;display:flex;align-items:flex-start;justify-content:center;padding:14px;overflow:auto';
    o.innerHTML = '<div class="card" style="width:100%;max-width:440px;margin:auto 0">' + html + '<button class="x" data-fx="1" style="display:block;margin:10px auto 0">Cancelar</button></div>';
    o.addEventListener('click', (e) => { if (e.target === o || e.target.closest('[data-fx]')) o.remove(); });
    document.body.appendChild(o);
    return o;
  }
  const opcCtas = (sel, menos) => ctasAct().filter((c) => c.id !== menos).map((c) => '<option value="' + esc(c.id) + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(c.n) + '</option>').join('');

  function activar() {
    const I = S.ini; I.f = $('fi_f').value || hoy();
    document.querySelectorAll('[data-fic]').forEach((e) => { I.ctas[+e.dataset.fic][e.dataset.k] = e.value; });
    const usar = I.ctas.filter((c) => String(c.n).trim());
    const b = writeBatch(db), map = {};
    usar.forEach((c, i) => {
      const id = c.id + '-' + nid().slice(-4);
      b.set(doc(col('fincta'), id), { id, n: String(c.n).trim().slice(0, 40), tipo: c.tipo, act: true, orden: i, por: X.uid(), at: serverTimestamp() });
      const s = aC(c.s); if (s) b.set(doc(col('finmov'), 'ini-' + id), { id: 'ini-' + id, t: 'aj', c: s, cta: id, f: I.f, m: I.f.slice(0, 7), cat: 'inicio', det: 'Saldo inicial', por: X.uid(), pn: X.nm(), at: serverTimestamp() });
      if (c.tipo === 'caja') map.ef = id; if (c.tipo === 'banco') { map.tr = id; map.tj = id; } if (c.tipo === 'mp') map.qr = id;
    });
    if (!map.qr && map.tr) map.qr = map.tr;
    b.set(doc(db, 'stores', X.sid(), 'fin', 'cfg'), { on: true, ini: I.f, map, por: X.uid(), at: serverTimestamp() });
    b.commit().then(() => { S.ini = null; S.vista = 'tab'; }).catch(fallo);
  }
  function nuevaCuenta() {
    const o = modal('<b style="font-size:18px">Nueva cuenta</b><label>Nombre</label><input id="fn_n" maxlength="40" placeholder="Ej: Banco Macro"><label>Tipo</label><select id="fn_t">' + TIPOS_CTA.map((t) => '<option value="' + t[0] + '">' + t[1] + '</option>').join('') + '</select><label>Tiene hoy $</label><input id="fn_s" type="number" inputmode="decimal" placeholder="0"><button class="go" id="fn_ok">Guardar</button>');
    o.querySelector('#fn_ok').onclick = () => {
      const n = o.querySelector('#fn_n').value.trim(); if (!n) { alert('Poné el nombre de la cuenta.'); return; }
      const id = 'c' + nid(), s = aC(o.querySelector('#fn_s').value), b = writeBatch(db);
      b.set(doc(col('fincta'), id), { id, n: n.slice(0, 40), tipo: o.querySelector('#fn_t').value, act: true, orden: S.ctas.length, por: X.uid(), at: serverTimestamp() });
      if (s) b.set(doc(col('finmov'), 'ini-' + id), { id: 'ini-' + id, t: 'aj', c: s, cta: id, f: hoy(), m: hoy().slice(0, 7), cat: 'inicio', det: 'Saldo inicial', por: X.uid(), pn: X.nm(), at: serverTimestamp() });
      b.commit().then(() => o.remove()).catch(fallo);
    };
  }
  function contar(id) {
    const sis = saldos(S.movs)[id] || 0, c = S.ctas.find((x) => x.id === id) || {};
    const o = modal('<b style="font-size:18px">Contar ' + esc(c.n || '') + '</b><div class="k" style="margin-top:4px">Según Finanzas tiene <b>' + money(sis) + '</b>. ¿Cuánto hay de verdad?</div><label>Hay de verdad $</label><input id="fc_r" type="number" inputmode="decimal"><div class="k" id="fc_d" style="margin-top:6px"></div><button class="go" id="fc_ok">Guardar ajuste</button><button class="go alt" id="fc_off">Desactivar esta cuenta</button>');
    const dif = () => ajusteConteo(aC(o.querySelector('#fc_r').value), sis);
    o.querySelector('#fc_r').oninput = () => { const d = dif(); o.querySelector('#fc_d').textContent = o.querySelector('#fc_r').value === '' ? '' : d === 0 ? 'Está justo ✓' : (d > 0 ? 'Sobran ' : 'Faltan ') + money(Math.abs(d)); };
    o.querySelector('#fc_ok').onclick = () => {
      if (o.querySelector('#fc_r').value === '') { alert('Poné cuánto hay.'); return; }
      const d = dif(); if (d === 0) { o.remove(); return; }
      const m = { id: 'aj-' + nid(), t: 'aj', c: d, cta: id, f: hoy(), m: hoy().slice(0, 7), cat: 'conteo', det: d > 0 ? 'Sobrante al contar' : 'Faltante al contar' };
      const e = validarMov(m, S.ctas); if (e) { alert(e); return; }
      guardarMovs([m]).then(() => o.remove()).catch(fallo);
    };
    o.querySelector('#fc_off').onclick = () => {
      if (sis !== 0 && !confirm('Esta cuenta todavía tiene ' + money(sis) + '. ¿Desactivarla igual? No se borra nada.')) return;
      setDoc(doc(col('fincta'), id), { act: false }, { merge: true }).then(() => o.remove()).catch(fallo);
    };
  }
  function nuevoMov(t) {
    if (!ctasAct().length) { alert('Primero cargá una cuenta.'); S.vista = 'ctas'; draw(); return; }
    const tit = { ing: 'Entró plata', egr: 'Salió plata', trf: 'Pasar plata entre cuentas', aj: 'Ajuste' }[t];
    const cats = t === 'ing' ? ['Aporte del dueño o socio', 'Préstamo recibido', 'Cobro', 'Otro ingreso'] : t === 'egr' ? ['Retiro del dueño', 'Pago a proveedor', 'Pago de préstamo', 'Otro'] : [];
    const o = modal('<b style="font-size:18px">' + tit + '</b>' +
      '<label>' + (t === 'trf' ? 'Desde' : 'Cuenta') + '</label><select id="fm_c">' + opcCtas(ctasAct()[0].id) + '</select>' +
      (t === 'trf' ? '<label>Hacia</label><select id="fm_c2">' + opcCtas(ctasAct()[1] ? ctasAct()[1].id : '') + '</select>' : '') +
      (cats.length ? '<label>Qué es</label><select id="fm_k">' + cats.map((c) => '<option>' + c + '</option>').join('') + '</select>' : '') +
      '<label>Importe $</label><input id="fm_a" type="number" inputmode="decimal"' + (t === 'aj' ? ' placeholder="Negativo si falta plata"' : '') + '>' +
      '<label>Detalle</label><input id="fm_d" maxlength="80" placeholder="Opcional">' +
      '<label>Fecha</label><input id="fm_f" type="date" value="' + hoy() + '">' +
      (t === 'egr' ? '<div class="k" style="margin-top:8px">Si es un gasto del local (luz, alquiler, sueldos) cargalo en <b>Por pagar</b>, así cuenta en la ganancia.</div>' : '') +
      (t === 'ing' ? '<div class="k" style="margin-top:8px">Un aporte o un préstamo no es venta ni ganancia: suma plata, pero no cambia lo que ganaste.</div>' : '') +
      '<button class="go" id="fm_ok">Guardar</button>');
    o.querySelector('#fm_ok').onclick = () => {
      const f = o.querySelector('#fm_f').value || hoy(), k = o.querySelector('#fm_k'), d = o.querySelector('#fm_d').value.trim();
      const m = { id: 'mv-' + nid(), t, c: aC(o.querySelector('#fm_a').value), cta: o.querySelector('#fm_c').value, f, m: f.slice(0, 7), cat: k ? k.value : (t === 'trf' ? 'transferencia' : 'ajuste'), det: (d || (k ? k.value : tit)).slice(0, 80) };
      if (t === 'trf') m.cta2 = o.querySelector('#fm_c2').value;
      const e = validarMov(m, S.ctas); if (e) { alert(e); return; }
      guardarMovs([m]).then(() => o.remove()).catch(fallo);
    };
  }
  function anular(id) {
    const m = S.movs.find((x) => x.id === id); if (!m) return;
    if (!confirm('¿Anular "' + (m.det || '') + '" por ' + money(Math.abs(m.c)) + '?\n\nNo se borra: queda un movimiento que lo anula, con tu nombre y la fecha.')) return;
    guardarMovs([reversion(m, hoy())]).catch(fallo);
  }
  function nuevoGasto() {
    const o = modal('<b style="font-size:18px">Nuevo gasto</b><label>Detalle</label><input id="fg_n" maxlength="60" placeholder="Ej: Luz de diciembre"><label>Tipo de gasto</label><select id="fg_c">' + X.gcats().map((c) => '<option>' + esc(c) + '</option>').join('') + '</select>' +
      '<label>Importe $</label><input id="fg_a" type="number" inputmode="decimal"><label>Vence</label><input id="fg_v" type="date">' +
      '<label style="display:flex;gap:8px;align-items:center;margin-top:12px;font-weight:700"><input type="checkbox" id="fg_r" style="width:auto"> Se repite todos los meses</label>' +
      '<label style="display:flex;gap:8px;align-items:center;margin-top:8px;font-weight:700"><input type="checkbox" id="fg_p" style="width:auto"> Ya lo pagué</label>' +
      '<div id="fg_pb" hidden><label>Desde la cuenta</label><select id="fg_cta">' + opcCtas('') + '</select></div>' +
      '<div class="k" style="margin-top:8px">Aparece también en la pantalla Gastos y cuenta en la ganancia del mes.</div><button class="go" id="fg_ok">Guardar</button>');
    o.querySelector('#fg_p').onchange = (e) => { o.querySelector('#fg_pb').hidden = !e.target.checked; };
    o.querySelector('#fg_ok').onclick = () => {
      const n = o.querySelector('#fg_n').value.trim(), a = +o.querySelector('#fg_a').value, v = o.querySelector('#fg_v').value, r = o.querySelector('#fg_r').checked, pag = o.querySelector('#fg_p').checked;
      if (!n || !(a > 0)) { alert('Completá el detalle y el importe.'); return; }
      if (pag && !ctasAct().length) { alert('Primero cargá una cuenta.'); return; }
      const d = v || hoy(), g = { id: Date.now(), d, c: o.querySelector('#fg_c').value, n, a, by: X.uid(), bn: X.nm(), fin: 1 };
      if (v) g.venc = v; if (r) g.r = 1; else g.est = pag ? 'pag' : 'pend';
      const b = writeBatch(db); b.set(doc(db, 'stores', X.sid(), 'gastos', String(g.id)), g);
      if (pag) {
        const mid = r ? 'gas-' + g.id + '-' + d.slice(0, 7) : 'gas-' + g.id, m = { id: mid, t: 'egr', c: aC(a), cta: o.querySelector('#fg_cta').value, f: hoy(), m: hoy().slice(0, 7), cat: 'gasto', det: n, ref: { k: 'gasto', id: String(g.id) } };
        const e = validarMov(m, S.ctas); if (e) { alert(e); return; }
        b.set(doc(col('finmov'), mid), Object.assign(m, { por: X.uid(), pn: X.nm(), at: serverTimestamp() }));
      }
      b.commit().then(() => o.remove()).catch(fallo);
    };
  }
  function pagar(mid) {
    const x = porPagar(S.mes).find((y) => y.id === mid); if (!x) return;
    if (!ctasAct().length) { alert('Primero cargá una cuenta.'); return; }
    const o = modal('<b style="font-size:18px">Pagar ' + esc(x.g.n) + '</b><label>Importe $</label><input id="fp_a" type="number" inputmode="decimal" value="' + aPesos(x.c) + '"><label>Desde la cuenta</label><select id="fp_c">' + opcCtas('') + '</select><label>Fecha de pago</label><input id="fp_f" type="date" value="' + hoy() + '"><button class="go" id="fp_ok">Marcar pagado</button>');
    o.querySelector('#fp_ok').onclick = () => {
      const f = o.querySelector('#fp_f').value || hoy(), m = { id: idLibre(S.movs, mid), t: 'egr', c: aC(o.querySelector('#fp_a').value), cta: o.querySelector('#fp_c').value, f, m: f.slice(0, 7), cat: 'gasto', det: x.g.n + (x.g.r ? ' (' + X.mlabel(S.mes) + ')' : ''), ref: { k: 'gasto', id: String(x.g.id) } };
      const e = validarMov(m, S.ctas); if (e) { alert(e); return; }
      const b = writeBatch(db); b.set(doc(col('finmov'), m.id), Object.assign({}, m, { por: X.uid(), pn: X.nm(), at: serverTimestamp() }));
      if (!x.g.r) b.set(doc(db, 'stores', X.sid(), 'gastos', String(x.g.id)), { est: 'pag', fp: f }, { merge: true });
      b.commit().then(() => o.remove()).catch(fallo);
    };
  }
  function pasarCajas(ids) {
    const map = (S.cfg && S.cfg.map) || {}, todos = [], faltan = new Set();
    ids.forEach((id) => { const cj = (S.cajas || []).find((c) => c.id === id); if (!cj || cajaPasada(cj)) return; const r = movsDeCaja(cj, map); r.falta.forEach((k) => faltan.add(k)); r.movs.forEach((m) => { m.id = idLibre(S.movs.concat(todos), m.id); todos.push(m); }); });
    if (faltan.size) { alert('Falta elegir la cuenta para: ' + Array.from(faltan).map((k) => (MEDIOS.find((m) => m[0] === k) || [k, k])[1]).join(', ') + '. Andá a ⚙️.'); return; }
    if (!todos.length) { alert('No hay nada para pasar.'); return; }
    const bad = todos.map((m) => validarMov(m, S.ctas)).find((e) => e); if (bad) { alert(bad); return; }
    guardarMovs(todos).catch(fallo);
  }

  document.addEventListener('click', (e) => {
    const box = $('s-fin'); if (!box || !box.contains(e.target)) return;
    const v = e.target.closest('[data-fv]'); if (v) { S.vista = v.dataset.fv; draw(); return; }
    const b = e.target.closest('[data-fa]'); if (!b) return;
    const a = b.dataset.fa, id = b.dataset.id;
    if (a === 'activar') activar();
    else if (a === 'reactivar') setDoc(doc(db, 'stores', X.sid(), 'fin', 'cfg'), { on: true }, { merge: true }).catch(fallo);
    else if (a === 'apagar') { if (confirm('¿Apagar Finanzas 360? No se borra nada.')) setDoc(doc(db, 'stores', X.sid(), 'fin', 'cfg'), { on: false }, { merge: true }).then(() => X.show(X.inicio())).catch(fallo); }
    else if (a === 'ncta') nuevaCuenta();
    else if (a === 'contar') contar(id);
    else if (a === 'nmov') nuevoMov(b.dataset.ft);
    else if (a === 'anular') anular(id);
    else if (a === 'ngas') nuevoGasto();
    else if (a === 'pagar') pagar(id);
    else if (a === 'pasar') pasarCajas([id]);
    else if (a === 'pasartodas') pasarCajas((S.cajas || []).filter((c) => c.st === 'closed' && !cajaPasada(c)).map((c) => c.id));
  });
  document.addEventListener('change', (e) => {
    const box = $('s-fin'); if (!box || !box.contains(e.target)) return;
    if (e.target.dataset.fm) { S.mes = e.target.value; draw(); return; }
    if (e.target.dataset.fmap) { const k = e.target.dataset.fmap; setDoc(doc(db, 'stores', X.sid(), 'fin', 'cfg'), { map: { [k]: e.target.value || null } }, { merge: true }).catch(fallo); }
  });

  // Tarjeta para Ajustes: solo cuando está habilitado pero el administrador lo apagó.
  function ajCard() {
    if (!(S.hab && X.adm() && S.cfg && S.cfg.on === false)) return '';
    return '<div class="card"><b>Finanzas 360</b><div class="k" style="margin:4px 0 8px">Está apagado. Al activarlo vuelve la pestaña con tus cuentas y movimientos como los dejaste.</div><button class="go alt" data-finreact="1">Activar Finanzas 360</button></div>';
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest || !e.target.closest('[data-finreact]')) return;
    setDoc(doc(db, 'stores', X.sid(), 'fin', 'cfg'), { on: true }, { merge: true }).then(() => X.show('fin')).catch(fallo);
  });

  return { start, stop, draw, activo, mostrar, ajCard, habilitado: () => S.hab };
}
