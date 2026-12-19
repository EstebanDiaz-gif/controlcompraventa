// Pantalla "Promociones" de la app (administrador). Sirve para todos los rubros.
// Guarda en stores/{sid}/public/promos = {list:[...]} y la foto de cada promo en public/promoimg_{id}.
import { doc, getDoc, setDoc, writeBatch, deleteField } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { MAX_PROMOS, vigentes, tituloCant, precioNormal, ahorro, etqCant } from './promos.js';
import { abrirInsta } from './insta.js';
import { openScanner, findByCode, canScan, beep } from './scanner.js';

// X: db, $, esc, money, fail, canWrite, blockedCard, sid(), biz(), prm(), productos() → [{id,n,pn,img}], cats() → [..], readPhoto, rnd, tab(), show(t)
export function createPromos(X) {
  const { db, $, esc, money } = X;
  let E = null, Q = '';            // promo en edición, búsqueda de productos
  const ref = (id) => doc(db, 'stores', X.sid(), 'public', id);
  const list = () => (X.prm() || []).slice();
  const fdate = (ms) => { const d = new Date(ms); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); };
  const dval = (ms) => { if (!ms) return ''; const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const unidad = () => X.biz() === 'almacen' ? 'productos' : X.biz() === 'servicios' ? '' : 'prendas';
  const prodById = (id) => X.productos().find((p) => p.id === id);
  function failW(e) { if (e && /permission/.test(String(e.code || e.message))) alert('No se pudo guardar: tu usuario no tiene permiso (solo administradores).'); else X.fail(e); }
  function guardar(nueva, extra) {
    const b = writeBatch(db);
    b.set(ref('promos'), { list: nueva, at: Date.now() });
    (extra || []).forEach((f) => f(b));
    return b.commit().catch(failW);
  }

  function draw() {
    const box = $('s-promo');
    if (!X.canWrite()) { box.innerHTML = X.blockedCard(); return; }
    if (E) { drawEdit(); return; }
    const L = list(), now = Date.now(), vig = vigentes(L, now).map((p) => p.id);
    let h = '<button class="x" data-pm="back" style="font-size:14px;text-decoration:underline;margin-bottom:10px">← Volver</button>' +
      '<div class="card"><b style="font-size:19px">🔥 Promociones</b><div class="k" style="margin-top:4px">Aparecen arriba de todo en tu catálogo y tus clientes las agregan al pedido.' + (X.biz() === 'almacen' ? ' También las cobrás desde la Caja.' : '') + '</div>' +
      '<div class="row" style="gap:8px;margin-top:6px"><button class="go" data-pm="new" data-t2="combo">+ Combo o precio especial</button><button class="go alt" data-pm="new" data-t2="cant">+ Por cantidad (2 x $90.000 o % OFF)</button></div>' +
      '<div class="k" style="margin-top:10px">Ejemplos: <i>Fernet + Coca a $12.000</i> · <i>2 x $90.000 en zapatillas</i> · <i>Llevando 3 o más prendas, 15% OFF</i>. Todas pueden tener fecha de vencimiento y se publican en tu estado de WhatsApp o en tus redes con <b>📲 Publicar</b>.</div></div>';
    h += '<div class="card"><b>Tus promociones</b>';
    if (!L.length) h += '<div class="empty">Todavía no creaste promociones.</div>';
    L.forEach((p) => {
      const on = vig.indexOf(p.id) >= 0, venc = p.hasta && now > p.hasta;
      const t = p.t === 'cant' ? tituloCant(p, unidad()) : p.titulo;
      const det = p.t === 'cant' ? (p.px > 0 ? 'Cada ' + p.min + ' pagan ' + money(p.px) + ', se aplica solo en el pedido' : 'Descuento automático en el pedido') : money(p.precio) + (p.antes > p.precio ? ' <s style="opacity:.6">' + money(p.antes) + '</s> · ahorrás ' + ahorro(p) + '%' : '') + (p.items && p.items.length ? ' · ' + p.items.map((i) => (i.q > 1 ? i.q + '× ' : '') + esc(i.n)).join(' + ') : '');
      h += '<div class="it"><div><b>' + (p.t === 'cant' ? '🏷️ ' : '🔥 ') + esc(t) + '</b><small>' + det + '</small><small>' + (venc ? '<span class="neg">Vencida el ' + fdate(p.hasta) + '</span>' : p.on === false ? 'Pausada' : (p.hasta ? 'Activa hasta el ' + fdate(p.hasta) : 'Activa')) + '</small></div>' +
        '<div style="white-space:nowrap">' + (X.igBase && !venc ? '<button class="x" data-pm="ig" data-id="' + esc(p.id) + '" style="font-size:14px;text-decoration:underline">📲 Publicar</button> ' : '') + '<button class="x" data-pm="edit" data-id="' + esc(p.id) + '" style="font-size:14px;text-decoration:underline">Editar</button> <button class="x" data-pm="tog" data-id="' + esc(p.id) + '" style="font-size:14px;text-decoration:underline">' + (p.on === false ? 'Activar' : 'Pausar') + '</button> <button class="x" data-pm="del" data-id="' + esc(p.id) + '" aria-label="Borrar">×</button></div></div>';
    });
    box.innerHTML = h + '</div>' + ofertasCard();
    const oq = $('pe_ofq'); if (oq) oq.oninput = () => { OQ = oq.value; ofRes(); };
  }
  // Productos con precio tachado (la oferta se pone en la ficha del producto). Desde acá se ven todos juntos y se publican.
  let OQ = '';
  function ofertasCard() {
    const L = X.ofertas && X.ofertas(); if (!L) return '';
    return '<div class="card"><b>🏷️ Productos en oferta</b><div class="k" style="margin-top:4px">Los que tienen el precio de antes tachado en el catálogo. Para ponerle oferta a otro, buscalo acá abajo y usá <b>Poner en oferta</b>.</div>' +
      (L.length ? L.map((p) => '<div class="it"><div><b>' + esc(p.n) + '</b><small>' + money(p.pn) + ' <s style="opacity:.6">' + money(p.pa) + '</s> · -' + Math.round((1 - p.pn / p.pa) * 100) + '%</small></div>' +
        '<div style="white-space:nowrap"><button class="x" data-pm="ofig" data-id="' + esc(p.id) + '" style="font-size:14px;text-decoration:underline">📲 Publicar</button> <button class="x" data-pm="ofed" data-id="' + esc(p.id) + '" style="font-size:14px;text-decoration:underline">Editar</button></div></div>').join('')
        : '<div class="empty">Todavía no tenés productos en oferta.</div>') +
      '<input id="pe_ofq" type="search" placeholder="Buscar un producto para ponerlo en oferta" autocomplete="off" value="' + esc(OQ) + '" style="margin-top:10px"><div id="pe_ofr"></div></div>';
  }
  function ofRes() {
    const e = $('pe_ofr'); if (!e) return; const t = OQ.trim().toLowerCase(); if (!t) { e.innerHTML = ''; return; }
    const r = X.productos().filter((p) => (p.n + ' ' + (p.s || '')).toLowerCase().indexOf(t) >= 0).slice(0, 8);
    e.innerHTML = r.map((p) => '<button class="pl" data-pm="ofed" data-id="' + esc(p.id) + '"><span><b>' + esc(p.n) + '</b><small>' + (p.pn ? money(p.pn) : 'sin precio') + '</small></span><b>Poner en oferta</b></button>').join('') || '<div class="k" style="margin-top:6px">No encontré ese producto.</div>';
  }

  // Publicar la promo en el estado de WhatsApp o en Instagram, con las fotos de sus productos (o la foto propia de la promo).
  function publicar(id) {
    const p = list().find((x) => x.id === id); if (!p || !X.igBase) return;
    const fotos = (p.items || []).map((i) => X.fotoDe && X.fotoDe(i.id)).filter(Boolean);
    const abrir = (propia) => abrirInsta(Object.assign(X.igBase(), {
      dest: 'wa', promo: p, nombre: p.t === 'cant' ? tituloCant(p, unidad()) : p.titulo, precio: p.t === 'cant' ? 0 : +p.precio || 0, antes: +p.antes || 0,
      foto: propia || fotos[0] || '', fotos: propia ? [propia] : fotos, detalle: p.desc || ''
    }));
    if (p.img && p.t === 'combo') getDoc(ref('promoimg_' + id)).then((d) => abrir((d.exists() && d.data().f) || ''), () => abrir(''));
    else abrir('');
  }

  function nuevo(t) {
    E = t === 'cant' ? { id: 'p' + X.rnd(9), t: 'cant', min: 2, pct: 10, px: 0, mod: X.biz() === 'almacen' ? 'pct' : 'px', cat: '', on: true, _new: 1 }
      : { id: 'p' + X.rnd(9), t: 'combo', titulo: '', desc: '', precio: '', antes: '', items: [], on: true, _new: 1 };
    Q = ''; draw(); window.scrollTo(0, 0);
  }
  function editar(id) { const p = list().find((x) => x.id === id); if (!p) return; E = JSON.parse(JSON.stringify(p)); E.items = E.items || []; if (E.t === 'cant') E.mod = E.px > 0 ? 'px' : 'pct'; Q = ''; draw(); window.scrollTo(0, 0); }

  function drawEdit() {
    const box = $('s-promo'), cats = X.cats(), sinProd = X.biz() === 'servicios';
    let h = '<button class="x" data-pm="cancel" style="font-size:14px;text-decoration:underline;margin-bottom:10px">← Volver a promociones</button><div class="card">';
    if (E.t === 'cant') {
      const px = E.mod === 'px', ch = (k, t) => '<button type="button" data-pm="mod" data-id="' + k + '" style="flex:1;border:0;border-radius:10px;padding:10px 6px;font:inherit;font-weight:700;cursor:pointer;' + (E.mod === k ? 'background:var(--btn);color:var(--btnink,#fff)' : 'background:transparent;color:var(--ink)') + '">' + t + '</button>';
      h += '<b style="font-size:19px">Promo por cantidad</b><div class="k" style="margin-top:4px">Se aplica sola en el pedido cuando el cliente lleva la cantidad.</div>' +
        '<div style="display:flex;gap:6px;background:var(--card,#f4f3f0);padding:5px;border-radius:14px;margin-top:10px">' + ch('px', 'Precio fijo (2 x $90.000)') + ch('pct', '% de descuento') + '</div>' +
        (px ? '<div class="row"><div><label>Cantidad</label><input id="pe_min" type="number" inputmode="numeric" min="2" value="' + esc(E.min) + '"></div><div><label>Pagan en total</label><input id="pe_px" type="number" inputmode="numeric" min="1" placeholder="Ej: 90000" value="' + esc(E.px || '') + '"></div></div>' +
          '<div class="k" style="margin-top:6px">Cada ' + esc(E.min || 2) + ' unidades se cobran a ese precio. Si llevan más, se arman grupos de a ' + esc(E.min || 2) + '.</div>'
          : '<div class="row"><div><label>Llevando (mínimo)</label><input id="pe_min" type="number" inputmode="numeric" min="2" value="' + esc(E.min) + '"></div><div><label>Descuento %</label><input id="pe_pct" type="number" inputmode="numeric" min="1" max="90" value="' + esc(E.pct) + '"></div></div>') +
        '<label>¿En qué productos?</label><select id="pe_cat"><option value="">En todos</option>' + cats.map((c) => '<option' + (E.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select>' +
        (cats.length ? '' : '<div class="k" style="margin-top:6px">Para aplicarlo a una sola categoría, primero poné categorías a tus productos (Stock → Editar).</div>') +
        '<div class="bn" id="pe_prev" style="margin:14px 0 0"></div>';
    } else {
      const its = E.items.map((it, i) => '<div class="it"><div><b>' + esc(it.n) + '</b>' + (prodById(it.id) ? '<small>' + money(prodById(it.id).pn || 0) + ' c/u</small>' : '') + '</div><div style="display:flex;gap:6px;align-items:center"><button class="qb" data-pm="iq" data-i="' + i + '" data-d="-1">−</button><b style="min-width:22px;text-align:center">' + it.q + '</b><button class="qb" data-pm="iq" data-i="' + i + '" data-d="1">+</button><button class="x" data-pm="irm" data-i="' + i + '" aria-label="Quitar">×</button></div></div>').join('');
      const normal = precioNormal(E.items, (id) => (prodById(id) || {}).pn);
      h += '<b style="font-size:19px">' + (E._new ? 'Nueva promo' : 'Editar promo') + '</b>' +
        '<label>Título</label><input id="pe_tit" maxlength="60" autocomplete="off" placeholder="' + (X.biz() === 'almacen' ? 'Ej: Fernet + Coca' : sinProd ? 'Ej: Corte + barba de regalo' : 'Ej: 2 remeras básicas') + '" value="' + esc(E.titulo) + '">' +
        '<label>Descripción (opcional)</label><input id="pe_desc" maxlength="140" autocomplete="off" placeholder="' + (sinProd ? 'Ej: Válido de lunes a jueves' : 'Ej: Fernet Branca 750 ml + Coca-Cola 2,25 L') + '" value="' + esc(E.desc) + '">' +
        (sinProd ? '' : '<label>¿Qué productos incluye? (opcional)</label><div class="k" style="margin:0 0 6px">Si los elegís, ' + (X.biz() === 'almacen' ? 'en la Caja la promo se aplica sola cuando pasás esos productos (en cualquier orden, aunque lleve otras cosas), se descuentan del stock y ' : '') + 'el catálogo muestra sus fotos.</div><div id="pe_items">' + (its || '') + '</div>' +
          (X.biz() === 'almacen' && canScan() ? '<button type="button" class="go alt" data-pm="scan" style="margin-top:6px">📷 Escanear los productos de la promo</button>' : '') +
          '<input id="pe_q" type="search" placeholder="' + (X.biz() === 'almacen' ? 'Buscar o pasar el lector de códigos' : 'Buscar producto para agregar') + '" autocomplete="off" value="' + esc(Q) + '" style="margin-top:6px"><div id="pe_res"></div>') +
        '<div class="row"><div><label>Precio de la promo</label><input id="pe_pre" type="number" inputmode="numeric" min="0" placeholder="0" value="' + esc(E.precio) + '"></div><div><label>Precio normal (opcional)</label><input id="pe_ant" type="number" inputmode="numeric" min="0" placeholder="' + (normal ? normal : 'Para mostrar el ahorro') + '" value="' + esc(E.antes || '') + '"></div></div>' +
        '<div class="tot" id="pe_ah"></div>' +
        '<label>Foto (opcional)</label><div style="display:flex;gap:12px;align-items:center"><img id="pe_ph" alt="" style="width:64px;height:64px;object-fit:cover;border-radius:12px;' + (E._img ? '' : 'display:none') + '" src="' + esc(E._img || '') + '"><input id="pe_f" type="file" accept="image/*" style="flex:1"></div>' +
        (E.img && !E._img ? '<div class="k" style="margin-top:6px">Ya tiene una foto cargada. Elegí otra para reemplazarla.</div>' : '');
    }
    h += '<label>Válida hasta (opcional)</label><input id="pe_has" type="date" value="' + dval(E.hasta) + '">' +
      '<label style="display:flex;gap:10px;align-items:center;margin-top:14px;font-weight:600"><input id="pe_on" type="checkbox" style="width:auto"' + (E.on !== false ? ' checked' : '') + '> Activa</label>' +
      '<button class="go" data-pm="save">Guardar promo</button>' + (E._new ? '' : '<button class="x" data-pm="del" data-id="' + esc(E.id) + '" style="display:block;margin:16px auto 0;font-size:14px;text-decoration:underline;color:var(--buy)">Borrar esta promo</button>') + '</div>';
    box.innerHTML = h;
    sync();
    if (E.t === 'cant') { ['pe_min', 'pe_pct', 'pe_px', 'pe_cat'].forEach((i) => { if ($(i)) { $(i).oninput = prev; $(i).onchange = prev; } }); prev(); return; }
    const q = $('pe_q');
    if (q) { q.oninput = () => { Q = q.value; res(); }; q.onkeydown = (ev) => { if (ev.key !== 'Enter') return; const p = porCodigo(q.value); if (p) { ev.preventDefault(); sync(); sumar(p); Q = ''; drawEdit(); const q2 = $('pe_q'); if (q2) q2.focus(); } }; res(); }
    ['pe_pre', 'pe_ant'].forEach((i) => { $(i).oninput = ah; }); ah();
    $('pe_f').onchange = function () { const f = this.files && this.files[0]; if (!f) return; X.readPhoto(f, (o) => { if (!o) { alert('No pude leer esa foto.'); return; } E._img = o; const v = $('pe_ph'); v.src = o; v.style.display = ''; }); };
  }
  // Productos por código de barras (cámara o lector USB que escribe el código y Enter).
  const porCodigo = (c) => { c = String(c || '').trim(); return c.length >= 3 ? findByCode(X.productos(), c) : null; };
  // Suma un producto al combo (si ya estaba, una unidad más) y completa el título y la descripción mientras no los hayan escrito.
  function sumar(p) {
    const it = E.items.find((i) => i.id === p.id);
    if (it) it.q += 1; else E.items.push({ id: p.id, n: p.n, q: 1 });
    autoTextos();
    return it ? it.q : 1;
  }
  const corto = (n) => String(n || '').replace(/\s+\d+([.,]\d+)?\s*(ml|cc|l|lt|lts|g|gr|kg|cm3|u|un|x\s*\d+)\b.*$/i, '').trim() || String(n || '');
  function autoTextos() {
    const nom = (it) => (it.q > 1 ? it.q + ' ' : '') + corto(it.n), des = (it) => (it.q > 1 ? it.q + ' × ' : '') + it.n;
    const t = E.items.map(nom).join(' + ').slice(0, 60), d = E.items.map(des).join(' + ').slice(0, 140);
    if (!E.titulo || E.titulo === E._autoT) { E.titulo = t; E._autoT = t; }
    if (!E.desc || E.desc === E._autoD) { E.desc = d; E._autoD = d; }
  }
  function escanear() {
    sync();
    openScanner({
      title: 'Escaneá los productos de la promo', multi: true,
      onCode(code) {
        const p = porCodigo(code);
        if (!p) return { ok: false, msg: 'No hay ningún producto con el código ' + code + '. Cargalo primero en Stock.' };
        const q = sumar(p);
        return { ok: true, msg: '✓ ' + p.n + (q > 1 ? ' (' + q + ')' : '') + '  ·  ' + E.items.length + ' en la promo' };
      },
      onClose: () => drawEdit()
    });
  }
  // guarda en E lo que se escribió (para no perderlo al redibujar)
  function sync() {
    if (!E) return;
    const v = (i) => ($(i) ? $(i).value : undefined);
    if (E.t === 'cant') { if (v('pe_min') !== undefined) { E.min = Math.floor(+v('pe_min')) || 0; if (v('pe_pct') !== undefined) E.pct = Math.floor(+v('pe_pct')) || 0; if (v('pe_px') !== undefined) E.px = Math.round(+v('pe_px')) || 0; E.cat = v('pe_cat'); } }
    else if (v('pe_tit') !== undefined) { E.titulo = v('pe_tit'); E.desc = v('pe_desc'); E.precio = v('pe_pre'); E.antes = v('pe_ant'); }
    if (v('pe_has') !== undefined) { const d = v('pe_has'); E.hasta = d ? new Date(d + 'T23:59:59').getTime() : 0; E.on = $('pe_on').checked; }
  }
  function prev() { if (!E) return; sync(); const e = $('pe_prev'); if (e) e.innerHTML = '<b>Así se ve en el catálogo:</b><br>🏷️ ' + esc(tituloCant(E.mod === 'px' ? Object.assign({}, E, { pct: 0 }) : Object.assign({}, E, { px: 0 }), unidad())); }
  function ah() {
    const e = $('pe_ah'); if (!e) return;
    const pre = +$('pe_pre').value, ant = +$('pe_ant').value || precioNormal(E.items, (id) => (prodById(id) || {}).pn);
    const nor = precioNormal(E.items, (id) => (prodById(id) || {}).pn);
    e.textContent = pre > 0 && E.items.length && nor > 0 && pre >= nor ? '⚠️ Sueltos cuestan ' + money(nor) + ': con ese precio no hay descuento y la Caja no aplica la promo.'
      : pre > 0 && ant > pre ? 'El cliente ahorra ' + money(ant - pre) + ' (' + Math.round((1 - pre / ant) * 100) + '%)' : '';
  }
  function res() {
    const e = $('pe_res'); if (!e) return;
    const t = Q.trim().toLowerCase();
    if (!t) { e.innerHTML = ''; return; }
    const r = X.productos().filter((p) => (p.n + ' ' + (p.s || '')).toLowerCase().indexOf(t) >= 0 && !E.items.some((i) => i.id === p.id)).slice(0, 8);
    e.innerHTML = r.map((p) => '<button class="pl" data-pm="iadd" data-id="' + esc(p.id) + '"><span><b>' + esc(p.n) + '</b><small>' + (p.pn ? money(p.pn) : 'sin precio') + '</small></span><b>+</b></button>').join('') || '<div class="k" style="margin-top:6px">No encontré ese producto.</div>';
  }

  function save() {
    sync();
    const L = list(), i = L.findIndex((x) => x.id === E.id);
    if (i < 0 && L.length >= MAX_PROMOS) { alert('Podés tener hasta ' + MAX_PROMOS + ' promociones. Borrá alguna que ya no uses.'); return; }
    let p;
    if (E.t === 'cant') {
      if (!(E.min >= 2)) { alert('El mínimo tiene que ser 2 o más.'); return; }
      if (E.mod === 'px') {
        if (!(E.px > 0)) { alert('Poné cuánto pagan por las ' + E.min + ' (ej: 90000).'); return; }
        p = { id: E.id, t: 'cant', min: E.min, px: E.px, cat: E.cat || '', on: E.on !== false };
      } else {
        if (!(E.pct >= 1 && E.pct <= 90)) { alert('El descuento tiene que estar entre 1% y 90%.'); return; }
        p = { id: E.id, t: 'cant', min: E.min, pct: E.pct, cat: E.cat || '', on: E.on !== false };
      }
    } else {
      const tit = String(E.titulo || '').trim(), pre = Math.round(+E.precio);
      if (!tit) { alert('Escribí el título de la promo.'); return; }
      if (!(pre > 0)) { alert('Poné el precio de la promo.'); return; }
      const ant = Math.round(+E.antes) || precioNormal(E.items, (id) => (prodById(id) || {}).pn) || 0;
      p = { id: E.id, t: 'combo', titulo: tit.slice(0, 60), desc: String(E.desc || '').trim().slice(0, 140), precio: pre, antes: ant > pre ? ant : 0,
        items: E.items.map((it) => ({ id: it.id, n: it.n, q: it.q })), on: E.on !== false };
      if (E._img || E.img) p.img = 1;
    }
    if (E.hasta) p.hasta = E.hasta;
    if (i >= 0) L[i] = p; else L.unshift(p);
    const img = E._img, id = E.id;
    guardar(L, img ? [(b) => b.set(ref('promoimg_' + id), { f: img })] : []);
    E = null; draw();
  }

  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('[data-pm]'); if (!el || X.tab() !== 'promo') return;
    const a = el.dataset.pm, id = el.dataset.id, i = +el.dataset.i;
    if (a === 'back') X.show(X.volver());
    else if (a === 'new') nuevo(el.dataset.t2);
    else if (a === 'edit') editar(id);
    else if (a === 'ig') publicar(id);
    else if (a === 'mod') { sync(); E.mod = id; drawEdit(); }
    else if (a === 'ofig') { if (X.pubOferta) X.pubOferta(id); }
    else if (a === 'ofed') { if (X.editOferta) X.editOferta(id); }
    else if (a === 'cancel') { E = null; draw(); }
    else if (a === 'save') save();
    else if (a === 'tog') { const L = list(), p = L.find((x) => x.id === id); if (p) { p.on = p.on === false; guardar(L); } }
    else if (a === 'del') {
      const L = list(), p = L.find((x) => x.id === id); if (!p) { E = null; draw(); return; }
      if (!confirm('¿Borrar esta promo?')) return;
      guardar(L.filter((x) => x.id !== id), [(b) => b.delete(ref('promoimg_' + id))]); E = null; draw();
    }
    else if (a === 'scan') escanear();
    else if (a === 'iadd') { sync(); const p = prodById(id); if (p) sumar(p); Q = ''; drawEdit(); const q = $('pe_q'); if (q) q.focus(); }
    else if (a === 'iq') { sync(); const it = E.items[i]; if (it) it.q = Math.max(1, it.q + +el.dataset.d); autoTextos(); drawEdit(); }
    else if (a === 'irm') { sync(); E.items.splice(i, 1); autoTextos(); drawEdit(); }
  });

  return {
    draw, editing: () => !!E,
    // tarjeta para Equipo
    card() {
      const L = vigentes(X.prm(), Date.now());
      return '<div class="card"><b>🔥 Promociones</b><div class="k" style="margin:4px 0 0">Combos, precios especiales y descuentos por cantidad que se muestran en tu catálogo.</div>' +
        (L.length ? '<div class="k" style="margin-top:8px"><b>' + L.length + ' activa' + (L.length === 1 ? '' : 's') + ':</b> ' + L.slice(0, 3).map((p) => esc(p.t === 'cant' ? tituloCant(p, unidad()) : p.titulo)).join(' · ') + (L.length > 3 ? '…' : '') + '</div>' : '') +
        // Las ofertas de un producto (precio tachado) se ponen en la ficha del producto, no acá: lo avisamos para que se encuentre.
        (X.biz() === 'productos' || X.biz() === 'ambos' ? '<div class="k" style="margin-top:8px">🏷️ <b>¿Un producto en oferta, con el precio tachado?</b> Andá a Stock, tocá <b>Editar</b> en el producto y usá <b>Poner en oferta</b>.</div>' : '') +
        '<button class="go alt" data-t="promo">Administrar promociones</button></div>';
    }
  };
}
