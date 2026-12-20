// Inicio para gastronomía (sanguchería, hamburguesería, pizzería, rotisería, bar, cafetería):
// resumen del día, botón grande de "Nuevo pedido", aviso de pedidos nuevos y botones de colores para cada parte del local.
// Los datos vienen de la caja (ALM.iniDatos) y de Pedidos (PD.resumen); esta pantalla no lee nada de Firebase por su cuenta.
//
// X: $, esc, money, show(tab), isAdm(), tienda(), nombre(), alm, pd, catLink(), qrMesas(), pc() (en la compu: todo en una pantalla)

const SV = (d, w) => '<svg viewBox="0 0 24 24" width="' + (w || 26) + '" height="' + (w || 26) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const IC = {
  plus: SV('<path d="M12 5v14M5 12h14"/>', 22),
  bell: SV('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>', 22),
  ped: SV('<path d="M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21z"/><path d="M9 8h6M9 12h6M9 16h3"/>'),
  mesa: SV('<path d="M3 9h18M6 9v11M18 9v11M8 5h8"/>'),
  coc: SV('<path d="M12 2c1 3 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 1 1 2 2 3 4 0-3 0-5 0-7z"/>'),
  caja: SV('<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>'),
  moto: SV('<circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 6h3l-3 11.5M5.5 17.5 9 10h7"/>'),
  box: SV('<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>', 20),
  libreta: SV('<path d="M4 4h12a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z"/><path d="M8 9h7M8 13h5"/>', 20),
  gasto: SV('<path d="M4 3h16v18l-3-2-2 2-3-2-3 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/>', 20),
  qr: SV('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>', 20),
  ojo: SV('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', 20),
  equipo: SV('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>', 20),
  res: SV('<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>', 20),
  flecha: SV('<path d="M9 18l6-6-6-6"/>', 18)
};
const CSS = '#s-ini{padding-bottom:8px}' +
  '.inh{background:#0F172A;color:#fff;border-radius:24px;padding:18px 16px 16px}' +
  '.inh1{display:flex;justify-content:space-between;align-items:center;gap:10px}.inh1 small{display:block;font-size:13px;font-weight:600;color:#CBD5E1}.inh1 b{display:block;font-size:21px;font-weight:900;line-height:1.2}' +
  '.insw{display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.12);color:#fff;border:0;border-radius:99px;padding:7px 7px 7px 13px;font:inherit;font-weight:800;font-size:13px;cursor:pointer;flex:none}' +
  '.insw i{width:40px;height:24px;border-radius:99px;background:#64748B;position:relative;display:block}.insw i:after{content:"";position:absolute;left:3px;top:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:left .15s}.insw.on i{background:#22C55E}.insw.on i:after{left:19px}' +
  '.ink{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:8px;margin-top:16px}.ink div{background:rgba(255,255,255,.09);border-radius:14px;padding:10px 11px;min-width:0}.ink small{display:block;font-size:11.5px;font-weight:600;color:#CBD5E1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ink b{display:block;font-size:18px;font-weight:900;margin-top:2px;white-space:nowrap}' +
  '.innp{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;margin-top:14px;background:#1D3FAF;color:#fff;border:0;border-radius:16px;padding:16px;font:inherit;font-size:17px;font-weight:800;cursor:pointer}' +
  '.inal{display:flex;align-items:center;gap:12px;background:var(--card);border-radius:18px;padding:12px 12px 12px 14px;margin-top:14px;box-shadow:0 6px 20px rgba(15,23,42,.08);border:0;width:100%;font:inherit;color:var(--ink);text-align:left;cursor:pointer}' +
  '.inal .ic{width:42px;height:42px;border-radius:12px;background:#D92D20;color:#fff;display:flex;align-items:center;justify-content:center;flex:none}.inal b{display:block;font-size:15px}.inal small{display:block;font-size:13px;color:var(--mut);margin-top:2px}.inal .ver{margin-left:auto;background:#D92D20;color:#fff;border-radius:11px;padding:10px 15px;font-weight:800;font-size:14px;flex:none}' +
  '.inst{font-size:12.5px;font-weight:800;letter-spacing:.06em;color:var(--mut);margin:18px 2px 10px;text-transform:uppercase}' +
  // Botones: cuadrados blancos con el ícono de color (menos ruido que los bloques de color).
  '.ing{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}' +
  '.inb{position:relative;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;gap:10px;min-height:106px;border:0;border-radius:18px;padding:12px;background:var(--card);color:var(--ink);box-shadow:0 1px 3px rgba(15,23,42,.08),inset 0 0 0 1px var(--line);font:inherit;text-align:left;cursor:pointer;min-width:0}' +
  '.inb .ic{width:38px;height:38px;border-radius:12px;display:flex;align-items:center;justify-content:center;color:#fff;flex:none}.inb .ic svg{width:21px;height:21px}' +
  '.inb .ic.ap{background:var(--line);gap:3px}.inb .ic.ap i{width:8px;height:8px;border-radius:2px;display:block}' +
  '.inb .tx{display:block;min-width:0;width:100%}.inb b{display:block;font-size:14.5px;font-weight:800;line-height:1.15}.inb small{display:block;font-size:11.5px;font-weight:600;color:var(--mut);margin-top:3px;line-height:1.25;overflow-wrap:anywhere}' +
  '.inb em{position:absolute;top:10px;right:10px;background:#D92D20;color:#fff;border-radius:99px;min-width:22px;height:22px;padding:0 6px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:900;font-style:normal}' +
  '.inb:hover{box-shadow:0 4px 14px rgba(15,23,42,.1),inset 0 0 0 1px var(--line)}' +
  '.inm{background:var(--card);border-radius:18px;overflow:hidden}.inm button,.inm a{display:flex;align-items:center;gap:12px;width:100%;padding:13px 14px;border:0;background:none;font:inherit;font-size:15px;font-weight:700;color:var(--ink);text-decoration:none;cursor:pointer;text-align:left}' +
  '.inm > *:not(:first-child){border-top:1px solid var(--line)}.inm svg:last-child{margin-left:auto;color:var(--mut)}.inm .mi{width:34px;height:34px;border-radius:10px;background:var(--line);display:flex;align-items:center;justify-content:center;flex:none}' +
  // ---------- En la compu: todo en una pantalla, sin bajar ----------
  '#s-ini.pcg:not([hidden]){display:grid;grid-template-columns:minmax(0,1.7fr) minmax(300px,1fr);grid-template-areas:"h h" "a a" "g m";gap:16px 18px;align-items:start;padding-bottom:0}' +
  '#s-ini.pcg .inw-h{grid-area:h}#s-ini.pcg .inal{grid-area:a;margin:0}#s-ini.pcg .inw-g{grid-area:g;min-width:0}#s-ini.pcg .inw-m{grid-area:m;min-width:0}' +
  '#s-ini.pcg .inh{display:flex;align-items:center;gap:8px;padding:16px 20px;border-radius:20px}#s-ini.pcg .inh1{display:contents}#s-ini.pcg .inh1>div{flex:none;margin-right:16px}' +
  '#s-ini.pcg .ink{order:1;flex:1;display:flex;margin:0;gap:0}#s-ini.pcg .ink div{background:none;border-radius:0;border-left:1px solid rgba(255,255,255,.16);padding:2px 22px}#s-ini.pcg .ink b{font-size:22px}' +
  '#s-ini.pcg .insw{order:2}#s-ini.pcg .innp{display:none}' +
  '#s-ini.pcg .inst{margin:0 2px 10px}' +
  '#s-ini.pcg .inb{min-height:clamp(112px,calc((100vh - 430px) / 2),168px);padding:16px;border-radius:20px}#s-ini.pcg .inb .ic{width:46px;height:46px;border-radius:14px}#s-ini.pcg .inb .ic svg{width:24px;height:24px}' +
  '#s-ini.pcg .inb b{font-size:17px}#s-ini.pcg .inb small{font-size:13px}#s-ini.pcg .inb .ic.ap i{width:10px;height:10px}' +
  '#s-ini.pcg .inm button,#s-ini.pcg .inm a{padding:clamp(5px,calc((100vh - 560px) / 30),10px) 14px;font-size:14.5px}#s-ini.pcg .inm .mi{width:30px;height:30px}' +
  'body:has(#s-ini.pcg:not([hidden])) #acct{margin-top:14px}' +
  // El aviso flotante de pedidos ya está en el Inicio: no se repite abajo.
  'body:has(#s-ini.pcg:not([hidden])) #pedfab{display:none!important}';

