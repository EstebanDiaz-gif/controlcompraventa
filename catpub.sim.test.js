// Simulación de la sincronización del catálogo resumido con varios dispositivos (node --test catpub.sim.test.js).
// Una "nube" en memoria hace de Firestore: cada dispositivo tiene su copia del stock (como el listener de la app),
// recibe los cambios de los demás con demora y puede quedarse sin conexión (sus escrituras quedan en cola).
// Tras cada operación se verifica que el resumen publicado sea exactamente el que corresponde al stock de la nube.
import test from 'node:test';
import assert from 'node:assert/strict';
import { armar, unir, crearPublicador } from './catpub.js';

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const copia = (o) => (o == null ? null : JSON.parse(JSON.stringify(o)));

function nube(inicial) {
  const N = { stock: new Map(Object.entries(copia(inicial))), pub: new Map(), lecturas: 0, escrituras: 0, devs: [] };
  N.dispositivo = (nombre, { info = { enabled: true, name: 'T' }, cantidades = false } = {}) => {
    const d = { nombre, online: true, st: new Map(copia([...N.stock])), cola: [], info };
    d.P = crearPublicador({
      espera: 5, vigencia: 10, esperaAjena: () => 30 + Math.floor(Math.random() * 30),
      listo: () => d.online, encendido: () => !!(d.info.enabled && !d.info.susp), info: () => d.info,
      stock: () => [...d.st].map(([id, x]) => Object.assign({ id }, x)), opciones: () => ({ cantidades }),
      leerCabecera: async () => { await dormir(2); N.lecturas++; return copia(N.pub.get('cat') || null); },
      escribir: async (docs, borrar) => {
        await dormir(3);
        if (!d.online) throw Object.assign(new Error('sin conexión'), { code: 'unavailable' });
        for (const [id, x] of docs) { N.pub.set(id, copia(x)); N.escrituras++; }
        for (const id of borrar) { N.pub.delete(id); N.escrituras++; }
      },
    });
    N.devs.push(d);
    return d;
  };
  const subir = async (origen, cambios) => {
    await dormir(2);
    for (const [id, x] of cambios) (x == null ? N.stock.delete(id) : N.stock.set(id, copia(x)));
    for (const d of N.devs) if (d !== origen && d.online) {                      // listener de los demás
      // Como Firestore: el listener entrega el estado VIGENTE del documento en la nube (no el valor viejo que viajaba
      // con el cambio). Antes la simulación podía pisar un valor nuevo con uno anterior y fallar de forma aleatoria.
      setTimeout(() => { for (const [id] of cambios) (N.stock.has(id) ? d.st.set(id, copia(N.stock.get(id))) : d.st.delete(id)); d.P.cambio(false); }, 4);
    }
  };
  // Una operación de la app: escribe en su copia local (como Firestore con caché) y la sube si hay conexión.
  N.hacer = async (d, cambios) => {
    for (const [id, x] of cambios) (x == null ? d.st.delete(id) : d.st.set(id, copia(x)));
    d.P.cambio(true);                                                           // foto con escrituras propias pendientes
    if (d.online) await subir(d, cambios); else d.cola.push(cambios);
  };
  N.desconectar = (d) => { d.online = false; };
  N.conectar = async (d) => {
    d.online = true;
    for (const c of d.cola.splice(0)) await subir(d, c);
    for (const [id, x] of N.stock) d.st.set(id, copia(x));                       // se pone al día con lo de los demás
    for (const id of [...d.st.keys()]) if (!N.stock.has(id)) d.st.delete(id);
    d.P.cambio(true);                                                           // evento "online"
  };
  N.publicado = () => {
    const C = N.pub.get('cat'); if (!C) return null;
    const lista = unir(C, Array.from({ length: C.n }, (_, i) => N.pub.get('cat_d' + i)), Array.from({ length: C.ni }, (_, i) => N.pub.get('cat_i' + i)));
    return { C, lista: lista.map(({ img, ...p }) => p).sort((a, b) => (a.k < b.k ? -1 : 1)) };
  };
  N.esperado = (op = {}) => armar([...N.stock].map(([id, x]) => Object.assign({ id }, x)), op).productos;
  N.calma = () => dormir(160);
  return N;
}

