// Sorteo para clientes (sin dependencias: lo usan la app, el catálogo, la página del cliente y el servidor).
// Config en stores/{sid}/public/sorteo = { on, premio, foto, frec, dia, dm, fecha, hora 'HH:MM', regla, monto, gratis, bases,
//   premios: [{ id, n }] (del más chico al mayor: el último es el premio mayor; sus fotos en public/sorteo_fotos { id: foto }),
//   pres (el ganador tiene que estar presente; si no está se vuelve a sortear), aus ('num' = se descarta ese número · 'todos' = todos sus números),
//   rep (una persona puede ganar más de un premio),
//   gan: [{ sem, num, n, at, foto, p }] (los últimos ganadores del premio mayor, para mostrar) }
// El resultado de cada sorteo va en stores/{sid}/sorteo/{sem}.res = [{ p (premio), num, k, n, at, st }]
//   st: 'esp' (salió, falta ver si está) · 'ok' (ganó) · 'aus' (no estaba) · 'anul' (se volvió a sortear); .aus = [teléfonos sin sus números]
//   .ini (empezó el sorteo: los números nuevos ya van al siguiente) y al terminar .gan/.gk/.gn (el del premio mayor).
// Lo que se ve en vivo (la tele, el catálogo, vivo.html): public/vivo.
// Cada cuánto se sortea (frec):
//   'sem' = todas las semanas, el día `dia` (0=domingo…6=sábado)
//   'mes' = todos los meses, el día `dm` (1…28; 0 = el último día del mes)
//   'una' = una sola vez, el `fecha` ('YYYY-MM-DD')
// Reglas para ganar números: 'compra' = uno por compra (cualquier monto) · 'min' = uno por compra desde `monto` · 'cada' = uno cada `monto`.
// Cada sorteo se identifica con su fecha ('2026-12-05'; en el código le decimos `sem`). Los números: stores/{sid}/snum/{sem}-{num}
// y el contador en stores/{sid}/sorteo/{sem}.c. Cuando ya se sorteó (sorteo/{sem}.gan), los números nuevos van al sorteo siguiente.
export const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const AR = 3 * 3600000; // Argentina: UTC-3, sin horario de verano

