// Tickets y comandas en el idioma propio de las tiketeras (ESC/POS), para mandarlos directo por Bluetooth
// desde la app de Android, sin la ventana de impresión. Texto plano en la tabla de caracteres 437,
// que traen casi todas las tiketeras y tiene la ñ y las vocales con tilde.

const ESC = 0x1b, GS = 0x1d;
// Letras que no son ASCII → su byte en la tabla 437. Lo que no está se escribe sin tilde o se saca (emojis).
const T437 = { 'á': 0xa0, 'é': 0x82, 'í': 0xa1, 'ó': 0xa2, 'ú': 0xa3, 'ñ': 0xa4, 'Ñ': 0xa5, 'ü': 0x81, 'Ü': 0x9a, 'É': 0x90, '¡': 0xad, '¿': 0xa8, '°': 0xf8, 'º': 0xa7, 'ª': 0xa6, '×': 0x78 };

export function limpiar(s) {
  return String(s == null ? '' : s).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...').replace(/[\u00a0\u202f]/g, ' ')
    .split('').map((ch) => (ch.charCodeAt(0) < 128 || T437[ch] ? ch : ch.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))).join('')
    .replace(/[^\x20-\x7e\n\u00a0-\u00ff]/g, '').split('').filter((ch) => ch.charCodeAt(0) < 128 || T437[ch]).join('').replace(/ {2,}/g, ' ').trim();
}

function bytes(s) {
  const out = [];
  for (const ch of s) { const c = ch.charCodeAt(0); out.push(c < 128 ? c : T437[ch] || 0x3f); }
  return out;
}

// Corta un texto en renglones de n letras, sin partir palabras si se puede.
export function cortar(s, n) {
  const r = []; let l = '';
  limpiar(s).split(' ').forEach((p) => {
    while (p.length > n) { if (l) { r.push(l); l = ''; } r.push(p.slice(0, n)); p = p.slice(n); }
    if (!p) return;
    if (!l) l = p; else if ((l + ' ' + p).length <= n) l += ' ' + p; else { r.push(l); l = p; }
  });
  if (l) r.push(l);
  return r.length ? r : [''];
}
// Texto a la izquierda y valor a la derecha; si no entran juntos, el valor va en el renglón de abajo.
export function fila(a, b, n) {
  a = limpiar(a); b = limpiar(b);
  if (!b) return cortar(a, n);
  if (a.length + b.length + 1 <= n) return [a + ' '.repeat(n - a.length - b.length) + b];
  const r = cortar(a, n), u = r[r.length - 1];
  if (u.length + b.length + 1 <= n) { r[r.length - 1] = u + ' '.repeat(n - u.length - b.length) + b; return r; }
  r.push(' '.repeat(Math.max(0, n - b.length)) + b); return r;
}

function hoja(w) {
  const cols = w === 80 ? 48 : 32, out = [ESC, 0x40, ESC, 0x74, 0x00];
  const api = {
    cols,
    alin(a) { out.push(ESC, 0x61, a === 'c' ? 1 : a === 'd' ? 2 : 0); return api; },
    negrita(on) { out.push(ESC, 0x45, on ? 1 : 0); return api; },
    tam(x) { out.push(GS, 0x21, x === 2 ? 0x11 : x === 'alto' ? 0x01 : 0x00); return api; },
    lineas(ls) { ls.forEach((l) => { out.push(...bytes(l), 0x0a); }); return api; },
    raya() { return api.lineas(['-'.repeat(cols)]); },
    fin() { out.push(0x0a, 0x0a, 0x0a, 0x0a, GS, 0x56, 0x42, 0x00); return new Uint8Array(out); }
  };
  return api;
}

const pesos = (n) => '$' + Math.round(n || 0).toLocaleString('es-AR');
const kg = (q) => (Math.round(q * 1000) / 1000).toLocaleString('es-AR', { minimumFractionDigits: q < 1 ? 3 : 0, maximumFractionDigits: 3 }) + ' kg';