const TABS = ['caja', 'fia', 'stk', 'res', 'cli', 'gas', 'team', 'add', 'hist', 'agd', 'att'];
// ¿La persona ve la pantalla a la que lleva este botón? (pantallas elegidas en Ajustes → Personas)
function permite(X, a) {
  if (!X.puede || !a) return true;
  const t = a.indexOf('tab:') === 0 ? a.slice(4) : ({ pedidos: 'ped', mesas: 'ped', delivery: 'ped', cocina: 'coc', nuevo: 'caja', stkpx: 'stk' })[a] || (TABS.indexOf(a) >= 0 ? a : '');
  return !t || X.puede(t);
}
export function createInicio(X) {
  const { esc, money } = X;
  let cssOk = false;
  function tile(k, bg, ic, t, sub, badge) {
    if (!permite(X, k)) return '';
    return '<button type="button" class="inb" data-inx="' + k + '"><span class="ic" style="background:' + bg + '">' + ic + '</span><span class="tx"><b>' + esc(t) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + (badge ? '<em>' + badge + '</em>' : '') + '</button>';
  }
  function draw() {
    const box = X.$('s-ini'); if (!box) return; box.classList.remove('pcd'); box.classList.toggle('pcg', !!(X.pc && X.pc()));
    if (!cssOk) { cssOk = true; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }
    const d = X.alm.iniDatos(), adm = X.isAdm(), r = X.pd.on() ? X.pd.resumen() : null;
    const nombre = String(X.nombre() || '').split(' ')[0];
    let h = '<div class="inw-h"><div class="inh"><div class="inh1"><div>' + (nombre ? '<small>Hola, ' + esc(nombre) + '</small>' : '') + '<b>' + esc(X.tienda() || 'Mi local') + '</b></div>' +
      (r ? (adm ? '<button type="button" class="insw' + (r.cerr ? '' : ' on') + '" data-inx="abierto" aria-label="' + (r.cerr ? 'Local cerrado: tocá para abrir' : 'Local abierto: tocá para cerrar') + '">' + (r.cerr ? 'Cerrado' : 'Abierto') + '<i></i></button>' : '<span class="insw' + (r.cerr ? '' : ' on') + '">' + (r.cerr ? 'Cerrado' : 'Abierto') + '<i></i></span>') : '') + '</div>';
    const k = [];
    if (adm) k.push(['Vendido hoy', money(d.vend)]);
    if (r) k.push(['Pedidos', String(r.total)]); else k.push([adm ? 'Ventas de hoy' : 'Mis ventas hoy', String(d.n)]);
    if (adm && d.apHay) k.push(['Apps a cobrar', money(d.apCobrar)]);
    else if (r) k.push(['En cocina', String(r.cocina)]);
    h += '<div class="ink">' + k.map((x) => '<div><small>' + x[0] + '</small><b>' + x[1] + '</b></div>').join('') + '</div>' +
      (permite(X, 'nuevo') ? '<button type="button" class="innp" data-inx="nuevo">' + IC.plus + 'Nuevo pedido</button>' : '') + '</div></div>';
    if (r && r.nuevos && permite(X, 'pedidos')) h += '<button type="button" class="inal" data-inx="pedidos"><span class="ic">' + IC.bell + '</span><span style="min-width:0"><b>' + r.nuevos + ' pedido' + (r.nuevos === 1 ? ' nuevo' : 's nuevos') + '</b><small>' + esc(r.nuevosTxt) + '</small></span><span class="ver">Ver</span></button>';
    h += '<div class="inw-g"><div class="inst">¿Qué querés hacer?</div><div class="ing">';
    if (r) {
      h += tile('pedidos', '#D92D20', IC.ped, 'Pedidos', r.total ? r.total + ' activo' + (r.total === 1 ? '' : 's') : 'Sin pedidos ahora', r.nuevos || '');
      if (r.mesasOn) h += tile('mesas', '#15803D', IC.mesa, 'Mesas', (r.llaman ? '🙋 ' + r.llaman + ' llama' + (r.llaman === 1 ? '' : 'n') + ' · ' : '') + (r.mesas ? r.mesas + ' ocupada' + (r.mesas === 1 ? '' : 's') + (r.nm ? ' de ' + r.nm : '') : 'Todas libres'));
      h += tile('cocina', '#C2410C', IC.coc, 'Cocina', r.cocina ? r.cocina + ' preparando' + (r.demora ? ' · el más viejo hace ' + (r.demora < 60 ? r.demora + ' min' : Math.floor(r.demora / 60) + ' h ' + (r.demora % 60) + ' min') : '') : 'Nada para preparar', r.demorados || '');
    } else if (adm) h += tile('tab:team', '#475569', IC.ped, 'Pedidos online', 'Activalos en Ajustes');
    h += tile('tab:caja', '#6D28D9', IC.caja, 'Caja', d.caja ? 'Abierta' + (adm ? ' · ' + money(d.caja.ef) : '') : 'Cobrar y cerrar el día');
    if (r) h += tile('delivery', '#0E7490', IC.moto, 'Delivery', r.camino ? r.camino + ' en camino' : 'Envíos y cadetes');
    if (adm) h += '<button type="button" class="inb" data-inx="tab:apd"><span class="ic ap"><i style="background:#E6004C"></i><i style="background:#111"></i><i style="background:#FF5A1F"></i></span><span class="tx"><b>Apps de delivery</b><small>' +
      (d.apHay ? (d.apCobrar ? 'El lunes cobrás ' + money(d.apCobrar) : 'Todo cobrado') : 'PedidosYa, Uber Eats, Rappi') + '</small></span></button>';
    h += '</div></div><div class="inw-m"><div class="inst">Más</div><div class="inm">' +
      fila('tab:stk', IC.box, 'Productos y stock') +
      (adm ? fila('tab:res', IC.res, 'Resumen y ganancias') : '') +
      fila('tab:fia', IC.libreta, 'Fiado') +
      (adm ? fila('tab:gas', IC.gasto, 'Gastos') : '') +
      (adm && r && r.mesasOn ? fila('qr', IC.qr, 'QR de las mesas') : '') +
      (X.cupOn && X.cupOn() ? fila('cupon', IC.qr, 'Canjear cupón') : '') +
      '<a href="' + esc(X.catLink()) + '" target="_blank" rel="noopener"><span class="mi">' + IC.ojo + '</span>Ver mi menú online' + IC.flecha + '</a>' +
      (adm ? fila('tab:team', IC.equipo, 'Ajustes') : '') + '</div></div>';
    box.innerHTML = h;
  }
  const fila = (k, ic, t) => !permite(X, k) ? '' : '<button type="button" data-inx="' + k + '"><span class="mi">' + ic + '</span>' + esc(t) + IC.flecha + '</button>';
  function clic(e) {
    const b = e.target.closest && e.target.closest('[data-inx]'); if (!b) return;
    const a = b.dataset.inx;
    if (a.indexOf('tab:') === 0) { X.show(a.slice(4)); window.scrollTo(0, 0); return; }
    if (a === 'nuevo') { X.show('caja'); window.scrollTo(0, 0); return; }
    if (a === 'pedidos' || a === 'delivery') { X.pd.abrir(); return; }
    if (a === 'mesas') { X.pd.mesas(); return; }
    if (a === 'cocina') { X.pd.cocina(); return; }
    if (a === 'abierto') { X.pd.abiertoCerrado(); return; }
    if (a === 'cupon') { X.cupon(); return; }
    if (a === 'qr') X.qrMesas();
  }
  let wired = false;
  function wire() { const s = X.$('s-ini'); if (s && !wired) { wired = true; s.addEventListener('click', clic); } }
  return { draw() { wire(); draw(); } };
}

