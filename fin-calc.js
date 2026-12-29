// Finanzas 360 · cálculos (sin pantalla ni base de datos, para poder probarlos).
// Todos los importes van en CENTAVOS enteros: nada de sumar decimales sueltos.
//
// Movimiento de dinero (stores/{sid}/finmov/{id}), inmutable una vez guardado:
//   { id, t, c, cta, cta2?, f: 'AAAA-MM-DD', m: 'AAAA-MM', cat?, det?, ref?: {k, id}, por, pn, at, rev? }
//   t: 'ing' entra plata a cta · 'egr' sale de cta · 'trf' pasa de cta a cta2 (no es ingreso ni gasto)
//      'aj'  ajuste (c con signo: diferencia al contar) · 'rev' anula el movimiento rev (no se borra nada)

export const aC = (pesos) => Math.round((+pesos || 0) * 100);
export const aPesos = (c) => (+c || 0) / 100;
export const TIPOS_MOV = ['ing', 'egr', 'trf', 'aj', 'rev'];
export const TIPOS_CTA = [['caja', 'Caja física'], ['banco', 'Banco'], ['mp', 'Mercado Pago'], ['bill', 'Billetera virtual'], ['tarj', 'Tarjeta (a acreditar)'], ['res', 'Fondo de reserva'], ['otra', 'Otra']];
const ent = (x) => Number.isInteger(x);

// Ids de los movimientos que quedaron anulados por un 'rev'.
export function anulados(movs) {
  const s = new Set();
  (movs || []).forEach((m) => { if (m && m.t === 'rev' && m.rev) s.add(m.rev); });
  return s;
}

// Efecto de un movimiento sobre cada cuenta: [[cta, centavos], ...].
export function efecto(m) {
  if (!m || !ent(m.c)) return [];
  if (m.t === 'ing') return [[m.cta, m.c]];
  if (m.t === 'egr') return [[m.cta, -m.c]];
  if (m.t === 'trf') return [[m.cta, -m.c], [m.cta2, m.c]];
  if (m.t === 'aj') return [[m.cta, m.c]];
  return [];
}

// Saldo de cada cuenta (centavos). hasta = 'AAAA-MM-DD' opcional: solo movimientos con fecha <= hasta.
export function saldos(movs, hasta) {
  const anu = anulados(movs), out = {};
  (movs || []).forEach((m) => {
    if (!m || m.t === 'rev' || anu.has(m.id)) return;
    if (hasta && String(m.f || '') > hasta) return;
    efecto(m).forEach(([cta, c]) => { if (cta) out[cta] = (out[cta] || 0) + c; });
  });
  return out;
}

// Entradas y salidas reales de un mes (las transferencias entre cuentas propias no cuentan).
export function flujoMes(movs, mes) {
  const anu = anulados(movs); let entra = 0, sale = 0, aj = 0;
  (movs || []).forEach((m) => {
    if (!m || m.t === 'rev' || anu.has(m.id) || m.m !== mes || m.cat === 'inicio') return; // el saldo inicial no es movimiento del mes
    if (m.t === 'ing') entra += m.c; else if (m.t === 'egr') sale += m.c; else if (m.t === 'aj') aj += m.c;
  });
  return { entra, sale, aj, neto: entra - sale + aj };
}

// Revisa un movimiento antes de guardarlo. Devuelve '' si está bien o el motivo en palabras.
export function validarMov(m, ctas) {
  const act = new Set((ctas || []).filter((x) => x && x.act !== false).map((x) => x.id));
  if (!m || TIPOS_MOV.indexOf(m.t) < 0) return 'Tipo de movimiento desconocido.';
  if (!ent(m.c)) return 'El importe tiene que ser un número.';
  if (m.t === 'aj' ? m.c === 0 : m.c <= 0) return 'El importe tiene que ser mayor a cero.';
  if (Math.abs(m.c) > 1e14) return 'El importe es demasiado grande.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(m.f || ''))) return 'Falta la fecha.';
  if (m.t !== 'rev' && !act.has(m.cta)) return 'Elegí una cuenta.';
  if (m.t === 'trf') { if (!act.has(m.cta2)) return 'Elegí la cuenta de destino.'; if (m.cta2 === m.cta) return 'La cuenta de origen y la de destino no pueden ser la misma.'; }
  return '';
}

// Movimiento que anula a otro: mismo importe, id fijo (no se puede anular dos veces).
export function reversion(m, f, por, pn) {
  return { id: 'rev-' + m.id, t: 'rev', c: Math.abs(m.c), cta: m.cta, f, m: f.slice(0, 7), rev: m.id, det: 'Anula: ' + (m.det || m.id), por, pn };
}

// Ajuste al contar: la diferencia entre lo que hay de verdad y lo que dice el sistema.
export const ajusteConteo = (real, sistema) => (+real || 0) - (+sistema || 0);

// Resultado económico del mes (lo que ganaste), separado del dinero.
// d: { ventas, costo, gastos, otros (envíos cobrados, ganancia de servicios…), comApps, sinCosto (ventas sin costo cargado) }
export function resultado(d) {
  const v = +d.ventas || 0, c = +d.costo || 0, g = +d.gastos || 0, o = +d.otros || 0, ca = +d.comApps || 0;
  const bruta = v - c, margen = v > 0 ? bruta / v : null;
  const neto = bruta + o - g - ca;
  const estado = v === 0 && g === 0 ? 'sin datos' : (d.sinCosto > 0 ? 'incompleto' : 'confirmado');
  return { ventas: v, costo: c, bruta, margen, otros: o, gastos: g, comApps: ca, neto, estado };
}