const foto = 'data:image/webp;base64,' + 'Q'.repeat(400);
const base = {
  'zr1|38': { n: 'Zapatilla Run', s: 'ZR1', z: '38', q: 2, pn: 50000, c: 30000, img: foto },
  'zr1|39': { n: 'Zapatilla Run', s: 'ZR1', z: '39', q: 5, pn: 50000, c: 30000 },
  'remera|m': { n: 'Remera', z: 'M', q: 1, pn: 9000, c: 4000 },
  'buzo|l': { n: 'Buzo', z: 'L', q: 6, pn: 32000, pm: 27000, mm: 3, c: 15000 },
  'jean|40': { n: 'Jean', z: '40', q: 3, pn: 42000 },
};

function igual(N, msg, op) {
  const P = N.publicado();
  assert.ok(P, msg + ': hay resumen');
  assert.deepEqual(P.lista, N.esperado(op), msg);
  assert.ok(!JSON.stringify([...N.pub.values()]).match(/"c":|30000|15000|4000\b/), msg + ': sin costos');
}

test('cada operación de stock deja el resumen exacto, con un solo dispositivo publicando', async () => {
  const N = nube(base);
  const caja = N.dispositivo('caja'), celu = N.dispositivo('celular'), compu = N.dispositivo('compu');
  [caja, celu, compu].forEach((d) => d.P.cambio(false));                        // al abrir la app
  await N.calma(); igual(N, 'primera publicación');
  const pasos = [
    ['venta que no agota', caja, [['buzo|l', { ...base['buzo|l'], q: 5 }]]],
    ['venta que agota un talle', celu, [['zr1|38', { ...base['zr1|38'], q: 0 }]]],
    ['devolución que repone el talle', caja, [['zr1|38', { ...base['zr1|38'], q: 1 }]]],
    ['compra de un producto nuevo', compu, [['gorra', { n: 'Gorra', q: 4, pn: 7000, c: 3000 }]]],
    ['compra que suma stock', compu, [['remera|m', { ...base['remera|m'], q: 6 }]]],
    ['cambio de precio en todos los talles', compu, [['zr1|38', { ...base['zr1|38'], q: 1, pn: 55000 }], ['zr1|39', { ...base['zr1|39'], pn: 55000 }]]],
    ['ocultar del catálogo', compu, [['jean|40', { ...base['jean|40'], oh: true }]]],
    ['solo en mi catálogo', compu, [['gorra', { n: 'Gorra', q: 4, pn: 7000, c: 3000, nf: true }]]],
    ['ajuste de stock a cero', caja, [['buzo|l', { ...base['buzo|l'], q: 0 }]]],
    ['eliminar un producto', compu, [['jean|40', null]]],
    ['importación de 40 productos', compu, Array.from({ length: 40 }, (_, i) => ['imp' + i, { n: 'Importado ' + i, q: 2, pn: 1000 + i, c: 500 }])],
    ['traspaso a otra sucursal (sale de esta)', celu, [['remera|m', { ...base['remera|m'], q: 2, tr: 'tr1', c: 4000 }]]],
    ['traspaso recibido', celu, [['buzo|l', { ...base['buzo|l'], q: 3, tr: 'tr2' }]]],
  ];
  for (const [nombre, d, cambios] of pasos) {
    const e0 = N.escrituras;
    await N.hacer(d, cambios); await N.calma();
    igual(N, nombre);
    assert.ok(N.escrituras - e0 <= 3, `${nombre}: ${N.escrituras - e0} escrituras (no se multiplican por 3 dispositivos)`);
  }
  const ventaSilenciosa = N.escrituras;
  await N.hacer(caja, [['zr1|39', { ...base['zr1|39'], q: 1, pn: 55000 }]]); await N.calma();   // quedan 2 en total
  assert.equal(N.escrituras, ventaSilenciosa + 2, 'pasar a "últimas unidades" sí escribe (bloque + cabecera)');
});

