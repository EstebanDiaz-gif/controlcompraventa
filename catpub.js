// Catálogo público resumido (fase 4.1).
//
// Problema que resuelve: el catálogo web y el marketplace de Pekeron leían TODA la colección stock/ de la tienda
// (una lectura por talle) y eso obligaba a dejar el stock legible sin cuenta, con cantidades exactas y, en casos
// viejos, con el costo adentro.
//
// Ahora la app publica un resumen sin datos privados en pocos documentos:
//   stores/{sid}/public/cat        cabecera: cuántos bloques hay y el "hash" de cada uno
//   stores/{sid}/public/cat_d{i}   productos (nombre, precio, categoría, talles disponibles…), sin fotos
//   stores/{sid}/public/cat_i{i}   miniaturas de las fotos
// Quien lee hace 1 + n + ni lecturas en vez de una por talle.
//
// Reglas del resumen:
//   - Lista cerrada de campos (ver producto()): nunca costo, proveedor, movimientos ni nada privado.
//   - Cantidad exacta solo si la tienda lo eligió (public/info.fq = true). Si no: disponible sí/no por talle
//     y "últimas unidades" (u = 1) cuando quedan 2 o menos en total, como ya mostraba el catálogo.
//   - Productos ocultos (oh), sin stock o sin precio no se publican. Los marcados "no mostrar en Pekeron"
//     (nf) se publican con nf = 1: los ve el catálogo propio, no el marketplace.
//   - Cada producto va siempre al mismo bloque (hash de su clave), así un cambio reescribe un solo documento.
//   - Bloques medidos por tamaño real, lejos del límite de 1 MiB de Firestore.
//
// Este archivo no importa Firebase: se prueba con node (catpub.test.js) y lo usa app.html.

export const VERSION = 1;
export const LIM_DATOS = 400000;   // bytes por bloque de productos
export const LIM_FOTOS = 700000;   // bytes por bloque de fotos (una miniatura pesa hasta 110 KB)
export const MAX_BLOQUES = 256;
const TOPE_DOC = 1000000;          // margen bajo el máximo de Firestore (1.048.576 bytes)

const clave = (s) => String(s || '').trim().toLowerCase();
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
const texto = (s, n) => String(s || '').slice(0, n);
const esFoto = (s) => typeof s === 'string' && /^data:image\/(webp|jpeg|png);base64,/.test(s) && s.length < 160000;

// FNV-1a de 32 bits: estable entre navegadores y node, suficiente para repartir y detectar cambios.
export function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}
const enc = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
export function bytes(o) { const s = JSON.stringify(o); return enc ? enc.encode(s).length : s.length * 3; }