// Mismos datos que ticketHtml (ticket.js).
export function ticketEscpos(t, c) {
  const h = hoja(c.w), n = h.cols, f = t.fecha || new Date();
  const fe = f.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' + f.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  h.alin('c').negrita(1).tam(2).lineas(cortar(t.tienda || '', n / 2)).tam(0).negrita(0);
  if (t.dir) h.lineas(cortar(t.dir, n));
  if (t.tel) h.lineas(cortar('Tel: ' + t.tel, n));
  h.alin('i').raya().lineas(fila(fe, t.nro ? 'N° ' + t.nro : '', n));
  if (t.atendio) h.lineas(cortar('Atendió: ' + t.atendio, n));
  if (t.cliente) h.lineas(cortar('Cliente: ' + t.cliente, n));
  h.raya();
  (t.lineas || []).forEach((l) => {
    const tot = Math.round(l.q * l.u);
    h.negrita(1).lineas(cortar(l.n, n)).negrita(0);
    h.lineas(fila('  ' + (l.w ? kg(l.q) + ' x ' + pesos(l.u) + '/kg' : l.q !== 1 ? l.q + ' x ' + pesos(l.u) : ''), pesos(tot), n));
  });
  h.raya();
  if (t.dsc && t.dsc.m) h.lineas(fila('Descuento' + (t.dsc.t ? ' (' + t.dsc.t + ')' : ''), '-' + pesos(t.dsc.m), n));
  if (t.rec && t.rec.m) h.lineas(fila(String(t.rec.t || 'Recargo'), '+' + pesos(t.rec.m), n));
  if (t.env) h.lineas(fila('Envío', pesos(t.env), n));
  h.negrita(1).tam('alto').lineas(fila('TOTAL', pesos(t.tot), n)).tam(0).negrita(0);
  if (t.pago) h.lineas(fila('Pago', t.pago, n));
  if (t.paga > 0) h.lineas(fila('Paga con', pesos(t.paga), n)).lineas(fila('Vuelto', pesos(t.vuelto || 0), n));
  h.raya().alin('c');
  if (c.pie) h.lineas(cortar(c.pie, n));
  h.lineas(cortar('Comprobante no válido como factura', n));
  return h.fin();
}

// Mismos datos que comandaHtml (ticket.js): letra grande y sin precios.
const TIPO = { mesa: 'MESA', env: 'ENVÍO', ret: 'RETIRA' };
export function comandaEscpos(p, c) {
  const h = hoja(c.w), n = h.cols, g = n / 2, f = new Date(p.at || Date.now());
  const hora = f.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  h.alin('c').negrita(1).tam(2).lineas(cortar((TIPO[p.tipo] || 'PEDIDO') + (p.tipo === 'mesa' ? ' ' + (p.mesa || '') : ''), g)).tam(0);
  h.alin('i').lineas(fila('#' + String(p.id || '').slice(-4).toUpperCase() + ' - ' + hora, p.min ? 'en ' + p.min + ' min' : '', n)).negrita(0);
  if (p.cl || p.tel) h.lineas(cortar((p.cl || '') + (p.tel ? ' - ' + p.tel : ''), n));
  if (p.dir) h.negrita(1).lineas(cortar(p.dir, n)).negrita(0);
  h.raya();
  (p.it || []).forEach((l) => {
    h.negrita(1).tam(2).lineas(cortar((l.w ? kg(l.q) : l.q + ' x') + ' ' + (l.b || l.n), g)).tam(0);
    if (l.x) String(l.x).split(', ').forEach((o) => h.lineas(cortar('  ' + o.toUpperCase(), n)));
    h.negrita(0);
  });
  if (p.nota) h.raya().negrita(1).tam('alto').lineas(cortar(String(p.nota).toUpperCase(), n)).tam(0).negrita(0);
  h.raya().alin('c').lineas(cortar((p.pago || '') + (p.pag ? ' - PAGADO' : ''), n));
  return h.fin();
}

export function aBase64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
