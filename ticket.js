// Ticket para tiketera (impresora térmica de 58 u 80 mm) conectada a la compu.
// Se imprime con el diálogo de impresión del navegador: la primera vez se elige la tiketera y Chrome la recuerda.
// La configuración es de cada equipo (localStorage), porque la tiketera está conectada a esa compu.

import { ticketEscpos, comandaEscpos, aBase64 } from './escpos.js';

// App de Pekeron (Android o Windows): imprime directo en la tiketera, sin la ventana de impresión.
// En el navegador (y en iPhone) no hay app y se imprime como siempre.
//   Windows: window.pekeronNativo = { tipo: 'windows', impresoras(), imprimirHtml({ html, ancho, alto, impresora }) }
//   Android: plugin Tiketera de Capacitor = { listar() → { lista: [{ nombre, mac }] }, imprimir({ mac, datos }) }
export function nativo() {
  if (typeof window === 'undefined') return null;
  if (window.pekeronNativo && window.pekeronNativo.tipo === 'windows') return window.pekeronNativo;
  const C = window.Capacitor;
  if (C && C.isNativePlatform && C.isNativePlatform()) {
    const T = (C.Plugins && C.Plugins.Tiketera) || (C.registerPlugin && C.registerPlugin('Tiketera'));
    if (T) return { tipo: 'android', T };
  }
  return null;
}
const KEY = 'pk_tk';
// puesto: esta compu imprime los tickets que mandan los celulares; remoto: este equipo los manda a la compu en vez de imprimir.
const DEF = { w: 58, auto: false, pie: '¡Gracias por tu compra!', puesto: false, remoto: false, com: false, imp: '', bt: '', btn: '' };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function tkConfig() {
  // Imprimir desde el celu en la compu (puesto / remoto) está pausado: se fuerza apagado aunque haya quedado guardado.
  let c; try { c = Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { c = Object.assign({}, DEF); }
  c.puesto = false; c.remoto = false; return c;
}
export function tkGuardar(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} }

const pesos = (n) => '$' + Math.round(n || 0).toLocaleString('es-AR');
const kg = (q) => (Math.round(q * 1000) / 1000).toLocaleString('es-AR', { minimumFractionDigits: q < 1 ? 3 : 0, maximumFractionDigits: 3 }) + ' kg';
const fila = (a, b, cls) => '<div class="f' + (cls ? ' ' + cls : '') + '"><span>' + a + '</span><b>' + b + '</b></div>';

// t = { tienda, dir, tel, fecha (Date), atendio, nro, lineas:[{n,q,u,w}], dsc:{t,m}, env, tot, pago, paga, vuelto, cliente }
export function ticketHtml(t, cfg) {
  const c = cfg || tkConfig(), ancho = c.w === 80 ? 72 : 48, f = t.fecha || new Date();
  const fe = f.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' + f.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  let h = '<div class="c big">' + esc(t.tienda || '') + '</div>';
  if (t.dir) h += '<div class="c">' + esc(t.dir) + '</div>';
  if (t.tel) h += '<div class="c">Tel: ' + esc(t.tel) + '</div>';
  h += '<hr>' + fila(fe, t.nro ? 'N° ' + esc(t.nro) : '') + (t.atendio ? '<div>Atendió: ' + esc(t.atendio) + '</div>' : '') + (t.cliente ? '<div>Cliente: ' + esc(t.cliente) + '</div>' : '') + '<hr>';
  (t.lineas || []).forEach((l) => {
    const tot = Math.round(l.q * l.u);
    h += '<div class="n">' + esc(l.n) + '</div>' + fila(l.w ? kg(l.q) + ' x ' + pesos(l.u) + '/kg' : (l.q !== 1 ? l.q + ' x ' + pesos(l.u) : ''), pesos(tot), 'd');
  });
  h += '<hr>';
  if (t.dsc && t.dsc.m) h += fila('Descuento' + (t.dsc.t ? ' (' + esc(t.dsc.t) + ')' : ''), '-' + pesos(t.dsc.m));
  if (t.rec && t.rec.m) h += fila(esc(String(t.rec.t || 'Recargo').replace(/^\S+\s/, '')), '+' + pesos(t.rec.m));
  if (t.env) h += fila('Envío', pesos(t.env));
  h += fila('TOTAL', pesos(t.tot), 'tot');
  if (t.pago) h += fila('Pago', esc(t.pago));
  if (t.paga > 0) h += fila('Paga con', pesos(t.paga)) + fila('Vuelto', pesos(t.vuelto || 0));
  h += '<hr>' + (c.pie ? '<div class="c">' + esc(c.pie) + '</div>' : '') + '<div class="c chico">Comprobante no válido como factura</div>';
  return '<!doctype html><html><head><meta charset="utf-8"><title>Ticket</title><style>' +
    '@page{size:' + c.w + 'mm 200mm;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#000}' +
    'body{width:' + ancho + 'mm;margin:0 auto;padding:2mm 0 6mm;font:' + (c.w === 80 ? 13 : 11.5) + 'px/1.3 "Courier New",ui-monospace,monospace;-webkit-print-color-adjust:exact}' +
    '.c{text-align:center}.big{font-size:1.35em;font-weight:900;margin-bottom:1mm}.chico{font-size:.85em;margin-top:1mm}' +
    'hr{border:0;border-top:1px dashed #000;margin:1.5mm 0}.f{display:flex;justify-content:space-between;gap:2mm}.f b{white-space:nowrap}' +
    '.n{font-weight:700;margin-top:.8mm;word-break:break-word}.d span{padding-left:2mm}.tot{font-size:1.3em;font-weight:900;margin:1mm 0}' +
    '</style></head><body>' + h + '</body></html>';
}