function tlOrden(a, b) {
  const x = parseFloat(a), y = parseFloat(b);
  if (!isNaN(x) && !isNaN(y) && x !== y) return x - y;
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

// stock: fichas tal como las guarda la app (una por talle/variante). opciones: { cantidades: bool }
// Devuelve { productos: [...], fotos: { clave: dataURL } }
export function armar(stock, opciones = {}) {
  const g = {};
  for (const x of stock || []) {
    if (!x) continue;
    const k = clave(x.s || x.n); if (!k) continue;
    const a = g[k] || (g[k] = { k, n: '', s: '', cat: '', pm: 0, pn: 0, mm: 0, d: '', pa: 0, dt: 0, nx: 0, hd: false, img: '', oh: false, nf: false, w: false, dm: false, i: '', q: 0, sz: {} });
    if (x.n) a.n = x.n; if (x.s) a.s = x.s; if (x.cat) a.cat = x.cat; if (x.d) a.d = x.d;
    if (num(x.pa)) a.pa = x.pa; if (num(x.pm)) a.pm = x.pm; if (num(x.pn)) a.pn = x.pn; if (num(x.mm)) a.mm = x.mm;
    if (typeof x.dt === 'number' && x.dt > 0) a.dt = a.dt ? Math.min(a.dt, x.dt) : x.dt; else if (x.dt === true && !a.dt) a.dt = 999;
    if (num(x.nx)) a.nx = Math.max(a.nx, x.nx);
    if (x.id && (!a.i || (x.img && !a.img))) a.i = String(x.id);
    if (x.img) { a.img = x.img; a.hd = !!x.hd; }
    if (x.oh) a.oh = true; if (x.nf) a.nf = true; if (x.w) a.w = true; if (x.demo) a.dm = true;
    const q = Math.max(num(x.q), 0); a.q += q;
    if (x.z && q > 0) a.sz[x.z] = (a.sz[x.z] || 0) + q;
  }
  const productos = [], fotos = {};
  for (const a of Object.values(g)) {
    if (a.oh || !(a.q > 0) || !(a.pn || a.pm)) continue;
    const p = { k: a.k, n: texto(a.n, 120) };
    if (a.i) p.i = texto(a.i, 300);           // id de una ficha (para la vista previa de WhatsApp)
    if (a.s) p.s = texto(a.s, 60);
    if (a.cat) p.cat = texto(a.cat, 30);
    if (a.pn) p.pn = a.pn; if (a.pm) p.pm = a.pm; if (a.mm) p.mm = a.mm;
    if (a.d) p.d = texto(a.d, 160); if (a.pa) p.pa = a.pa; if (a.dt) p.dt = a.dt; if (a.nx) p.nx = a.nx;
    if (a.w) p.w = 1; if (a.nf) p.nf = 1; if (a.dm) p.dm = 1;   // dm: producto de ejemplo (el marketplace no lo muestra)
    const talles = Object.keys(a.sz).sort(tlOrden);
    if (talles.length) p.z = talles.map((z) => texto(z, 50));
    if (opciones.cantidades) { p.q = a.q; if (talles.length) p.zq = talles.map((z) => a.sz[z]); }
    else if (!a.w && a.q <= 2) p.u = 1;
    if (esFoto(a.img)) { p.f = a.hd ? 2 : 1; fotos[a.k] = a.img; }
    productos.push(p);
  }
  productos.sort((x, y) => (x.k < y.k ? -1 : x.k > y.k ? 1 : 0));
  return { productos, fotos };
}

// Reparte por hash de la clave en n bloques (n potencia de 2). Sube n hasta que todos entren en el límite.
function repartir(items, claveDe, lim) {
  let n = 1;
  for (;;) {
    const b = Array.from({ length: n }, () => []), t = new Array(n).fill(64);
    for (const it of items) { const i = parseInt(hash(claveDe(it)), 36) % n; b[i].push(it); t[i] += bytes(it) + 1; }
    if (t.every((x) => x <= lim) || n >= MAX_BLOQUES) return { bloques: b, tam: t };
    n *= 2;
  }
}

// Arma los documentos a escribir. anterior = cabecera publicada (o null).
// Devuelve { cabecera, escribir: [[id, datos]], borrar: [id], cambios, omitidas }
export function planear(resumen, anterior, ahora = Date.now(), extra = {}) {
  const prev = anterior && anterior.v === VERSION ? anterior : null;
  const D = repartir(resumen.productos, (p) => p.k, LIM_DATOS);
  const fotos = Object.keys(resumen.fotos).sort().map((k) => ({ k, f: resumen.fotos[k] }));
  const F = repartir(fotos, (x) => x.k, LIM_FOTOS);
  // Si un bloque de fotos no entra ni con el máximo de bloques, se quitan las fotos que sobran (nunca se corta un documento).
  let omitidas = 0;
  F.bloques.forEach((b, i) => { while (b.length && F.tam[i] > TOPE_DOC) { const x = b.pop(); F.tam[i] -= bytes(x) + 1; omitidas++; } });
  const docsD = D.bloques.map((p) => ({ v: VERSION, p }));
  const docsF = F.bloques.map((f) => ({ v: VERSION, f }));
  const hd = docsD.map((d) => hash(JSON.stringify(d))), hi = docsF.map((d) => hash(JSON.stringify(d)));
  const escribir = [], borrar = [];
  docsD.forEach((d, i) => { if (!prev || !prev.hd || prev.hd[i] !== hd[i] || prev.n !== docsD.length) escribir.push(['cat_d' + i, d]); });
  docsF.forEach((d, i) => { if (!prev || !prev.hi || prev.hi[i] !== hi[i] || prev.ni !== docsF.length) escribir.push(['cat_i' + i, d]); });
  for (let i = docsD.length; i < ((anterior && anterior.n) || 0); i++) borrar.push('cat_d' + i);
  for (let i = docsF.length; i < ((anterior && anterior.ni) || 0); i++) borrar.push('cat_i' + i);
  const cabecera = Object.assign({ v: VERSION, n: docsD.length, ni: docsF.length, hd, hi, count: resumen.productos.length, at: ahora }, extra);
  const igual = prev && !escribir.length && !borrar.length && prev.count === cabecera.count
    && Object.keys(extra).every((k) => JSON.stringify(prev[k]) === JSON.stringify(extra[k]));
  return { cabecera, escribir, borrar, cambios: !igual, omitidas };
}

// Lectura (catálogo web y marketplace): junta los bloques en una lista y le pega las fotos.
export function unir(cabecera, bloquesDatos, bloquesFotos) {
  const fotos = {};
  for (const b of bloquesFotos || []) for (const x of (b && b.f) || []) if (esFoto(x.f)) fotos[x.k] = x.f;
  const out = [];
  for (const b of bloquesDatos || []) for (const p of (b && b.p) || []) out.push(Object.assign({}, p, fotos[p.k] ? { img: fotos[p.k] } : {}));
  return out;
}

// Huella de los datos públicos de la tienda que usa el marketplace (nombre, WhatsApp, logo, encendido…).
// Va en la cabecera: el marketplace vuelve a leer public/info solo cuando cambia (o cada pocas horas).
export function huellaInfo(info) {
  const i = info || {};
  return hash(JSON.stringify([i.name || '', i.slug || '', i.wa || '', i.was || [], i.tag || '', i.ig || '', i.addr || '', i.logo || '', !!i.enabled, !!i.susp]));
}

// Publicador: lo usa app.html. No sabe de Firebase: recibe funciones para leer y escribir.
//   deps.listo() -> bool          (tienda abierta, rubro con stock, datos cargados, con conexión)
//   deps.encendido() -> bool      (catálogo activado y tienda no suspendida)
//   deps.stock() -> fichas        deps.info() -> public/info       deps.opciones() -> { cantidades }
//   deps.leerCabecera() -> Promise<cabecera|null>   (1 lectura; solo cuando hay algo para publicar)
//   deps.escribir(lista de [id, datos] con la cabecera al final, borrar: [id]) -> Promise
//
// Varios dispositivos: todos reciben cada cambio de stock, pero publica enseguida (5 s) solo el que lo hizo
// (cambio(true): la foto del listener trae escrituras propias pendientes). Los demás (cambio(false)) solo
// revisan a los 60-120 s por si ese dispositivo no llegó a publicar (se cerró, se quedó sin batería): leen la
// cabecera y, si ya está al día, no escriben. Así las escrituras no se multiplican por la cantidad de equipos.
export function crearPublicador(deps) {
  let t = null, tAt = 0, ocupado = false, otra = false, ultima = null, ultimaAt = 0, error = '', primera = true, publicadoAt = 0;
  const espera = deps.espera || 5000, VIGENCIA = deps.vigencia || 120000;
  const ajena = deps.esperaAjena || (() => 60000 + Math.floor(Math.random() * 60000));
  function plan(cab) {
    const on = !!deps.encendido(), op = deps.opciones() || {};
    const res = on ? armar(deps.stock(), op) : { productos: [], fotos: {} };
    return planear(res, cab, Date.now(), { q: !!op.cantidades, on, ih: huellaInfo(deps.info()) });
  }
  function correr() {
    t = null; tAt = 0;
    if (!deps.listo()) return Promise.resolve(false);
    if (ocupado) { otra = true; return Promise.resolve(false); }
    // Sin cambios respecto de lo último que esta app leyó o publicó (hace menos de 2 minutos): ni lee ni escribe.
    if (ultima && Date.now() - ultimaAt < VIGENCIA && !plan(ultima).cambios) return Promise.resolve(false);
    ocupado = true;
    return deps.leerCabecera().then((cab) => {
      ultima = cab; ultimaAt = Date.now();
      if (!cab && !deps.encendido()) return false;          // nunca tuvo catálogo: no hay nada que publicar ni apagar
      const p = plan(cab);
      if (!p.cambios) return false;
      return deps.escribir(p.escribir.concat([['cat', p.cabecera]]), p.borrar).then(() => { ultima = p.cabecera; ultimaAt = Date.now(); publicadoAt = ultimaAt; error = ''; return true; });
    }).catch((e) => { error = String((e && (e.code || e.message)) || e); ultima = null; if (deps.alFallar) deps.alFallar(e); return false; })
      .finally(() => { ocupado = false; if (otra) { otra = false; programar(espera); } });
  }
  // Programa una corrida; si ya hay una antes, se queda con la más próxima.
  function programar(ms) {
    const at = Date.now() + ms;
    if (t && tAt <= at) return;
    if (t) clearTimeout(t);
    t = setTimeout(correr, ms); tAt = at;
  }
  return {
    // Fase 4.5: la primera vez después de abrir la tienda se revisa enseguida (1 lectura de la cabecera): así una tienda que
    // nunca publicó su resumen (o que tenía la app vieja) lo publica aunque la app se cierre al minuto. Las siguientes
    // revisiones por cambios de otro dispositivo siguen esperando 1 o 2 minutos para no publicar todos a la vez.
    cambio(propio = true) { const ahora = primera; primera = false; programar(propio || ahora ? espera : ajena()); },
    ya() { if (t) { clearTimeout(t); t = null; tAt = 0; return correr(); } return Promise.resolve(false); },
    // Publicar ahora (botón "Publicar ahora" de Ajustes → Feria): relee la cabecera y escribe lo que haga falta.
    // Solo toca public/cat*; nunca el stock, ventas ni costos.
    forzar() { if (!deps.listo()) return Promise.resolve('espera'); if (t) clearTimeout(t); t = null; tAt = 0; ultima = null; ultimaAt = 0; return correr(); },
    reiniciar() { if (t) clearTimeout(t); t = null; tAt = 0; ultima = null; ultimaAt = 0; otra = false; error = ''; primera = true; publicadoAt = 0; },
    error: () => error,
    estado: () => ({ error, ocupado, pendiente: !!t, publicadoAt, cabecera: ultima ? { count: ultima.count || 0, at: ultima.at || 0, on: !!ultima.on } : null }),
  };
}