// =====================================================================
// Inicio de la interfaz Nueva para comercios, tiendas y servicios (no gastronomía):
// ganancia del mes, ventas de hoy, resumen rápido (caja, deudas, stock bajo) y botones grandes.
// X: $, esc, money, show(tab), isAdm(), datos() → {
//   ganMes, ventasMes, ventasPrev (mismo día del mes pasado; null si no se sabe), ventasHoy, nHoy, unidHoy,
//   deudores, deuda, cajaEf (null si no hay caja abierta), stockBajo (null si no aplica),
//   venta: [tab, texto], stock: [tab, texto] | null, extra: [tab, texto, icono] | null, fiado: tab | null }
// =====================================================================
const CSS2 = '#s-ini .ini-h{background:linear-gradient(135deg,#1D4ED8,#0B2F9F);color:#fff;border-radius:24px;padding:18px;position:relative;overflow:hidden}' +
  '#s-ini .ini-h small{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700;opacity:.92}#s-ini .ini-h b{display:block;font-size:38px;font-weight:900;letter-spacing:-.02em;margin-top:6px;line-height:1.05}' +
  '#s-ini .ini-p{display:inline-flex;align-items:center;gap:4px;margin-top:10px;border-radius:99px;padding:5px 11px;font-size:13.5px;font-weight:800;background:#16A34A;color:#fff}#s-ini .ini-p.baja{background:#B42318}#s-ini .ini-p span{font-weight:600;opacity:.9}' +
  '#s-ini .ini-h svg.sp{position:absolute;right:14px;bottom:12px;width:120px;height:48px;opacity:.55}' +
  '#s-ini .ini-k{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:12px}#s-ini .ini-k div{background:var(--card);border-radius:18px;padding:12px;box-shadow:0 1px 3px rgba(15,27,61,.06)}' +
  '#s-ini .ini-k svg{width:24px;height:24px;stroke:var(--sell);fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}#s-ini .ini-k small{display:block;font-size:12.5px;font-weight:700;color:var(--mut);margin-top:6px}#s-ini .ini-k b{display:block;font-size:19px;font-weight:900;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
  '#s-ini .ini-t{display:flex;align-items:center;justify-content:space-between;font-size:16px;font-weight:900;margin:20px 4px 8px}' +
  '#s-ini .ini-r{background:var(--card);border-radius:20px;overflow:hidden;box-shadow:0 1px 3px rgba(15,27,61,.06)}#s-ini .ini-r button{display:flex;align-items:center;gap:12px;width:100%;border:0;background:none;color:var(--ink);font:inherit;font-size:15.5px;font-weight:700;padding:13px 14px;text-align:left;cursor:pointer}' +
  '#s-ini .ini-r button + button{border-top:1px solid var(--line)}#s-ini .ini-r i{width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;flex:none}#s-ini .ini-r i svg{width:19px;height:19px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
  '#s-ini .ini-r b{margin-left:auto;font-weight:900}#s-ini .ini-r em{margin-left:auto;font-style:normal;background:#D92D20;color:#fff;border-radius:99px;min-width:24px;height:24px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:900;padding:0 7px}' +
  '#s-ini .ini-b{display:grid;gap:10px;margin-top:16px}#s-ini .ini-b button{display:flex;align-items:center;justify-content:center;gap:10px;border-radius:16px;padding:16px;font:inherit;font-size:17px;font-weight:800;cursor:pointer}' +
  '#s-ini .ini-b .b1{background:var(--btn);color:var(--btnink);border:0}#s-ini .ini-b .b2{background:transparent;color:var(--ink);border:2px solid var(--ink)}#s-ini .ini-b svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}';