// Comanda para la cocina: letra grande, lo que hay que preparar y las aclaraciones bien visibles. Sin precios.
// p = pedido (stores/{sid}/pedidos): { id, tipo, mesa, cl, tel, dir, nota, it: [{ n, q, w, x }], at, min }
const TIPO = { mesa: 'MESA', env: 'ENVÍO', ret: 'RETIRA' };
export const codPedido = (id) => String(id || '').slice(-4).toUpperCase();
export function comandaHtml(p, cfg) {
  const c = cfg || tkConfig(), ancho = c.w === 80 ? 72 : 48, f = new Date(p.at || Date.now());
  const hora = f.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  let h = '<div class="c big">' + (TIPO[p.tipo] || 'PEDIDO') + (p.tipo === 'mesa' ? ' ' + esc(p.mesa || '') : '') + '</div>' +
    '<div class="f"><span>#' + esc(codPedido(p.id)) + ' · ' + hora + '</span><b>' + (p.min ? 'en ' + p.min + ' min' : '') + '</b></div>' +
    '<div>' + esc(p.cl || '') + (p.tel ? ' · ' + esc(p.tel) : '') + '</div>' + (p.dir ? '<div class="n">' + esc(p.dir) + '</div>' : '') + '<hr>';
  (p.it || []).forEach((l) => {
    h += '<div class="it"><b>' + (l.w ? kg(l.q) : l.q + ' x') + '</b> ' + esc(l.b || l.n) + '</div>' + (l.x ? '<div class="op">' + esc(l.x).replace(/, /g, '<br>') + '</div>' : '');
  });
  if (p.nota) h += '<hr><div class="nota">' + esc(p.nota) + '</div>';
  h += '<hr><div class="c chico">' + esc(p.pago || '') + (p.pag ? ' · PAGADO' : '') + '</div>';
  return '<!doctype html><html><head><meta charset="utf-8"><title>Comanda</title><style>' +
    '@page{size:' + c.w + 'mm 200mm;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#000}' +
    'body{width:' + ancho + 'mm;margin:0 auto;padding:2mm 0 8mm;font:' + (c.w === 80 ? 14 : 12.5) + 'px/1.3 "Courier New",ui-monospace,monospace;-webkit-print-color-adjust:exact}' +
    '.c{text-align:center}.big{font-size:2em;font-weight:900;margin-bottom:1mm;letter-spacing:.04em}.chico{font-size:.9em}' +
    'hr{border:0;border-top:1px dashed #000;margin:1.5mm 0}.f{display:flex;justify-content:space-between;gap:2mm;font-weight:700}' +
    '.it{font-size:1.35em;font-weight:900;margin-top:1.5mm;word-break:break-word}.op{font-size:1.15em;font-weight:700;padding-left:4mm;text-transform:uppercase}' +
    '.n{font-weight:700}.nota{font-size:1.2em;font-weight:900;text-transform:uppercase}' +
    '</style></head><body>' + h + '</body></html>';
}
export function imprimirComanda(p, cfg) { const c = cfg || tkConfig(); if (porBluetooth(() => comandaEscpos(p, c), c)) return; imprimirHtml(comandaHtml(p, c), c); }

// Imprime con un iframe oculto (no abre ventanas nuevas, así el navegador no lo bloquea).
export function imprimirTicket(t, cfg) { const c = cfg || tkConfig(); if (porBluetooth(() => ticketEscpos(t, c), c)) return; imprimirHtml(ticketHtml(t, c), c); }