// Ventas que hacen falta para cubrir los gastos fijos con el margen actual. null si el margen no alcanza.
export function equilibrio(gastosFijos, margen) {
  if (!(margen > 0)) return null;
  return Math.ceil((+gastosFijos || 0) / margen);
}

// Dinero que queda libre: lo que hay en las cuentas menos lo que ya está comprometido.
export function libre(enCuentas, comprometido) {
  const l = (+enCuentas || 0) - (+comprometido || 0);
  return { libre: l, alcanza: l >= 0 };
}

// Gastos pendientes de pago que vencen hasta 'hasta' (o sin vencimiento). Los gastos viejos (sin est) se toman como pagados.
export function gastosPendientes(gastos, hasta) {
  let c = 0, n = 0;
  (gastos || []).forEach((g) => { if (!g || g.est !== 'pend') return; if (hasta && g.venc && g.venc > hasta) return; c += aC(g.a); n++; });
  return { c, n };
}

// Movimientos que genera un cierre de caja al pasarlo a las cuentas. map: {ef, tr, tj, qr} → id de cuenta.
// Ids fijos por caja y medio: pasar dos veces la misma caja no duplica nada (la base rechaza el repetido).
export function movsDeCaja(cj, map, por, pn) {
  if (!cj || cj.st !== 'closed') return { movs: [], falta: [] };
  const f = String(cj.d || ''), mes = f.slice(0, 7), p = cj.p || {}, cb = cj.c || {}, out = [], falta = [], nom = cj.nc ? 'Caja ' + cj.nc : 'Caja';
  const base = (id, t, c, cta, det) => ({ id: 'cj-' + cj.id + '-' + id, t, c, cta, f, m: mes, cat: 'caja', det: det + ' · ' + nom + ' del ' + f.split('-').reverse().join('/'), ref: { k: 'caja', id: cj.id }, por, pn });
  [['ef', 'Cobrado en efectivo'], ['tr', 'Cobrado por transferencia'], ['tj', 'Cobrado con tarjeta'], ['qr', 'Cobrado con QR / Mercado Pago']].forEach(([k, det]) => {
    const c = aC((+p[k] || 0) + (+cb[k] || 0)); if (c <= 0) return;
    if (!map || !map[k]) { falta.push(k); return; }
    out.push(base(k, 'ing', c, map[k], det));
  });
  if (map && map.ef) {
    if (aC(cj.ing) > 0) out.push(base('pone', 'ing', aC(cj.ing), map.ef, 'Puesto en la caja'));
    if (aC(cj.ret) > 0) out.push(base('saca', 'egr', aC(cj.ret), map.ef, 'Sacado de la caja'));
    if (aC(cj.dif) !== 0 && cj.dif != null) out.push(base('dif', 'aj', aC(cj.dif), map.ef, aC(cj.dif) > 0 ? 'Sobrante al cerrar' : 'Faltante al cerrar'));
  } else if (aC(cj.ing) || aC(cj.ret) || aC(cj.dif)) { if (falta.indexOf('ef') < 0) falta.push('ef'); }
  return { movs: out, falta };
}

// Gastos por pagar de un mes, con el id del movimiento que los paga (así pagar dos veces es imposible).
// - Gasto único cargado como pendiente (est 'pend'): se paga con 'gas-<id>'.
// - Gasto fijo mensual cargado desde Finanzas (r y fin): cada mes se paga con 'gas-<id>-<AAAA-MM>'.
// Los gastos anotados antes de Finanzas no se tocan ni se cuentan como deuda.
// pagados: Set de ids de movimientos ya guardados (y no anulados). aplica(g, mes): si el gasto corre ese mes.
export function gastosAPagar(gastos, mes, pagados, aplica) {
  const out = [];
  (gastos || []).forEach((g) => {
    if (!g || g.id == null) return;
    if (g.est === 'pend' && !g.r) { const id = 'gas-' + g.id; if (!hecho(pagados, id)) out.push({ g, id, c: aC(g.a), venc: g.venc || '' }); return; }
    if (g.r && g.fin && (!aplica || aplica(g, mes))) { const id = 'gas-' + g.id + '-' + mes; if (!hecho(pagados, id)) out.push({ g, id, c: aC(g.a), venc: g.venc ? mes + g.venc.slice(7) : '' }); }
  });
  return out.sort((a, b) => String(a.venc || '9').localeCompare(String(b.venc || '9')));
}
// Ids de movimientos vigentes (no anulados), para saber qué ya está pagado o pasado.
export function idsVigentes(movs) { const anu = anulados(movs), s = new Set(); (movs || []).forEach((m) => { if (m && m.t !== 'rev' && !anu.has(m.id)) s.add(m.id); }); return s; }

// ¿Ya hay un movimiento vigente con ese id fijo (o un reintento 'id~n' después de anular)?
export function hecho(vigentes, id) { if (vigentes.has(id)) return true; for (const x of vigentes) if (x.startsWith(id + '~')) return true; return false; }
// Id libre para volver a hacer algo que se anuló: el mismo id si nunca se usó, o 'id~2', 'id~3'…
export function idLibre(movs, id) { const usados = new Set((movs || []).map((m) => m && m.id)); if (!usados.has(id)) return id; let n = 2; while (usados.has(id + '~' + n)) n++; return id + '~' + n; }