const I2 = {
  chart: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 20v-6M10 20V9M15 20v-9M20 20V4"/></svg>',
  cart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.4 11h11L21 7H6.2"/><circle cx="9" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/></svg>',
  box: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/></svg>',
  people: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/></svg>',
  cash: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>',
  card: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/></svg>',
  alert: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.01"/></svg>',
  ticket: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M13 6v12" stroke-dasharray="2 2"/></svg>',
  cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  down: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12l7 7 7-7"/></svg>',
  spark: '<svg class="sp" viewBox="0 0 120 48" aria-hidden="true" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M2 40 22 34 40 37 58 26 76 28 94 15 118 6"/></svg>'
};
export function createInicioCom(X) {
  const { esc, money } = X;
  let cssOk = false, wired = false;
  function draw() {
    const box = X.$('s-ini'); if (!box) return;
    if (!cssOk) { cssOk = true; const st = document.createElement('style'); st.textContent = CSS2; document.head.appendChild(st); }
    if (!wired) { wired = true; box.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-inc]'); if (!b || !X.$('s-ini').contains(b)) return; if (b.dataset.inc === 'cupon') { X.cupon(); return; } if (b.dataset.inc === 'stkpx') { if (X.verPx) X.verPx(); return; } X.show(b.dataset.inc); window.scrollTo(0, 0); }); }
    if (X.esGas && X.esGas()) return;
    const d = X.datos(), adm = X.isAdm(), pc = !!(X.pc && X.pc());
    box.classList.toggle('pcd', pc);
    let h = '<div class="ini-main">';
    if (adm) {
      const pct = d.ventasPrev > 0 ? Math.round((d.ventasMes - d.ventasPrev) / d.ventasPrev * 100) : null;
      h += '<div class="ini-h">' + I2.spark + '<small>' + I2.chart + 'Ganancia de este mes</small><b>' + money(d.ganMes) + '</b>' +
        (pct !== null ? '<span class="ini-p' + (pct < 0 ? ' baja' : '') + '">' + (pct < 0 ? I2.down : I2.arrow) + (pct > 0 ? '+' : '') + pct + '% <span>en ventas vs. el mes pasado</span></span>' : '') + '</div>';
    }
    h += '<div class="ini-k"><div>' + I2.cart + '<small>' + (adm ? 'Ventas hoy' : 'Mis ventas hoy') + '</small><b>' + (adm ? money(d.ventasHoy) : String(d.nHoy)) + '</b></div>' +
      '<div>' + I2.box + '<small>Productos vendidos</small><b>' + fmt(d.unidHoy) + '</b></div>' +
      '<div>' + I2.people + '<small>Clientes con deuda</small><b>' + d.deudores + '</b></div></div>';
    if (pc) h += semanaCard(d);
    h += '</div><div class="ini-side">';
    const rows = [];
    if (adm && d.cajaEf !== null && d.cajaEf !== undefined) rows.push(['caja', '#16A34A', I2.cash, 'Caja actual', '<b>' + money(d.cajaEf) + '</b>']);
    if (d.fiado) rows.push([d.fiado, '#2563EB', I2.card, 'Deuda de clientes', '<b>' + money(d.deuda) + '</b>']);
    if (d.stockBajo !== null && d.stockBajo !== undefined) rows.push([d.stkTab || 'stk', '#D97706', I2.alert, d.stockBajo ? 'Stock bajo (' + d.stockBajo + ')' : 'Stock al día', d.stockBajo ? '<em>!</em>' : '']);
    if (d.extra) rows.push([d.extra[0], '#7C3AED', I2.cal, d.extra[1], d.extra[2] ? '<b>' + esc(d.extra[2]) + '</b>' : '']);
    if (d.envN) rows.push([d.fiado || 'fia', '#0E7490', I2.box, d.envN === 1 ? '1 envase sin devolver' : d.envN + ' envases sin devolver', '<b style="color:var(--sell)">Ver</b>']);
    if (d.pxN) rows.push(['stkpx', '#B45309', I2.alert, d.pxN === 1 ? '1 precio cambió esta semana' : d.pxN + ' precios cambiaron esta semana', '<b style="color:var(--sell)">Ver</b>']);
    if (X.cupOn && X.cupOn()) rows.push(['cupon', '#E11D48', I2.ticket, 'Canjear cupón de promo', '']);
    for (let i = rows.length - 1; i >= 0; i--) if (!permite(X, rows[i][0])) rows.splice(i, 1);
    if (rows.length) h += '<div class="ini-t">Resumen rápido' + (adm && d.resTab ? '<button type="button" class="x" data-inc="' + d.resTab + '" style="font-size:14px;color:var(--sell);text-decoration:none;font-weight:800">Ver más ›</button>' : '') + '</div><div class="ini-r">' +
      rows.map((r) => '<button type="button" data-inc="' + r[0] + '"><i style="background:' + r[1] + '22;color:' + r[1] + '">' + r[2] + '</i>' + esc(r[3]) + r[4] + '</button>').join('') + '</div>';
    if (pc && adm) h += patriCard(d);
    h += '<div class="ini-b">' + (permite(X, d.venta[0]) ? '<button type="button" class="b1" data-inc="' + d.venta[0] + '">' + I2.cart + esc(d.venta[1]) + '</button>' : '') + (d.stock && permite(X, d.stock[0]) ? '<button type="button" class="b2" data-inc="' + d.stock[0] + '">' + I2.box + esc(d.stock[1]) + '</button>' : '') + '</div></div>';
    if (pc) h += masCards(d);
    box.innerHTML = h;
  }
  const fmt = (n) => (Math.round((n || 0) * 100) / 100).toLocaleString('es-AR');
  // ---------- Solo en la compu: tablero con más datos (los rubros que no los tienen, no los muestran) ----------
  const corto = (n) => n >= 1e6 ? '$' + (Math.round(n / 1e5) / 10).toLocaleString('es-AR') + 'M' : n >= 1e3 ? '$' + Math.round(n / 1e3) + 'k' : money(n);
  function semanaCard(d) {
    const w = d.semana; if (!w || !w.length) return '';
    const max = Math.max(1, ...w.map((x) => x.v)), tot = w.reduce((a, x) => a + x.v, 0);
    return '<div class="ini-c pco"><h3>Ventas de los últimos 7 días<span style="font-size:14px;font-weight:700;color:var(--mut)">' + money(tot) + ' en total</span></h3>' +
      '<div class="ini-w">' + w.map((x) => '<div' + (x.hoy ? ' class="hoy"' : '') + '><small>' + (x.v ? corto(x.v) : '') + '</small><i style="height:' + Math.max(3, Math.round(x.v / max * 140)) + 'px"></i></div>').join('') + '</div>' +
      '<div class="ini-wd">' + w.map((x) => '<span>' + esc(x.l) + '</span>').join('') + '</div></div>';
  }
  function patriCard(d) {
    const g = d.patri; if (!g) return '';
    const sube = g.dM >= 0;
    return '<div class="ini-c pco"><h3>¿Dónde está la ganancia?' + (d.resTab ? '<button type="button" data-inc="' + d.resTab + '">Ver detalle ›</button>' : '') + '</h3>' +
      '<div class="ini-g2"><div><small>Mercadería al empezar el mes</small><b>' + money(g.i) + '</b></div><div><small>Mercadería hoy</small><b>' + money(g.fin) + '</b></div></div>' +
      '<div class="ini-gx' + (sube ? '' : ' baja') + '">' + (sube ? 'Creció ' : 'Bajó ') + money(Math.abs(g.dM)) + (g.pc != null ? ' (' + (g.pc > 0 ? '+' : '') + g.pc + '%)' : '') +
      '<small>' + (sube ? 'Esa parte de la ganancia está en las góndolas, no en la caja.' : 'Vendiste más mercadería de la que repusiste.') + '</small></div></div>';
  }
  function lista(t, l, vacio, link) {
    return '<div class="ini-c"><h3>' + esc(t) + (link ? '<button type="button" data-inc="' + link[0] + '">' + esc(link[1]) + ' ›</button>' : '') + '</h3>' +
      (l.length ? l.map((x) => '<div class="ln"><span>' + esc(x.n) + '</span><b' + (x.neg ? ' class="neg"' : '') + '>' + esc(x.q) + '</b></div>').join('') : '<div class="vac">' + esc(vacio) + '</div>') + '</div>';
  }
  function masCards(d) {
    const c = [];
    if (d.bajos) c.push(lista('Poco stock', d.bajos, 'Todo el stock está al día.', [d.stkTab || 'stk', 'Ver todo']));
    if (d.top) c.push(lista('Lo más vendido hoy', d.top, 'Todavía no hay ventas hoy.'));
    if (d.ultimas) c.push(lista('Últimas ventas', d.ultimas, 'Todavía no hay ventas hoy.', [d.venta[0], 'Ir a la caja']));
    return c.length ? '<div class="ini-more pco">' + c.join('') + '</div>' : '';
  }
  return { draw };
}