// App de Android: manda el ticket por Bluetooth a la tiketera elegida (la primera vez pide elegirla).
function porBluetooth(armar, c) {
  const N = nativo(); if (!N || N.tipo !== 'android') return false;
  const mandar = (mac) => N.T.imprimir({ mac, datos: aBase64(armar()) })
    .catch((e) => alert('No se pudo imprimir en la tiketera: ' + ((e && e.message) || e) + '\n\nRevisá que esté prendida, con papel y cerca del equipo.'));
  if (c.bt) mandar(c.bt);
  else elegirBluetooth((d) => { c.bt = d.mac; c.btn = d.nombre; const g = tkConfig(); g.bt = d.mac; g.btn = d.nombre; tkGuardar(g); mandar(d.mac); });
  return true;
}
// Lista las tiketeras Bluetooth emparejadas con el equipo para elegir una.
export function elegirBluetooth(cb) {
  const N = nativo(); if (!N || N.tipo !== 'android') return;
  N.T.listar().then((r) => {
    const L = (r && r.lista) || [];
    const old = document.getElementById('tkbt'); if (old) old.remove();
    const d = document.createElement('div'); d.id = 'tkbt';
    d.style.cssText = 'position:fixed;inset:0;z-index:96;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px';
    d.innerHTML = '<div style="background:var(--bg,#fff);color:var(--ink,#111);width:100%;max-width:420px;max-height:90vh;overflow:auto;border-radius:20px;padding:18px 16px">' +
      '<b style="font-size:18px">Elegí tu tiketera</b>' +
      (L.length ? L.map((x, i) => '<button type="button" data-bt="' + i + '" style="display:block;width:100%;text-align:left;margin-top:8px;padding:12px;border-radius:12px;border:1px solid rgba(0,0,0,.15);background:transparent;font:inherit;cursor:pointer"><b>' + esc(x.nombre || 'Sin nombre') + '</b><small style="display:block;opacity:.6">' + esc(x.mac) + '</small></button>').join('')
        : '<div class="k" style="margin-top:8px">No hay ninguna impresora emparejada. Prendé la tiketera, andá a los <b>Ajustes de Bluetooth</b> del equipo, emparejala (la clave suele ser 0000 o 1234) y volvé a probar.</div>') +
      '<button type="button" class="x" data-btx="1" style="display:block;margin:14px auto 0">Cancelar</button></div>';
    document.body.appendChild(d);
    d.addEventListener('click', (e) => { const b = e.target.closest('[data-bt]'); if (b) { d.remove(); cb(L[+b.dataset.bt]); } else if (e.target === d || e.target.closest('[data-btx]')) d.remove(); });
  }).catch((e) => alert('No pude ver las impresoras Bluetooth: ' + ((e && e.message) || e)));
}
function imprimirHtml(html, cfg) {
  const old = document.getElementById('tkframe'); if (old) old.remove();
  const fr = document.createElement('iframe'); fr.id = 'tkframe';
  fr.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
  document.body.appendChild(fr);
  const c = cfg || tkConfig(), d = fr.contentWindow.document; d.open(); d.write(html); d.close();
  setTimeout(() => { try {
    // El largo de la hoja = el largo del ticket (si no, la tiketera tira papel de más o achica la letra).
    const mm = Math.ceil(d.body.scrollHeight * 25.4 / 96) + 8, st = d.createElement('style');
    st.textContent = '@page{size:' + c.w + 'mm ' + Math.max(40, mm) + 'mm;margin:0}'; d.head.appendChild(st);
    const N = nativo();
    if (N && N.tipo === 'windows') {
      N.imprimirHtml({ html: '<!doctype html>' + d.documentElement.outerHTML, ancho: c.w, alto: Math.max(40, mm), impresora: c.imp || '' })
        .then((r) => { if (r && r.ok === false) alert('No se pudo imprimir: ' + (r.err || 'revisá la impresora') + '. Revisá en 🧾 Tiketera que esté elegida la tiketera.'); })
        .catch((e) => alert('No se pudo imprimir: ' + ((e && e.message) || e)));
      return;
    }
    fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { alert('No pude imprimir el ticket: ' + (e && e.message)); } }, 250);
}

// Ventana de configuración de la tiketera (ancho del papel, imprimir sola al cobrar, mensaje al pie, prueba).
export function abrirTiketera(ejemplo, onGuardar) {
  const c = tkConfig(), N = nativo(), old = document.getElementById('tkdlg'); if (old) old.remove();
  const d = document.createElement('div'); d.id = 'tkdlg';
  d.style.cssText = 'position:fixed;inset:0;z-index:95;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px';
  const seg = [58, 80].map((w) => '<button type="button" data-tkw="' + w + '" style="flex:1;border:0;border-radius:10px;padding:10px 6px;font:inherit;font-weight:700;cursor:pointer">' + w + ' mm</button>').join('');
  d.innerHTML = '<div style="background:var(--bg,#fff);color:var(--ink,#111);width:100%;max-width:440px;max-height:92vh;overflow:auto;border-radius:20px;padding:18px 16px">' +
    '<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:19px">🧾 Tiketera</b><button type="button" class="x" data-tkx="1">Cerrar</button></div>' +
    (N ? '' : '<div class="k" style="margin-top:4px">Para la tiketera conectada a esta compu. La primera vez, en la ventana de impresión elegí tu tiketera como impresora: después Chrome la recuerda. Para que imprima directo, sin esa ventana, usá la app de Pekeron para Windows o Android.</div>') +
    (N && N.tipo === 'windows' ? '<label style="margin-top:12px">Impresora</label><select id="tkimp"><option value="">La predeterminada de Windows</option></select><div class="k" style="margin-top:4px">Imprime directo, sin la ventana de impresión.</div>' : '') +
    (N && N.tipo === 'android' ? '<label style="margin-top:12px">Tiketera Bluetooth</label><div style="display:flex;gap:8px;align-items:center"><b id="tkbtn" style="flex:1">' + (c.btn ? esc(c.btn) : 'Sin elegir') + '</b><button type="button" class="go alt" id="tkbtb" style="width:auto;margin:0;padding:8px 14px">Elegir</button></div><div class="k" style="margin-top:4px">Imprime directo, sin la ventana de impresión. Primero emparejala en los ajustes de Bluetooth del equipo.</div>' : '') +
    '<label style="margin-top:12px">Ancho del papel</label><div style="display:flex;gap:6px;background:var(--card,#f4f3f0);padding:5px;border-radius:14px">' + seg + '</div>' +
    '<div class="k" style="margin-top:4px">La más común es la de 58 mm (rollo angosto). La de 80 mm es la del rollo ancho.</div>' +
    '<label style="display:flex;gap:10px;align-items:center;margin-top:14px;font-weight:600"><input id="tkauto" type="checkbox" style="width:auto;margin:0"' + (c.auto ? ' checked' : '') + '> Imprimir el ticket solo, cada vez que cobro</label>' +

    '<label style="display:flex;gap:10px;align-items:flex-start;margin-top:12px;font-weight:600"><input id="tkcom" type="checkbox" style="width:auto;margin:3px 0 0"' + (c.com ? ' checked' : '') + '><span>Imprimir la comanda sola cuando se acepta un pedido<small style="display:block;font-weight:400;opacity:.7;margin-top:2px">Activalo solo en la compu que tiene la tiketera: imprime los pedidos que se aceptan desde cualquier celu del equipo.</small></span></label>' +
    '<label style="margin-top:12px">Mensaje al pie del ticket</label><input id="tkpie" maxlength="60" value="' + esc(c.pie) + '">' +
    '<button type="button" class="go" id="tkpr" style="margin-top:14px">Imprimir ticket de prueba</button>' +
    '<button type="button" class="go alt" id="tkok" style="margin-top:8px">Guardar</button></div>';
  document.body.appendChild(d);
  const $ = (id) => d.querySelector('#' + id);
  let w = c.w;
  const marcar = () => d.querySelectorAll('[data-tkw]').forEach((b) => { const on = +b.dataset.tkw === w; b.style.background = on ? 'var(--btn,#1D3FAF)' : 'transparent'; b.style.color = on ? 'var(--btnink,#fff)' : 'var(--ink,#111)'; });
  let bt = c.bt, btn = c.btn;
  const leer = () => ({ w, auto: $('tkauto').checked, com: $('tkcom').checked, pie: $('tkpie').value.trim(), puesto: false, remoto: false, imp: $('tkimp') ? $('tkimp').value : c.imp, bt, btn });
  if ($('tkimp')) N.impresoras().then((L) => { const s = $('tkimp'); (L || []).forEach((p) => { const o = document.createElement('option'); o.value = p.nombre; o.textContent = p.nombre + (p.def ? ' (predeterminada)' : ''); s.appendChild(o); }); s.value = c.imp || ''; }).catch(() => {});
  if ($('tkbtb')) $('tkbtb').onclick = () => elegirBluetooth((x) => { bt = x.mac; btn = x.nombre; $('tkbtn').textContent = x.nombre || x.mac; });
  d.addEventListener('click', (e) => {
    if (e.target === d || e.target.closest('[data-tkx]')) { d.remove(); return; }
    const b = e.target.closest('[data-tkw]'); if (b) { w = +b.dataset.tkw; marcar(); }
  });
  $('tkpr').onclick = () => { const cf = leer(); tkGuardar(cf); if (onGuardar) onGuardar(cf, ejemplo); else imprimirTicket(ejemplo, cf); };
  $('tkok').onclick = () => { tkGuardar(leer()); d.remove(); if (onGuardar) onGuardar(tkConfig()); };
  marcar();
  return d;
}