export function cfgSorteo(x) {
  const c = x || {}, h = /^([01]\d|2[0-3]):[0-5]\d$/.test(c.hora || '') ? c.hora : '20:00';
  const regla = ['compra', 'min', 'cada'].indexOf(c.regla) >= 0 ? c.regla : 'compra';
  const frec = ['sem', 'mes', 'una'].indexOf(c.frec) >= 0 ? c.frec : 'sem';
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(c.fecha || '') ? c.fecha : '';
  let premios = (Array.isArray(c.premios) ? c.premios : []).filter((x) => x && String(x.n || '').trim()).slice(0, 25)
    .map((x, i) => ({ id: /^[A-Za-z0-9]{1,12}$/.test(String(x.id || '')) ? String(x.id) : 'p' + i, n: String(x.n).trim().slice(0, 120) }));
  if (!premios.length && String(c.premio || '').trim()) premios = [{ id: 'p0', n: String(c.premio).trim().slice(0, 120) }];
  const mayor = premios.length ? premios[premios.length - 1].n : '';
  return {
    on: !!c.on, premios, premio: mayor, premioTxt: premios.length > 1 ? premios.length + ' premios, el mayor: ' + mayor : mayor,
    foto: typeof c.foto === 'string' ? c.foto : '', pres: !!c.pres, aus: c.aus === 'num' ? 'num' : 'todos', rep: c.rep !== false,
    frec: frec === 'una' && !fecha ? 'sem' : frec, dia: Number.isInteger(c.dia) && c.dia >= 0 && c.dia <= 6 ? c.dia : 6,
    dm: Number.isInteger(c.dm) && c.dm >= 0 && c.dm <= 28 ? c.dm : 0, fecha,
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
// Momento (ms) del sorteo de la fecha `sem` ('YYYY-MM-DD').
export function momento(cfg, sem) {
  const [y, m, d] = sem.split('-').map(Number), [hh, mm] = cfg.hora.split(':').map(Number);
  return Date.UTC(y, m - 1, d, hh, mm) + AR;
}
const iso = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
const ultimo = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
// Fecha del sorteo mensual en el mes m (0-11) del año y.
const delMes = (cfg, y, m) => iso(y, m, cfg.dm ? Math.min(cfg.dm, ultimo(y, m)) : ultimo(y, m));
// El sorteo en juego: el próximo. Las compras suman hasta la hora anunciada; después van al sorteo siguiente.
// (Si un sorteo no se hizo a tiempo, sus números quedan guardados y se sortea después: ver semAnterior.)
// Devuelve null si era de una sola vez y ya pasó la fecha.
export function semBase(cfg, now) {
  const t = now || Date.now(), l = new Date(t - AR), y = l.getUTCFullYear(), m = l.getUTCMonth(), d = l.getUTCDate();
  if (cfg.frec === 'una') return momento(cfg, cfg.fecha) >= t ? cfg.fecha : null;
  if (cfg.frec === 'mes') {
    for (let i = 0; i < 3; i++) { const sem = delMes(cfg, y, m + i); if (momento(cfg, sem) >= t) return sem; }
    return delMes(cfg, y, m + 3);
  }
  for (let i = 0; i < 8; i++) {
    const f = new Date(Date.UTC(y, m, d + i));
    if (f.getUTCDay() !== cfg.dia) continue;
    const sem = f.toISOString().slice(0, 10);
    if (momento(cfg, sem) >= t) return sem;
  }
  return iso(y, m, d + 7);
}
// El sorteo que sigue a `sem` (null si era de una sola vez).
export function semSiguiente(cfg, sem) {
  if (cfg.frec === 'una') return null;
  const [y, m, d] = sem.split('-').map(Number);
  return cfg.frec === 'mes' ? delMes(cfg, y, m) : iso(y, m - 1, d + 7);
}
// El sorteo anterior a `sem` (sem null = ya no hay próximo: el de una sola vez es el anterior).
export function semAnterior(cfg, sem) {
  if (cfg.frec === 'una') return sem ? null : cfg.fecha;
  const [y, m, d] = sem.split('-').map(Number);
  return cfg.frec === 'mes' ? delMes(cfg, y, m - 2) : iso(y, m - 1, d - 7);
}
export const fmtNum = (n) => String(n).padStart(4, '0');
const horaTxt = (cfg) => { const [hh, mm] = cfg.hora.split(':'); return (+hh) + (mm !== '00' ? ':' + mm : '') + ' h'; };
// "el sábado 5/12 a las 20 h"
export function cuandoTxt(cfg, sem) {
  const [y, m, d] = sem.split('-').map(Number), w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return 'el ' + DIAS[w] + ' ' + d + '/' + m + ' a las ' + horaTxt(cfg);
}
// "Todos los sábados a las 20 h" · "Todos los meses, el último día, a las 20 h" · "Una sola vez: el jueves 24/12 a las 20 h"
export function frecTxt(cfg) {
  if (cfg.frec === 'una') return 'Una sola vez: ' + cuandoTxt(cfg, cfg.fecha);
  if (cfg.frec === 'mes') return 'Todos los meses, ' + (cfg.dm ? 'el día ' + cfg.dm : 'el último día') + ', a las ' + horaTxt(cfg);
  return 'Todos los ' + DIAS[cfg.dia] + (cfg.dia === 0 || cfg.dia === 6 ? 's' : '') + ' a las ' + horaTxt(cfg);
}
// "Sorteo semanal" · "Sorteo del mes" · "Sorteo"
export const tituloSorteo = (cfg) => (cfg && cfg.frec === 'mes' ? 'Sorteo del mes' : cfg && cfg.frec === 'una' ? 'Sorteo' : 'Sorteo semanal');
// "esta semana" · "este mes" · "este sorteo"
export const periodoTxt = (cfg) => (cfg && cfg.frec === 'mes' ? 'este mes' : cfg && cfg.frec === 'una' ? 'este sorteo' : 'esta semana');
export function reglaTxt(cfg) {
  if (cfg.regla === 'min') return 'Cada compra desde $' + cfg.monto.toLocaleString('es-AR') + ' te da un número.';
  if (cfg.regla === 'cada') return 'Te damos un número cada $' + cfg.monto.toLocaleString('es-AR') + ' de compra.';
  return 'Cada compra te da un número, sin importar el monto.';
}
// Bases por defecto (el negocio las puede cambiar).
export function basesPorDefecto(cfg, tienda) {
  const P = cfg.premios || [], varios = P.length > 1;
  return tituloSorteo(cfg) + ' de ' + (tienda || 'el local') + '. ' + (varios ? 'Premios (se sortean en este orden, el último es el premio mayor): ' + P.map((x, i) => (i + 1) + ') ' + x.n).join('; ') : 'Premio: ' + (cfg.premio || 'el que se informa en el local')) + '.\n' +
    'Participación sin obligación de compra: además de los números por compra, cualquier persona puede pedir un número gratis por sorteo (uno por persona).\n' +
    'Cuándo se sortea: ' + frecTxt(cfg).replace(/^./, (x) => x.toLowerCase()) + '. Se sortea al azar entre todos los números de ese sorteo y se puede ver en el local o en vivo desde el catálogo.\n' +
    (cfg.pres ? 'El ganador tiene que estar presente en el local al momento del sorteo. Si no está, se descarta ' + (cfg.aus === 'num' ? 'ese número' : 'ese número y los demás números de esa persona (si llega más tarde, recupera los que no salieron)') + ' y se vuelve a sortear el mismo premio.\n'
      : 'Al ganador se le avisa por WhatsApp al teléfono que dejó; tiene 15 días para retirar el premio en el local presentando su DNI.\n') +
    (varios ? (cfg.rep ? 'Una misma persona puede ganar más de un premio.\n' : 'Cada persona puede ganar un solo premio.\n') : '') +
    'Los datos (nombre y teléfono) se usan solo para el sorteo y los beneficios del local.';
}
// Los números que siguen en el bolillero: sin los que ya salieron, sin los de quienes no estaban (si se descartan todos)
// y, si una persona puede ganar un solo premio, sin los de quienes ya ganaron.
export function bolillero(cfg, nums, res, aus) {
  const salio = new Set(), fuera = new Set(cfg.aus === 'todos' ? aus || [] : []);
  (res || []).forEach((r) => { salio.add(r.num); if (!cfg.rep && r.st === 'ok') fuera.add(r.k); });
  return (nums || []).filter((x) => !salio.has(x.num) && !(x.k && fuera.has(x.k)));
}
// Premio que se sortea ahora (índice) = cuántos ya se entregaron. Si es igual a la cantidad de premios, terminó.
export const premioActual = (res) => (res || []).filter((r) => r.st === 'ok').length;
// Número al azar entre los que participan (crypto, para que sea justo).
export function sortear(lista) {
  if (!lista || !lista.length) return null;
  const max = 0x100000000, lim = max - (max % lista.length), b = new Uint32Array(1);
  let x; do { crypto.getRandomValues(b); x = b[0]; } while (x >= lim);
  return lista[x % lista.length];
}
