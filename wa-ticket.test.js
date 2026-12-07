import test from 'node:test';
import assert from 'node:assert/strict';
import { cfgWt, textoTicket, waNumero, numeroOk, PIE_WT } from './wa-ticket.js';

test('config por defecto: prendido, con catálogo y despedida', () => {
  assert.deepEqual(cfgWt(null), { on: true, cat: true, pie: PIE_WT });
  assert.deepEqual(cfgWt({ wtk: { on: false, cat: false, pie: '' } }), { on: false, cat: false, pie: '' });
});

test('números de WhatsApp argentinos', () => {
  assert.equal(waNumero('381 555 1234'), '5493815551234');
  assert.equal(waNumero('0381 15 555 1234'), '5493815551234');
  assert.equal(waNumero('+54 9 381 555-1234'), '5493815551234');
  assert.equal(waNumero('54 381 5551234'), '5493815551234');
  assert.ok(numeroOk('3815551234'));
  assert.ok(!numeroOk('555 1234'));
});

test('mensaje con el local, los productos, el total y el catálogo', () => {
  const t = { tienda: 'Burguers Norte', fecha: new Date(2026, 10, 30, 14, 5), lineas: [{ n: 'Hamburguesa doble', q: 2, u: 6000 }, { n: 'Asado', q: 0.75, u: 8000, w: true }],
    dsc: { t: 'Efectivo 10%', m: 1800 }, env: 1000, tot: 17200, pago: 'Efectivo' };
  const m = textoTicket(t, { pie: '¡Gracias!', link: 'https://pekeronapp.com/burguers', nombre: 'Carolina Díaz' });
  assert.match(m, /^\*Burguers Norte\*\n¡Hola Carolina! 🧾 Tu compra del 30\/11\/2026 14:05/);
  assert.match(m, /• 2 x Hamburguesa doble — \$12\.000/);
  assert.match(m, /• Asado \(0,750 kg\) — \$6\.000/);
  assert.match(m, /Descuento \(Efectivo 10%\): -\$1\.800/);
  assert.match(m, /Envío: \$1\.000/);
  assert.match(m, /\*Total: \$17\.200\*\nPago: Efectivo\n\n¡Gracias!\n\n🛍️ .*https:\/\/pekeronapp\.com\/burguers$/);
  const sin = textoTicket(t, {});
  assert.ok(!/catálogo/.test(sin) && !/Hola/.test(sin));
});

import { revLink } from './resenas.js';
test('reseñas: link de Google', () => {
  assert.equal(revLink('ChIJN1t_tDeuEmsRUsoyG83frY4'), 'https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4');
  assert.equal(revLink('g.page/r/CV-R1dQUijMSEB0/review'), 'https://g.page/r/CV-R1dQUijMSEB0/review');
  assert.equal(revLink('https://maps.app.goo.gl/abc123'), 'https://maps.app.goo.gl/abc123');
  assert.equal(revLink('https://evil.com/g.page'), '');
  assert.equal(revLink('javascript:alert(1)'), '');
  assert.equal(revLink(''), '');
  const t = { tienda: 'X', fecha: new Date(2026, 0, 1), lineas: [{ n: 'A', q: 1, u: 100 }], tot: 100 };
  assert.match(textoTicket(t, { rev: 'https://g.page/r/abc/review' }), /Contanos tu experiencia en Google: https:\/\/g\.page\/r\/abc\/review/);
});
