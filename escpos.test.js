import test from 'node:test';
import assert from 'node:assert/strict';
import { limpiar, cortar, fila, ticketEscpos, comandaEscpos } from './escpos.js';

// Texto impreso: saca los comandos (ESC/GS + 2 bytes; el corte GS V lleva 3) y deja letras y saltos.
const texto = (u8) => { let s = ''; for (let i = 0; i < u8.length; i++) { const b = u8[i]; if (b === 0x1b || b === 0x1d) { i += u8[i + 1] === 0x56 ? 3 : 2; continue; } if (b === 0x0a || (b >= 0x20 && b < 0x7f)) s += String.fromCharCode(b); else s += '·'; } return s; };

test('limpiar deja la ñ y las tildes, y saca emojis', () => {
  assert.equal(limpiar('🔥 Ñoquis ¡caseros! Álvarez'), 'Ñoquis ¡caseros! Alvarez');
});
test('cortar no pasa del ancho y no parte palabras', () => {
  const r = cortar('Fernet Branca 750 ml con Coca-Cola de 2,25 litros', 16);
  assert.ok(r.every((l) => l.length <= 16)); assert.equal(r.join(' '), 'Fernet Branca 750 ml con Coca-Cola de 2,25 litros');
});
test('fila alinea el importe a la derecha', () => {
  assert.deepEqual(fila('TOTAL', '$1.500', 20), ['TOTAL         $1.500']);
  const r = fila('Un producto con un nombre bastante largo', '$12.000', 20);
  assert.ok(r.every((l) => l.length <= 20)); assert.ok(r[r.length - 1].endsWith('$12.000'));
});
test('ticket con ñ en la tabla 437, total y corte de papel', () => {
  const u = ticketEscpos({ tienda: 'La Ñata', fecha: new Date(2026, 11, 19, 20, 30), lineas: [{ n: 'Yerba mate 1 kg', q: 2, u: 4500 }, { n: 'Queso', q: 0.35, u: 9800, w: true }], dsc: { t: 'Promo', m: 500 }, tot: 11930, pago: 'Efectivo', paga: 20000, vuelto: 8070 }, { w: 58, pie: 'Gracias' });
  assert.deepEqual(Array.from(u.slice(0, 5)), [0x1b, 0x40, 0x1b, 0x74, 0x00]);
  assert.ok(Array.from(u).includes(0xa5));
  const t = texto(u);
  assert.match(t, /TOTAL\s+\$11\.930/); assert.match(t, /Vuelto\s+\$8\.070/); assert.match(t, /0,350 kg x \$9\.800\/kg/);
  t.split('\n').forEach((l) => assert.ok(l.length <= 32, l));
  assert.deepEqual(Array.from(u.slice(-4)), [0x1d, 0x56, 0x42, 0x00]);
});
test('ticket de 80 mm usa 48 columnas', () => {
  const t = texto(ticketEscpos({ tienda: 'X', lineas: [{ n: 'A', q: 1, u: 100 }], tot: 100 }, { w: 80 }));
  assert.ok(t.split('\n').some((l) => l.length === 48));
});
test('comanda sin precios, con aclaraciones en mayúscula', () => {
  const t = texto(comandaEscpos({ id: 'abcd1234', tipo: 'mesa', mesa: '5', at: Date.now(), it: [{ n: 'Milanesa', q: 2, x: 'sin sal, con papas' }], nota: 'apurado' }, { w: 58 }));
  assert.match(t, /MESA 5/); assert.match(t, /2 x Milanesa/); assert.match(t, /SIN SAL/); assert.match(t, /APURADO/); assert.doesNotMatch(t, /\$/);
});

import { versionAndroid, versionDeRelease } from './app-nativa.js';
test('versión de la app de Android y de la release', () => {
  assert.equal(versionAndroid('Mozilla/5.0 (Linux; Android 14) Chrome/131 Mobile Safari/537.36 PekeronApp/27'), 27);
  assert.equal(versionAndroid('Mozilla/5.0 Chrome/131'), 0);
  assert.equal(versionDeRelease('Apps de Pekeron · versión 31'), 31);
});
