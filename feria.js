// Feria Pekerón (feria.pekeronapp.com): la tienda elige si sus productos aparecen también en la Feria.
// Es opcional y se puede apagar cuando quiera. La Feria solo LEE el catálogo público (lo mismo que ve
// cualquiera en pekeronapp.com/<tienda>); no ve costos, ganancias ni ventas, y no escribe nada en Gestión.
// Se guarda en feria/{sid} = { slug, prov, loc, cat, at } (las reglas dejan que lo cambie solo un administrador).
import { doc, getDoc, setDoc, deleteDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

export const FERIA_URL = 'https://feria.pekeronapp.com';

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
    '<b>feria.pekeronapp.com</b>, el marketplace gratis de Tucumán: te encuentran por categoría y zona, y te escriben a tu WhatsApp. ' +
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
  }
  return h + '</div>';
}

export function feriaWire(el, ctx) {
  if (!el || el._feria) return;
  el._feria = 1;
  el.addEventListener('click', (ev) => {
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
      const d = { slug: String(p.slug || ''), prov: document.getElementById('fer_prov').value, loc: loc.slice(0, 60), cat: document.getElementById('fer_cat').value, at: Date.now() };
      tarea = setDoc(ref, d).then(() => { e.d = d; return 'Listo. Tus productos aparecen en la Feria en unos 10 minutos.'; });
    }
    tarea.then((msg) => { b.disabled = false; c.redibujar(); alert(msg); }).catch((er) => {
      b.disabled = false;
      if (/permission/.test(String(er && (er.code || er.message)))) alert('No se pudo guardar: falta actualizar las reglas de Firebase (sección "feria").');
      else c.fail(er);
    });
  });
}
