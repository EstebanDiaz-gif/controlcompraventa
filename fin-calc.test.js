import test from 'node:test';
import assert from 'node:assert/strict';
import { aC, saldos, flujoMes, validarMov, reversion, resultado, equilibrio, libre, gastosPendientes, movsDeCaja, ajusteConteo } from './fin-calc.js';

const CT = [{ id: 'caja', act: true }, { id: 'banco', act: true }, { id: 'vieja', act: false }];
const mv = (o) => Object.assign({ f: '2026-12-10', m: '2026-12' }, o);

test('aC pasa pesos a centavos enteros sin errores de decimales', () => {
  assert.equal(aC(0.1) + aC(0.2), aC(0.3));
  assert.equal(aC(1234.565), 123457);
  assert.equal(aC('1500'), 150000);
});

test('saldos: ingresos, egresos, ajustes y transferencias', () => {
  const M = [mv({ id: 'a', t: 'aj', c: 100000, cta: 'caja' }), mv({ id: 'b', t: 'ing', c: 50000, cta: 'caja' }), mv({ id: 'c', t: 'egr', c: 20000, cta: 'caja' }), mv({ id: 'd', t: 'trf', c: 30000, cta: 'caja', cta2: 'banco' })];
  assert.deepEqual(saldos(M), { caja: 100000, banco: 30000 });
});

test('una transferencia entre cuentas propias no cambia el total ni cuenta como ingreso o gasto', () => {
  const M = [mv({ id: 'a', t: 'aj', c: 100000, cta: 'caja' }), mv({ id: 'b', t: 'trf', c: 40000, cta: 'caja', cta2: 'banco' })];
  const s = saldos(M); assert.equal(s.caja + s.banco, 100000);
  const f = flujoMes(M, '2026-12'); assert.equal(f.entra, 0); assert.equal(f.sale, 0);
});

test('anular un movimiento lo saca de los saldos sin borrarlo', () => {
  const ing = mv({ id: 'b', t: 'ing', c: 50000, cta: 'caja' });
  const M = [mv({ id: 'a', t: 'aj', c: 100000, cta: 'caja' }), ing, reversion(ing, '2026-12-11', 'u', 'Ana')];
  assert.deepEqual(saldos(M), { caja: 100000 });
  assert.equal(reversion(ing, '2026-12-11').id, 'rev-b');
});

test('saldos hasta una fecha', () => {
  const M = [mv({ id: 'a', t: 'ing', c: 100, cta: 'caja', f: '2026-12-01' }), mv({ id: 'b', t: 'ing', c: 200, cta: 'caja', f: '2026-12-20' })];
  assert.deepEqual(saldos(M, '2026-12-10'), { caja: 100 });
});

test('validarMov rechaza importes raros, cuentas inactivas y transferencias a la misma cuenta', () => {
  assert.equal(validarMov(mv({ t: 'ing', c: 100, cta: 'caja' }), CT), '');
  assert.match(validarMov(mv({ t: 'ing', c: 0, cta: 'caja' }), CT), /mayor a cero/);
  assert.match(validarMov(mv({ t: 'ing', c: 10.5, cta: 'caja' }), CT), /número/);
  assert.match(validarMov(mv({ t: 'ing', c: 100, cta: 'vieja' }), CT), /cuenta/);
  assert.match(validarMov(mv({ t: 'trf', c: 100, cta: 'caja', cta2: 'caja' }), CT), /misma/);
  assert.equal(validarMov(mv({ t: 'aj', c: -500, cta: 'caja' }), CT), '');
  assert.match(validarMov({ t: 'ing', c: 100, cta: 'caja' }, CT), /fecha/);
});

test('resultado: ganancia bruta, margen, neto y estado', () => {
  const r = resultado({ ventas: 1000000, costo: 600000, gastos: 250000, otros: 10000, comApps: 5000 });
  assert.equal(r.bruta, 400000); assert.equal(r.margen, 0.4); assert.equal(r.neto, 155000); assert.equal(r.estado, 'confirmado');
  assert.equal(resultado({ ventas: 100, costo: 0, sinCosto: 3 }).estado, 'incompleto');
  assert.equal(resultado({}).estado, 'sin datos');
  assert.equal(resultado({}).margen, null);
});

test('punto de equilibrio con el margen actual', () => {
  assert.equal(equilibrio(400000, 0.4), 1000000);
  assert.equal(equilibrio(400000, 0), null);
  assert.equal(equilibrio(100, 0.3), 334);
});

