// Ticket por WhatsApp: después de cobrar, la caja ofrece mandarle la compra al cliente por WhatsApp
// con el nombre del local y, si el negocio quiere, el link del catálogo.
// Config en stores/{sid}/public/info.wtk = { on (mostrar el botón), cat (sumar el link del catálogo), pie (despedida) }.
// Se abre WhatsApp (en el celu o WhatsApp Web) con el mensaje listo: lo manda la persona de la caja.

import { REV_TXT } from './resenas.js';

export const PIE_WT = '¡Gracias por tu compra! 🙌';
export function cfgWt(pub) {
  const w = (pub && pub.wtk) || {};
  return { on: w.on !== false, cat: w.cat !== false, pie: typeof w.pie === 'string' ? w.pie.slice(0, 300) : PIE_WT };
}
const pesos = (n) => '$' + Math.round(n || 0).toLocaleString('es-AR');
const kg = (q) => (Math.round(q * 1000) / 1000).toLocaleString('es-AR', { minimumFractionDigits: q < 1 ? 3 : 0, maximumFractionDigits: 3 }) + ' kg';
const cant = (q) => (Math.round(q * 1000) / 1000).toLocaleString('es-AR', { maximumFractionDigits: 3 });

// t = ticket de la caja { tienda, fecha, cliente, lineas:[{n,q,u,w}], dsc:{t,m}, env, tot, pago } · o = { pie, link, nombre }
export function textoTicket(t, o) {
  o = o || {};
  const f = t.fecha instanceof Date ? t.fecha : new Date(t.fecha || Date.now());
  const fe = f.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' + f.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const nom = String(o.nombre || t.cliente || '').trim().split(/\s+/)[0];
  const L = [];
  L.push('*' + (t.tienda || 'Tu compra') + '*');
  L.push((nom ? '¡Hola ' + nom + '! ' : '') + '🧾 Tu compra del ' + fe);
  L.push('');
  (t.lineas || []).forEach((l) => {
    const tot = Math.round(l.q * l.u);
    L.push(l.w ? '• ' + l.n + ' (' + kg(l.q) + ') — ' + pesos(tot) : '• ' + (l.q !== 1 ? cant(l.q) + ' x ' : '') + l.n + ' — ' + pesos(tot));
  });
  L.push('');
  if (t.dsc && t.dsc.m) L.push('Descuento' + (t.dsc.t ? ' (' + t.dsc.t + ')' : '') + ': -' + pesos(t.dsc.m));
  if (t.env) L.push('Envío: ' + pesos(t.env));
  L.push('*Total: ' + pesos(t.tot) + '*');
  if (t.pago) L.push('Pago: ' + t.pago);
  if (o.pie) { L.push(''); L.push(String(o.pie).trim()); }
  if (o.rev) { L.push(''); L.push(REV_TXT + ': ' + o.rev); }
  if (o.link) { L.push(''); L.push('🛍️ Mirá nuestro catálogo y pedí cuando quieras: ' + o.link); }
  return L.join('\n');
}
// Número para wa.me: con 549 adelante si es un celular argentino de 10 cifras (sin el 0 ni el 15).
export function waNumero(t) {
  let d = String(t || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 12 && d.startsWith('54')) return '549' + d.slice(2); // 54 + característica + número, sin el 9
  if (d.startsWith('0')) d = d.slice(1);
  if (d.length === 12) { // característica (2 a 4 cifras) + 15 + número: se saca el 15
    for (const p of [2, 3, 4]) if (d.substr(p, 2) === '15') { d = d.slice(0, p) + d.slice(p + 2); break; }
  }
  if (d.length === 10) return '549' + d;
  return d;
}
export const numeroOk = (t) => { const d = waNumero(t); return d.length >= 12 && d.length <= 13; };
