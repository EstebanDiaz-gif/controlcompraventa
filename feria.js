// Feria Pekerón (feria.pekeronapp.com): la tienda elige si sus productos aparecen también en la Feria.
// Es opcional y se puede apagar cuando quiera. La Feria solo LEE el catálogo público (lo mismo que ve
// cualquiera en pekeronapp.com/<tienda>); no ve costos, ganancias ni ventas, y no escribe nada en Gestión.
// Se guarda en feria/{sid} = { slug, prov, loc, cat, at } (las reglas dejan que lo cambie solo un administrador).
import { doc, getDoc, setDoc, deleteDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

// Dirección pública del marketplace: el ÚNICO lugar de Gestión donde se cambia al pasar al dominio definitivo.
// (VINCULO_API usa la dirección propia de Cloudflare Pages, que no cambia con el dominio.)
export const FERIA_URL = 'https://feria.pekeronapp.com';
const FERIA_HOST = FERIA_URL.replace(/^https:\/\//, '');
// Servidor del marketplace para conectar cuentas (fase 4.2). Dirección propia del proyecto de Cloudflare Pages
// (no cambia ningún dominio). Lo que confirma el administrador lo verifica ese servidor con su token de Gestión.
import { entornoPruebas } from './firebase-config.js';
// Fase 4.4: el entorno de pruebas de Gestión habla con el entorno de pruebas del marketplace (nunca con el real).
export const VINCULO_API = entornoPruebas ? 'https://pekeron-mkt-pruebas.pages.dev/api/vinculo/' : 'https://feria-pekeron.pages.dev/api/vinculo/';

const PROVINCIAS = ['Buenos Aires', 'Ciudad de Buenos Aires', 'Catamarca', 'Chaco', 'Chubut', 'Córdoba', 'Corrientes',
  'Entre Ríos', 'Formosa', 'Jujuy', 'La Pampa', 'La Rioja', 'Mendoza', 'Misiones', 'Neuquén', 'Río Negro', 'Salta',
  'San Juan', 'San Luis', 'Santa Cruz', 'Santa Fe', 'Santiago del Estero', 'Tierra del Fuego', 'Tucumán'];
const LOC_TUC = ['San Miguel de Tucumán', 'Yerba Buena', 'Tafí Viejo', 'Banda del Río Salí', 'Alderetes', 'Las Talitas',
  'Lules', 'El Manantial', 'Famaillá', 'Monteros', 'Concepción', 'Aguilares', 'Simoca', 'Bella Vista',
  'Juan Bautista Alberdi', 'Tafí del Valle', 'Trancas', 'Burruyacú'];
// Mismas categorías que usa la Feria (js/datos/catalogo.js del repo feria-pekeron).
const CATS = [['ropa', 'Ropa y calzado'], ['tecnologia', 'Celulares y tecnología'], ['hogar', 'Hogar y muebles'],
  ['herramientas', 'Herramientas y construcción'], ['vehiculos', 'Motos y repuestos'], ['belleza', 'Belleza y cuidado'],
  ['bebes', 'Bebés y juguetes'], ['deportes', 'Deportes'], ['almacen', 'Almacén y comida'], ['mascotas', 'Mascotas'],
  ['servicios', 'Servicios'], ['otros', 'Otros']];

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Rubro de Gestión → categoría sugerida en la Feria.
function catSugerida(biz) {
  if (biz === 'almacen') return 'almacen';
  if (biz === 'servicios') return 'servicios';
  return 'ropa';
}

const estado = {}; // sid → { cargado, d } (lo que hay guardado en feria/{sid})
const vinc = {};   // sid → { paso: '' | 'codigo' | 'revisar', info, error, ocupado }
const FIJOS = ['fu', 'fg', 'fa']; // autorización de la cuenta del marketplace (se conserva al guardar zona/categoría)

async function llamar(accion, cuerpo) {
  const u = getAuth().currentUser;
  if (!u) throw new Error('Volvé a ingresar a Pekeron.');
  let r;
  try {
    r = await fetch(VINCULO_API + accion, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await u.getIdToken()) }, body: JSON.stringify(cuerpo) });
  } catch { throw new Error('Sin conexión. Probá de nuevo.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'No se pudo completar. Probá de nuevo.');
  return d;
}
function vincHtml(sid, d) {
  const v = vinc[sid] || (vinc[sid] = { paso: '' });
  const err = v.error ? '<div class="k" role="alert" style="margin-top:8px;color:#B42318;font-weight:700">' + esc(v.error) + '</div>' : '';
  let h = '<div style="margin-top:16px;padding:14px;border-radius:14px;background:var(--line)"><b>🔗 Cuenta del marketplace</b>';
  if (d && d.fu) {
    return h + '<div class="k" style="margin:4px 0 10px">✅ Tu tienda está conectada con una cuenta de vendedor del marketplace. Si ya no la usan, desconectala.</div>' +
      '<button class="go alt" data-feria="vdesc">Desconectar cuenta</button>' + err + '</div>';
  }
  if (v.paso === 'revisar' && v.info) {
    return h + '<div class="k" style="margin:4px 0 10px">Vas a conectar tu tienda con esta cuenta:</div>' +
      '<div style="background:var(--card,#fff);border-radius:12px;padding:12px 14px;margin-bottom:10px"><b style="font-size:17px">' + esc(v.info.vendedor.nombre) + '</b><div class="k" style="margin:2px 0 0">' + esc(v.info.vendedor.email) + '</div></div>' +
      '<div class="k" style="margin:0 0 10px">Confirmá solo si es tuya o de alguien de tu negocio.</div>' +
      '<button class="go" data-feria="vconf"' + (v.ocupado ? ' disabled' : '') + '>' + (v.ocupado ? 'Conectando…' : 'Sí, conectar') + '</button>' +
      '<button class="go alt" data-feria="vcancel" style="margin-top:8px">Cancelar</button>' + err + '</div>';
  }
  if (v.paso === 'codigo') {
    return h + '<div class="k" style="margin:4px 0 10px">Escribí el código que te muestra el marketplace en <b>Mi negocio → Conectar mi tienda</b>.</div>' +
      '<input id="fer_cod" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD-EFGH" style="font-size:22px;letter-spacing:.12em;text-align:center;text-transform:uppercase">' +
      '<button class="go" data-feria="vver" style="margin-top:8px"' + (v.ocupado ? ' disabled' : '') + '>' + (v.ocupado ? 'Revisando…' : 'Continuar') + '</button>' +
      '<button class="go alt" data-feria="vcancel" style="margin-top:8px">Cancelar</button>' + err + '</div>';
  }
  return h + '<div class="k" style="margin:4px 0 10px">¿Vendés también con una cuenta en el marketplace? Conectala para que tu tienda y tu cuenta queden unidas. Lo puede hacer solo un administrador.</div>' +
    '<button class="go alt" data-feria="vini">Conectar cuenta</button>' + err + '</div>';
}

function leer(db, sid, alListo) {
  const e = estado[sid] || (estado[sid] = { cargado: false, d: null, pidiendo: false });
  if (e.cargado || e.pidiendo) return;
  e.pidiendo = true;
  // Si las reglas de Firebase todavía no tienen la sección "feria", la lectura da permiso denegado:
  // la tarjeta no se muestra hasta que estén publicadas.
  getDoc(doc(db, 'feria', sid)).then((s) => { e.d = s.exists() ? s.data() : null; e.bloq = false; })
    .catch((er) => { e.d = null; e.bloq = /permission/.test(String(er && (er.code || er.message))); if (e.bloq) setTimeout(() => { e.cargado = false; }, 60000); })
    .then(() => { e.cargado = true; e.pidiendo = false; alListo(); });
}

// ctx: { db, sid, admin, pub (public/info), biz, redibujar }
export function feriaCard(ctx) {
  if (!ctx.admin || !ctx.sid) return '';
  const e = estado[ctx.sid];
  if (!e || !e.cargado) { leer(ctx.db, ctx.sid, ctx.redibujar); }
  if (e && e.bloq) return '';
  const p = ctx.pub || {};
  const d = (e && e.d) || null;
  const on = !!d;
  const cab = '<div class="card" id="feria-card"><b>🛍️ Feria Pekerón</b><div class="k" style="margin:4px 0 0">Mostrá tus productos también en ' +
    '<b>' + FERIA_HOST + '</b>, el marketplace gratis de Tucumán: te encuentran por categoría y zona, y te escriben a tu WhatsApp. ' +
    'Sin comisiones. Solo se ve lo mismo que tu catálogo (nunca costos ni ventas) y lo podés apagar cuando quieras.</div>';
  if (!e || !e.cargado) return cab + '<div class="k" style="margin-top:10px">Cargando…</div></div>';
  if (!p.enabled || !p.slug) {
    return cab + '<div class="k" style="margin-top:12px;padding:12px 14px;border-radius:14px;background:var(--line)">Para sumarte, primero activá tu ' +
      '<b>Catálogo para tus clientes</b> y elegí el <b>link de tu catálogo</b> (más abajo).</div></div>';
  }
  const prov = (d && d.prov) || 'Tucumán';
  const cat = (d && d.cat) || catSugerida(ctx.biz);
  let h = cab + '<label style="display:flex;gap:10px;align-items:center;margin-top:14px;font-weight:600"><input id="fer_on" type="checkbox" style="width:auto"' +
    (on ? ' checked' : '') + '> Mostrar mis productos en la Feria</label>' +
    '<label>Provincia</label><select id="fer_prov">' + PROVINCIAS.map((x) => '<option' + (x === prov ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select>' +
    '<label>Localidad</label><input id="fer_loc" list="fer_locs" maxlength="60" autocomplete="off" placeholder="Ej: San Miguel de Tucumán" value="' + esc((d && d.loc) || '') + '">' +
    '<datalist id="fer_locs">' + LOC_TUC.map((x) => '<option value="' + esc(x) + '">').join('') + '</datalist>' +
    '<label>¿En qué categoría de la Feria va tu negocio?</label><select id="fer_cat">' +
    CATS.map(([id, n]) => '<option value="' + id + '"' + (id === cat ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>' +
    '<button class="go" data-feria="save">Guardar</button>';
  if (on) {
    h += '<div class="k" style="margin-top:10px">✅ Tu tienda está en la Feria. Los cambios de precios y stock se ven ahí en unos 10 minutos.</div>' +
      '<a class="go alt" style="display:block;box-sizing:border-box;text-align:center;text-decoration:none;margin-top:8px" target="_blank" rel="noopener" href="' +
      FERIA_URL + '/#tienda-' + encodeURIComponent(d.slug || p.slug) + '">Ver mi tienda en la Feria</a>';
    h += diagHtml(ctx);
    h += vincHtml(ctx.sid, d);
  }
  return h + '</div>';
}

// ---------- Diagnóstico del catálogo en la Feria (fase 4.5) ----------
// Lee solo la cabecera pública (stores/{sid}/public/cat: cantidad de productos y fecha) una vez por apertura de Ajustes.
// "Publicar ahora" vuelve a armar el resumen con el stock que la app ya tiene en memoria y escribe únicamente
// public/cat*; nunca toca el stock, las ventas ni los costos.
const diag = {}; // sid → { leido, cab, leyendo, msg, ocupado }
function fechaCorta(ms) {
  if (!ms) return '';
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'recién';
  if (m < 60) return 'hace ' + m + ' min';
  if (m < 1440) return 'hace ' + Math.round(m / 60) + ' h';
  return 'hace ' + Math.round(m / 1440) + ' días';
}
function diagHtml(ctx) {
  const g = diag[ctx.sid] || (diag[ctx.sid] = {});
  if (!g.leido && !g.leyendo) {
    g.leyendo = true;
    getDoc(doc(ctx.db, 'stores', ctx.sid, 'public', 'cat')).then((s) => { g.cab = s.exists() ? s.data() : null; })
      .catch(() => { g.cab = undefined; }).finally(() => { g.leido = true; g.leyendo = false; ctx.redibujar(); });
  }
  const st = ctx.catalogo ? ctx.catalogo.estado() : null;
  const cab = (st && st.cabecera && st.publicadoAt) ? st.cabecera : g.cab;
  let txt;
  if (!g.leido) txt = 'Revisando tu catálogo en la Feria…';
  else if (cab === undefined) txt = '⚠️ No se pudo revisar ahora (¿sin conexión?).';
  else if (!cab || !cab.count) txt = '⚠️ Tu catálogo todavía no está publicado en la Feria. Tocá <b>Publicar ahora</b>.';
  else if (cab.on === false) txt = '⚠️ Tu catálogo está apagado. Activá el <b>Catálogo para tus clientes</b>.';
  else txt = '✅ ' + cab.count + ' producto' + (cab.count === 1 ? '' : 's') + ' publicado' + (cab.count === 1 ? '' : 's') + ' en la Feria · actualizado ' + fechaCorta(cab.at);
  if (st && st.error) txt += '<br>⚠️ Último intento con error: ' + esc(st.error);
  if (g.msg) txt += '<br>' + esc(g.msg);
  return '<div class="k" id="fer_diag" style="margin-top:10px;padding:10px 12px;border-radius:12px;background:var(--line)">' + txt +
    '<button class="go alt" data-feria="pub" style="margin-top:8px"' + (g.ocupado ? ' disabled' : '') + '>' + (g.ocupado ? 'Publicando…' : 'Publicar ahora') + '</button></div>';
}
function publicarAhora(c) {
  const g = diag[c.sid] || (diag[c.sid] = {});
  if (!c.catalogo || g.ocupado) return;
  g.ocupado = true; g.msg = ''; c.redibujar();
  c.catalogo.forzar().then((escribio) => {
    const st = c.catalogo.estado();
    g.msg = escribio === 'espera' ? 'La app todavía está cargando tus productos (o estás sin conexión). Probá en unos segundos.' : st.error ? '' : (escribio ? 'Listo: catálogo publicado. La Feria lo muestra en unos minutos.' : 'Ya estaba al día: no hizo falta publicar nada.');
    if (st.cabecera) g.cab = st.cabecera;
  }).catch(() => { g.msg = 'No se pudo publicar. Probá de nuevo con conexión.'; })
    .finally(() => { g.ocupado = false; c.redibujar(); });
}

export function feriaWire(el, ctx) {
  if (!el || el._feria) return;
  el._feria = 1;
  el.addEventListener('click', (ev) => {
    const bv = ev.target.closest && ev.target.closest('[data-feria^="v"]');
    if (bv) { vincClick(bv, ctx()); return; }
    if (ev.target.closest && ev.target.closest('[data-feria="pub"]')) { publicarAhora(ctx()); return; }
    const b = ev.target.closest && ev.target.closest('[data-feria="save"]');
    if (!b) return;
    const c = ctx();
    const p = c.pub || {};
    const on = document.getElementById('fer_on').checked;
    const ref = doc(c.db, 'feria', c.sid);
    const e = estado[c.sid] || (estado[c.sid] = { cargado: true, d: null });
    b.disabled = true;
    let tarea;
    if (!on) {
      tarea = (e.d ? deleteDoc(ref) : Promise.resolve()).then(() => { e.d = null; return 'Listo. Tus productos ya no se muestran en la Feria (tardan hasta 10 minutos en salir).'; });
    } else {
      const loc = document.getElementById('fer_loc').value.trim();
      if (!loc) { b.disabled = false; alert('Escribí tu localidad, así te encuentran los que buscan cerca.'); return; }
      const d = { slug: String(p.slug || ''), prov: document.getElementById('fer_prov').value, loc: loc.slice(0, 60), cat: document.getElementById('fer_cat').value, at: Date.now(), ca: Date.now() };
      for (const k of FIJOS) if (e.d && e.d[k] != null) d[k] = e.d[k];   // no desconectar la cuenta al guardar
      // Fase 4.5: al sumarse, el catálogo resumido se publica en el momento (si no, la Feria lo mostraría como pendiente).
      tarea = setDoc(ref, d).then(() => { e.d = d; if (c.catalogo) c.catalogo.forzar().catch(() => {}); return 'Listo. Tus productos aparecen en la Feria en unos 10 minutos.'; });
    }
    tarea.then((msg) => { b.disabled = false; c.redibujar(); alert(msg); }).catch((er) => {
      b.disabled = false;
      if (/permission/.test(String(er && (er.code || er.message)))) alert('No se pudo guardar: falta actualizar las reglas de Firebase (sección "feria").');
      else c.fail(er);
    });
  });
}

// Conectar / desconectar la cuenta del marketplace (fase 4.2). El servidor verifica el token de este
// administrador, su rol actual en ESTA tienda y el código; recién después de guardar acá la autorización
// (fu/fg, que solo un administrador puede escribir) confirma el vínculo.
async function vincClick(b, c) {
  const sid = c.sid, e = estado[sid] || {}, v = vinc[sid] || (vinc[sid] = { paso: '' }), ref = doc(c.db, 'feria', sid);
  const acc = b.dataset.feria;
  const listo = () => c.redibujar();
  v.error = '';
  if (acc === 'vini') { v.paso = 'codigo'; listo(); setTimeout(() => { const i = document.getElementById('fer_cod'); if (i) i.focus(); }, 50); return; }
  if (acc === 'vcancel') { vinc[sid] = { paso: '' }; listo(); return; }
  if (acc === 'vver') {
    const codigo = (document.getElementById('fer_cod') || {}).value || '';
    if (codigo.replace(/[\s-]/g, '').length !== 8) { v.error = 'El código tiene 8 letras y números.'; listo(); return; }
    v.ocupado = true; v.codigo = codigo; listo();
    try { v.info = await llamar('ver', { codigo }); if (v.info.sid !== sid) throw new Error('Ese código es para otra tienda.'); v.paso = 'revisar'; }
    catch (er) { v.error = er.message; }
    v.ocupado = false; listo(); return;
  }
  if (acc === 'vconf' && v.info) {
    v.ocupado = true; listo();
    const sin = Object.assign({}, e.d); for (const k of FIJOS) delete sin[k];
    const con = Object.assign({}, sin, { fu: v.info.uid, fg: v.info.fg, fa: Date.now(), ca: Date.now() });
    try {
      await setDoc(ref, con); e.d = con;
      await llamar('confirmar', { codigo: v.codigo });
      vinc[sid] = { paso: '' }; listo(); alert('Listo. La cuenta quedó conectada con tu tienda.'); return;
    } catch (er) {
      // Si el servidor no confirmó, se quita la autorización recién guardada.
      try { await setDoc(ref, sin); e.d = sin; } catch { /* queda sin efecto: el servidor no creó el vínculo */ }
      v.error = /permission/.test(String(er && (er.code || er.message))) ? 'Solo un administrador puede conectar la cuenta.' : er.message;
    }
    v.ocupado = false; listo(); return;
  }
  if (acc === 'vdesc') {
    if (!confirm('¿Desconectar la cuenta del marketplace? Para volver a conectarla hace falta un código nuevo.')) return;
    const sin = Object.assign({}, e.d, { ca: Date.now() }); for (const k of FIJOS) delete sin[k];
    try {
      await setDoc(ref, sin); e.d = sin;
      llamar('desvincular-gestion', { sid }).catch(() => { /* igual se corta en el próximo refresco del marketplace */ });
      listo(); alert('Listo. La cuenta quedó desconectada.');
    } catch (er) { v.error = er.message; listo(); }
  }
}
