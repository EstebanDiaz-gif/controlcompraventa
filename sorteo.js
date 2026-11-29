// Sorteo semanal (sin dependencias: lo usan la app, el catálogo, la página del cliente y el servidor).
// Config en stores/{sid}/public/sorteo = { on, premio, foto, dia (0=domingo…6=sábado), hora 'HH:MM', regla, monto, gratis, bases,
//   gan: [{ sem, num, n, at, foto }] (los últimos ganadores, para mostrar) }
// Reglas para ganar números: 'compra' = uno por compra (cualquier monto) · 'min' = uno por compra desde `monto` · 'cada' = uno cada `monto`.
// Cada semana se identifica con la fecha de su sorteo ('2026-12-05'). Los números: stores/{sid}/snum/{sem}-{num} y el contador en
// stores/{sid}/sorteo/{sem}.c. Cuando ya se sorteó (sorteo/{sem}.gan), los números nuevos van a la semana siguiente.
export const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const AR = 3 * 3600000; // Argentina: UTC-3, sin horario de verano

export function cfgSorteo(x) {
  const c = x || {}, h = /^([01]\d|2[0-3]):[0-5]\d$/.test(c.hora || '') ? c.hora : '20:00';
  const regla = ['compra', 'min', 'cada'].indexOf(c.regla) >= 0 ? c.regla : 'compra';
  return {
    on: !!c.on, premio: String(c.premio || '').slice(0, 120), foto: typeof c.foto === 'string' ? c.foto : '', dia: Number.isInteger(c.dia) && c.dia >= 0 && c.dia <= 6 ? c.dia : 6,
    hora: h, regla, monto: Math.max(0, Math.round(+c.monto || 0)), gratis: c.gratis !== false, bases: String(c.bases || '').slice(0, 3000),
    gan: Array.isArray(c.gan) ? c.gan.slice(0, 12) : []
  };
}
// Cuántos números da una compra de `tot` pesos.
export function numerosPara(cfg, tot) {
  const t = Math.round(+tot || 0); if (!cfg || !cfg.on || t <= 0) return 0;
  if (cfg.regla === 'min') return t >= cfg.monto ? 1 : 0;
  if (cfg.regla === 'cada') return cfg.monto > 0 ? Math.min(50, Math.floor(t / cfg.monto)) : 1;
  return 1;
}
// Momento (ms) del sorteo de la semana `sem` ('YYYY-MM-DD').
export function momento(cfg, sem) {
  const [y, m, d] = sem.split('-').map(Number), [hh, mm] = cfg.hora.split(':').map(Number);
  return Date.UTC(y, m - 1, d, hh, mm) + AR;
}
const fechaDe = (ms) => new Date(ms - AR).toISOString().slice(0, 10);
// La semana en juego: el próximo sorteo (hasta 12 horas después de la hora, por si se sortea un rato más tarde).
export function semBase(cfg, now) {
  const t = (now || Date.now()) - 12 * 3600000, l = new Date(t - AR);
  for (let i = 0; i < 8; i++) {
    const f = new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate() + i));
    if (f.getUTCDay() !== cfg.dia) continue;
    const sem = f.toISOString().slice(0, 10);
    if (momento(cfg, sem) >= t) return sem;
  }
  return fechaDe(t + 7 * 864e5);
}
export function semSiguiente(sem) { const [y, m, d] = sem.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + 7)).toISOString().slice(0, 10); }
export const fmtNum = (n) => String(n).padStart(4, '0');
// "el sábado 5/12 a las 20 h"
export function cuandoTxt(cfg, sem) {
  const [y, m, d] = sem.split('-').map(Number), w = new Date(Date.UTC(y, m - 1, d)).getUTCDay(), [hh, mm] = cfg.hora.split(':');
  return 'el ' + DIAS[w] + ' ' + d + '/' + m + ' a las ' + (+hh) + (mm !== '00' ? ':' + mm : '') + ' h';
}
export function reglaTxt(cfg) {
  if (cfg.regla === 'min') return 'Cada compra desde $' + cfg.monto.toLocaleString('es-AR') + ' te da un número.';
  if (cfg.regla === 'cada') return 'Te damos un número cada $' + cfg.monto.toLocaleString('es-AR') + ' de compra.';
  return 'Cada compra te da un número, sin importar el monto.';
}
// Bases por defecto (el negocio las puede cambiar).
export function basesPorDefecto(cfg, tienda) {
  return 'Sorteo semanal de ' + (tienda || 'el local') + '. Premio: ' + (cfg.premio || 'el que se informa en el local') + '.\n' +
    'Participación sin obligación de compra: además de los números por compra, cualquier persona puede pedir un número gratis por semana (uno por persona).\n' +
    'El sorteo se hace todas las semanas ' + DIAS[cfg.dia] + ' a las ' + cfg.hora + ' h, al azar entre todos los números de la semana, y se puede ver en el local o en sus redes.\n' +
    'Al ganador se le avisa por WhatsApp al teléfono que dejó; tiene 15 días para retirar el premio en el local presentando su DNI.\n' +
    'Los datos (nombre y teléfono) se usan solo para el sorteo y los beneficios del local.';
}
// Número al azar entre los que participan (crypto, para que sea justo).
export function sortear(lista) {
  if (!lista || !lista.length) return null;
  const max = 0x100000000, lim = max - (max % lista.length), b = new Uint32Array(1);
  let x; do { crypto.getRandomValues(b); x = b[0]; } while (x >= lim);
  return lista[x % lista.length];
}
