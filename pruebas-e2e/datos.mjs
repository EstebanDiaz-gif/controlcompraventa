// Arma una tienda de prueba (stock) y su resumen con catpub.js. Uso: node datos.mjs > /tmp/cat-datos.json
import { armar, planear } from '../catpub.js';
import { readFileSync } from 'node:fs';
const foto = 'data:image/jpeg;base64,' + readFileSync(process.argv[2] || '/tmp/foto.jpg').toString('base64');
const stock = {
  'zr1|38': { n: 'Zapatilla Run', s: 'ZR1', z: '38', q: 2, pn: 50000, c: 30000, cat: 'Calzado', img: foto },
  'zr1|39': { n: 'Zapatilla Run', s: 'ZR1', z: '39', q: 5, pn: 50000, c: 30000 },
  'zr1|40': { n: 'Zapatilla Run', s: 'ZR1', z: '40', q: 0, pn: 50000 },
  'remera|m': { n: 'Remera Lisa', z: 'M', q: 1, pn: 9000, c: 4000, cat: 'Remeras', img: foto },
  'buzo': { n: 'Buzo Canguro', q: 6, pn: 32000, pm: 27000, mm: 3, cat: 'Buzos', d: 'Frisa', img: foto },
  'oculto': { n: 'Producto Oculto', q: 3, pn: 1000, oh: true },
  'local': { n: 'Gorra Solo Local', q: 4, pn: 7000, nf: true, cat: 'Accesorios' },
};
const lista = Object.entries(stock).map(([id, x]) => Object.assign({ id }, x));
const p = planear(armar(lista), null, 1, { q: false });
const db = { 'stores/t1/public/info': { enabled: true, name: 'Tienda Prueba', wa: '5493810000000', slug: 'prueba', mode: 'wa' } };
for (const [id, x] of Object.entries(stock)) db['stores/t1/stock/' + id] = x;
const resumen = {};
for (const [id, d] of p.escribir) resumen['stores/t1/public/' + id] = d;
resumen['stores/t1/public/cat'] = p.cabecera;
console.log(JSON.stringify({ db, resumen }));