test('una venta que no cambia nada visible no escribe en ningún dispositivo', async () => {
  const N = nube(base);
  const a = N.dispositivo('a'), b = N.dispositivo('b');
  a.P.cambio(); await N.calma();
  const e0 = N.escrituras;
  await N.hacer(b, [['zr1|39', { ...base['zr1|39'], q: 4 }]]); await N.calma();
  assert.equal(N.escrituras, e0);
  igual(N, 'sin cambios visibles');
});

test('sin conexión: el resumen se actualiza al volver, sin perder cambios de otros', async () => {
  const N = nube(base);
  const a = N.dispositivo('a'), b = N.dispositivo('b');
  a.P.cambio(); await N.calma();
  N.desconectar(b);
  await N.hacer(b, [['remera|m', { ...base['remera|m'], q: 0 }]]);             // vende la última remera sin internet
  await N.hacer(a, [['buzo|l', { ...base['buzo|l'], pn: 35000 }]]);           // mientras, otro cambia un precio
  await N.calma();
  assert.ok(N.publicado().lista.find((p) => p.k === 'remera'), 'la venta sin conexión todavía no llegó');
  igual(N, 'con b desconectado');
  await N.conectar(b); await N.calma();
  igual(N, 'b reconectado');
  assert.ok(!N.publicado().lista.find((p) => p.k === 'remera'));
  assert.equal(N.publicado().lista.find((p) => p.k === 'buzo').pn, 35000);
});

test('si el dispositivo que vendió se cierra antes de publicar, otro lo corrige', async () => {
  const N = nube(base);
  const a = N.dispositivo('a'), b = N.dispositivo('b');
  a.P.cambio(); await N.calma();
  await N.hacer(a, [['jean|40', null]]);
  a.P.reiniciar(); N.desconectar(a);                                            // se cerró la app al instante
  await N.calma();
  igual(N, 'publicado por el otro dispositivo');
});

test('publicaciones simultáneas de dos dispositivos terminan en el resumen correcto', async () => {
  const N = nube(base);
  const a = N.dispositivo('a'), b = N.dispositivo('b'), c = N.dispositivo('c');
  a.P.cambio(); await N.calma();
  for (let i = 0; i < 15; i++) {                                                // ráfaga cruzada: ventas y compras a la vez
    const d = [a, b, c][i % 3];
    await Promise.all([
      N.hacer(d, [['r' + i, { n: 'Rápido ' + i, q: 1 + (i % 3), pn: 100 + i }]]),
      N.hacer([b, c, a][i % 3], [['zr1|39', { ...base['zr1|39'], q: i % 2 ? 0 : 3 }]]),
    ]);
  }
  await N.calma(); await N.calma(); await N.calma(); await N.calma();
  igual(N, 'tras la ráfaga');
});

test('apagar el catálogo deja la cabecera en on: false y sin productos', async () => {
  const N = nube(base);
  const a = N.dispositivo('a');
  a.P.cambio(); await N.calma();
  a.info = { enabled: false }; a.P.cambio(true); await N.calma();
  const P = N.publicado();
  assert.equal(P.C.on, false); assert.equal(P.lista.length, 0);
});

test('con cantidades activadas el resumen sigue exacto tras cada venta', async () => {
  const N = nube(base);
  const a = N.dispositivo('a', { cantidades: true }), b = N.dispositivo('b', { cantidades: true });
  a.P.cambio(); await N.calma();
  await N.hacer(b, [['zr1|39', { ...base['zr1|39'], q: 4 }]]); await N.calma();
  igual(N, 'venta con cantidades', { cantidades: true });
  assert.equal(N.publicado().lista.find((p) => p.k === 'zr1').q, 6);
});