test('dinero libre y gastos pendientes (los gastos viejos sin estado cuentan como pagados)', () => {
  const G = [{ a: 1000, est: 'pend', venc: '2026-12-20' }, { a: 500, est: 'pend', venc: '2027-02-01' }, { a: 300, est: 'pag' }, { a: 200 }, { a: 50, est: 'pend' }];
  assert.deepEqual(gastosPendientes(G, '2027-01-10'), { c: 105000, n: 2 });
  assert.deepEqual(gastosPendientes(G), { c: 155000, n: 3 });
  assert.deepEqual(libre(100000, 155000), { libre: -55000, alcanza: false });
});

test('pasar un cierre de caja: ingresos por medio, lo sacado, lo puesto y la diferencia', () => {
  const cj = { id: 'k1', st: 'closed', d: '2026-12-10', p: { ef: 50000, tr: 20000, fi: 9000 }, c: { ef: 3000 }, ing: 1000, ret: 8000, dif: -500 };
  const { movs, falta } = movsDeCaja(cj, { ef: 'caja', tr: 'banco' }, 'u', 'Ana');
  assert.deepEqual(falta, []);
  const by = Object.fromEntries(movs.map((m) => [m.id, m]));
  assert.equal(by['cj-k1-ef'].c, 5300000); assert.equal(by['cj-k1-tr'].c, 2000000); assert.equal(by['cj-k1-tr'].cta, 'banco');
  assert.equal(by['cj-k1-saca'].t, 'egr'); assert.equal(by['cj-k1-pone'].c, 100000); assert.equal(by['cj-k1-dif'].c, -50000);
  assert.equal(movs.some((m) => m.id.endsWith('-fi')), false);
  // El efectivo en la caja física: lo cobrado + lo puesto − lo sacado + la diferencia
  assert.equal(saldos(movs).caja, 5300000 + 100000 - 800000 - 50000);
});
test('cierre de caja sin cuenta para un medio: avisa qué falta y no inventa', () => {
  const { movs, falta } = movsDeCaja({ id: 'k2', st: 'closed', d: '2026-12-10', p: { ef: 100, qr: 200 } }, { ef: 'caja' });
  assert.deepEqual(falta, ['qr']); assert.equal(movs.length, 1);
  assert.deepEqual(movsDeCaja({ id: 'k3', st: 'open', d: '2026-12-10', p: { ef: 1 } }, { ef: 'caja' }).movs, []);
});
test('ajuste al contar', () => { assert.equal(ajusteConteo(95000, 100000), -5000); });
import { gastosAPagar, idsVigentes } from './fin-calc.js';
test('gastos por pagar: únicos pendientes y fijos del mes; los viejos no cuentan', () => {
  const G = [{ id: 1, a: 1000, est: 'pend', venc: '2026-12-15' }, { id: 2, a: 300000, r: 1, fin: 1, venc: '2026-11-10' }, { id: 3, a: 500, r: 1 }, { id: 4, a: 50 }, { id: 5, a: 70, est: 'pag' }];
  let l = gastosAPagar(G, '2026-12', new Set(), () => true);
  assert.deepEqual(l.map((x) => x.id), ['gas-2-2026-12', 'gas-1']);
  assert.equal(l[0].venc, '2026-12-10');
  l = gastosAPagar(G, '2026-12', new Set(['gas-1', 'gas-2-2026-12']), () => true); assert.equal(l.length, 0);
  assert.equal(gastosAPagar(G, '2027-01', new Set(['gas-2-2026-12']), () => true).length, 2);
});
test('idsVigentes deja afuera los anulados', () => {
  const s = idsVigentes([{ id: 'a', t: 'egr', c: 1 }, { id: 'rev-a', t: 'rev', rev: 'a', c: 1 }, { id: 'b', t: 'ing', c: 1 }]);
  assert.deepEqual([...s], ['b']);
});
import { hecho, idLibre } from './fin-calc.js';
test('volver a pagar después de anular usa un id nuevo y cuenta como pagado', () => {
  const movs = [{ id: 'gas-1', t: 'egr', c: 1 }, { id: 'rev-gas-1', t: 'rev', rev: 'gas-1', c: 1 }];
  assert.equal(hecho(idsVigentes(movs), 'gas-1'), false);
  const n = idLibre(movs, 'gas-1'); assert.equal(n, 'gas-1~2');
  movs.push({ id: n, t: 'egr', c: 1 });
  assert.equal(hecho(idsVigentes(movs), 'gas-1'), true);
  assert.equal(gastosAPagar([{ id: 1, a: 1, est: 'pend' }], '2026-12', idsVigentes(movs)).length, 0);
});
