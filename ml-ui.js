// MercadoLibre en la app: conectar la cuenta (Ajustes → Mi catálogo) y publicar un producto del stock con un borrador.
// El servidor (worker/src/ml.js) guarda la clave del negocio, sugiere la categoría, trae los datos que pide MercadoLibre
// y publica. Acá se arma el borrador con lo que ya está cargado en Pekeron: nombre, fotos, precio, talles y stock.
// X: { fetch(path, body) → Promise(json), sid(), sname(), isAdm(), esc, money, vuelta() (url de vuelta), alCambiar() }

const PCT = 'pk_mlpct';
let EST = null, ESTSID = '', ESTP = null;
let cssOk = false;
function css() {
  if (cssOk) return; cssOk = true;
  const s = document.createElement('style');
  s.textContent = '.mlx{position:fixed;inset:0;z-index:70;background:rgba(0,0,0,.55);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:12px}' +
    '.mlx>.mlb{background:var(--card);color:var(--ink);border-radius:24px;width:100%;max-width:620px;margin:auto;padding:20px 18px 22px}' +
    '.mlx h3{margin:0;font-size:20px;display:flex;align-items:center;gap:10px}.mlx h3 i{width:30px;height:30px;border-radius:9px;background:#FFE600;display:inline-flex;align-items:center;justify-content:center;font-style:normal;font-size:17px}' +
    '.mlx .mls{margin-top:18px}.mlx .mls>b{display:block;font-size:15px;margin-bottom:6px}.mlx label{display:block;font-size:13px;font-weight:700;color:var(--mut);margin:10px 0 4px}' +
    '.mlx input,.mlx select,.mlx textarea{width:100%;box-sizing:border-box;font:inherit;font-size:15px}.mlx textarea{min-height:70px;padding:10px 12px;border-radius:14px}' +
    '.mlx .mlf{display:flex;gap:8px;flex-wrap:wrap}.mlx .mlf img{width:72px;height:72px;object-fit:cover;border-radius:12px;border:2px solid var(--line)}.mlx .mlf img.off{opacity:.3}' +
    '.mlx .mlc{display:grid;gap:6px}.mlx .mlc button{display:block;width:100%;text-align:left;border:0;border-radius:14px;padding:11px 13px;background:var(--line);color:var(--ink);font:inherit;cursor:pointer}' +
    '.mlx .mlc button.on{background:color-mix(in srgb,var(--sell) 16%,transparent);box-shadow:inset 0 0 0 2px var(--sell)}.mlx .mlc small{display:block;color:var(--mut);font-size:12.5px;margin-top:2px}' +
    '.mlx .mlt{width:100%;border-collapse:collapse;font-size:14px}.mlx .mlt td,.mlx .mlt th{padding:5px 4px;text-align:left}.mlx .mlt th{font-size:12px;color:var(--mut)}.mlx .mlt input,.mlx .mlt select{padding:8px 10px;font-size:14px}.mlx .mlt [data-mlt="color"]{max-width:120px}.mlx .mlt select{min-width:104px}' +
    '.mlx .mle{background:#FDECEC;color:#8A1C1C;border-radius:14px;padding:12px 14px;margin-top:14px;font-size:14px}.mlx .mle li{margin:3px 0}' +
    '.mlx .mlok{background:#E7F7EC;color:#14532D;border-radius:16px;padding:16px;margin-top:14px}.mlx .mlok a{display:block;margin-top:8px;font-weight:800;color:#14532D}' +
    '.mlx .mlbar{display:flex;gap:8px;margin-top:20px}.mlx .mlbar .go{margin:0}.mlx .mlp{font-size:22px;font-weight:900}' +
    '.mlx .mlseg{display:flex;gap:6px;flex-wrap:wrap}.mlx .mlseg button{flex:1;min-width:110px;border:0;border-radius:12px;padding:10px;background:var(--line);color:var(--ink);font:inherit;font-weight:700;cursor:pointer;text-align:center}.mlx .mlseg button small{display:block;font-weight:500;font-size:11.5px;color:var(--mut)}' +
    '.mlx .mlseg button.on{background:var(--btn);color:var(--btnink)}.mlx .mlseg button.on small{color:inherit;opacity:.85}';
  document.head.appendChild(s);
}
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

export function createML(X) {
  const esc = X.esc;
  function estado(forzar) {
    const sid = X.sid();
    if (!forzar && ESTSID === sid && (EST || ESTP)) return EST ? Promise.resolve(EST) : ESTP;
    ESTSID = sid; EST = null;
    ESTP = X.fetch('/ml/estado', { sid }).then((d) => { if (ESTSID === sid) { EST = d; ESTP = null; } return d; }, (e) => { ESTP = null; throw e; });
    return ESTP;
  }
  // ---------- Ajustes → Mi catálogo ----------
  function card() {
    if (!X.isAdm()) return '';
    const d = ESTSID === X.sid() ? EST : null;
    if (!d) { estado().then(() => { const c = document.getElementById('mlc'); if (c) c.outerHTML = card(); }, () => { const c = document.getElementById('mlc'); if (c) c.innerHTML = '<b>🟡 MercadoLibre</b><div class="k" style="margin-top:4px">No pude ver la conexión. Revisá internet y volvé a entrar.</div>'; }); }
    let h = '<div class="card" id="mlc"><b style="display:flex;align-items:center;gap:8px"><span style="width:26px;height:26px;border-radius:8px;background:#FFE600;display:inline-flex;align-items:center;justify-content:center">🤝</span>MercadoLibre</b>';
    if (!d) return h + '<div class="k" style="margin-top:6px">Cargando…</div></div>';
    if (!d.listo) return h + '<div class="k" style="margin-top:6px">Muy pronto vas a poder publicar tus productos en MercadoLibre con un botón, desde tu stock.</div></div>';
    if (!d.on) return h + '<div class="k" style="margin:6px 0 0">Conectá tu cuenta de MercadoLibre y publicá tus productos desde tu stock con un botón: se arma la publicación con el nombre, las fotos, el precio y los talles que ya cargaste.</div><button class="go" data-ml="conectar" style="margin-top:12px;background:#FFE600;color:#2D3277">Conectar MercadoLibre</button></div>';
    const n = Object.keys(d.pubs || {}).length;
    return h + '<div class="bn ok" style="margin:10px 0 0">Conectada como <b>' + esc(d.nick || 'tu cuenta') + '</b>' + (n ? ' · ' + n + (n === 1 ? ' producto publicado' : ' productos publicados') : '') + '</div>' +
      '<div class="k" style="margin-top:8px">Para publicar: entrá a <b>Stock</b>, tocá un producto y después <b>Publicar en MercadoLibre</b>.</div>' +
      '<button class="x" data-ml="desconectar" style="margin-top:10px;font-size:14px;text-decoration:underline">Desconectar</button></div>';
  }
  function conectar(bt) {
    if (bt) { bt.disabled = true; bt.textContent = 'Abriendo MercadoLibre…'; }
    X.fetch('/ml/conectar', { sid: X.sid(), vuelta: X.vuelta() }).then((d) => { location.href = d.url; })
      .catch((e) => { if (bt) { bt.disabled = false; bt.textContent = 'Conectar MercadoLibre'; } alert(e.message || 'No pude abrir MercadoLibre.'); });
  }
  function desconectar() {
    if (!confirm('¿Desconectar tu cuenta de MercadoLibre? Lo que ya publicaste sigue en MercadoLibre.')) return;
    X.fetch('/ml/desconectar', { sid: X.sid() }).then(() => estado(true)).then(() => X.alCambiar(), (e) => alert(e.message));
  }
  // Vuelta de MercadoLibre a la app (?ml=ok&mlsid=…)
  function vuelta(alListo) {
    let q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
    const r = q.get('ml'), sid = q.get('mlsid'); if (!r || !sid) return;
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* */ }
    const go = () => { if (X.sid() !== sid || !X.isAdm()) { setTimeout(go, 500); return; }
      estado(true).catch(() => null).then(() => { alListo(); if (r === 'ok') alert('¡Listo! Tu MercadoLibre quedó conectado. Ahora entrá a Stock, tocá un producto y "Publicar en MercadoLibre".'); else alert(r === 'no' ? 'No se conectó MercadoLibre (cancelaste el permiso).' : 'No se pudo conectar MercadoLibre. Probá de nuevo.'); }); };
    go();
  }
  // ---------- en el producto ----------
  function botonProducto(clave) {
    if (!X.isAdm()) return '';
    const d = ESTSID === X.sid() ? EST : null;
    if (!d) { estado().then(() => { const b = document.getElementById('mlbp'); if (b) b.outerHTML = botonProducto(clave); }, () => {}); return '<div id="mlbp"></div>'; }
    if (!d.listo) return '<div id="mlbp"></div>';
    const p = (d.pubs || {})[clave];
    return '<div id="mlbp" style="margin-top:18px"><button class="go" data-ml="publicar" style="margin:0;background:#FFE600;color:#2D3277">🤝 ' + (p ? 'Publicar de nuevo en MercadoLibre' : 'Publicar en MercadoLibre') + '</button>' +
      (p && p.url ? '<a href="' + esc(p.url) + '" target="_blank" rel="noopener" style="display:block;text-align:center;margin-top:8px;font-weight:800">Ver la publicación en MercadoLibre ↗</a>' : '') + '</div>';
  }

  // ---------- borrador ----------
  // prod = { clave, n, s, cat, d, pn, talles:[{z, q}], fotos: Promise<[dataURL]> }
  function publicar(prod) {
    estado().then((d) => {
      if (!d.listo) { alert('Muy pronto vas a poder publicar en MercadoLibre.'); return; }
      if (!d.on) { if (confirm('Primero conectá tu cuenta de MercadoLibre. ¿La conectamos ahora?')) conectar(); return; }
      borrador(prod, d);
    }, (e) => alert(e.message || 'No pude conectarme con MercadoLibre.'));
  }
  function borrador(prod, est) {
    css();
    let pct = 0; try { pct = Math.max(0, Math.min(100, +localStorage.getItem(PCT) || 0)); } catch (e) { /* */ }
    const B = {
      titulo: String(prod.n || '').slice(0, 60), cat: '', cats: null, ficha: null, vals: {}, guias: null, guia: '', fotos: [], usar: [], subidas: null, cargando: true,
      pct, precio: Math.round((+prod.pn || 0) * (1 + pct / 100)), cond: 'new', tipo: 'gold_special', desc: String(prod.d || ''), q: String(prod.n || ''),
      talles: (prod.talles || []).filter((t) => t.q > 0).map((t) => { const [z, color] = String(t.z || '').split(' · '); return { z: (z || '').trim(), color: (color || '').trim(), q: t.q, fila: '' }; }),
      stock: Math.max(1, Math.round(+prod.stock || 1)), err: null, ok: null, busy: false,
    };
    const o = document.createElement('div'); o.className = 'mlx';
    o.innerHTML = '<div class="mlb"></div>'; document.body.appendChild(o);
    const box = o.firstChild;
    const cerrar = () => o.remove();
    o.addEventListener('click', (e) => { if (e.target === o && !B.busy && confirm('¿Cerrar el borrador sin publicar?')) cerrar(); });
    prod.fotos.then((l) => { B.cargando = false; B.fotos = (l || []).filter(Boolean).slice(0, 8); B.usar = B.fotos.map(() => true); pinta(); }).catch(() => { B.cargando = false; B.fotos = []; pinta(); });
    const buscarCat = () => {
      B.cats = 'cargando'; pinta();
      X.fetch('/ml/categorias', { sid: X.sid(), q: B.q }).then((d) => { B.cats = d.l || []; if (B.cats.length === 1 || (B.cats[0] && !B.cat)) elegirCat(B.cats[0].id); else pinta(); })
        .catch((e) => { B.cats = []; B.err = [e.message]; pinta(); });
    };
    const elegirCat = (id) => {
      B.cat = id; B.ficha = 'cargando'; B.guias = null; B.guia = ''; pinta();
      X.fetch('/ml/ficha', { sid: X.sid(), cat: id }).then((f) => {
        B.ficha = f;
        f.campos.forEach((c) => { if (B.vals[c.id] != null) return;
          if (c.id === 'COLOR' && B.talles.length && !B.talles.some((t) => t.color)) B.vals.COLOR = '';
          if (c.id === 'GTIN' && /^\d{8,14}$/.test(String(prod.s || ''))) B.vals.GTIN = prod.s;
          if (c.id === 'MODEL') B.vals.MODEL = '';
        });
        pinta();
      }).catch((e) => { B.ficha = null; B.err = [e.message]; pinta(); });
    };
    const valDe = (c) => { const v = B.vals[c.id]; return v == null ? '' : v; };
    const buscarGuias = () => {
      const g = (B.ficha.campos || []).find((c) => c.id === 'GENDER'), gv = g && valDe(g), gn = g && gv ? ((g.vals.find((x) => x.id === gv) || {}).n || '') : '';
      B.guias = 'cargando'; pinta();
      X.fetch('/ml/guias', { sid: X.sid(), dom: B.ficha.dom || (B.cats && Array.isArray(B.cats) ? (B.cats.find((c) => c.id === B.cat) || {}).dom : ''), genero: gn, generoId: gv, marca: B.vals.BRAND || '' })
        .then((d) => { B.guias = d.l || []; if (B.guias.length === 1) elegirGuia(B.guias[0].id); else pinta(); })
        .catch((e) => { B.guias = []; B.err = [e.message]; pinta(); });
    };
    const elegirGuia = (id) => {
      B.guia = id; const g = (B.guias || []).find((x) => x.id === id);
      B.talles.forEach((t) => { const f = g && g.filas.find((r) => norm(r.z) === norm(t.z) || norm(r.z).startsWith(norm(t.z)) && norm(t.z)); t.fila = f ? f.id : ''; });
      pinta();
    };
    const campo = (c) => {
      const v = valDe(c), lab = '<label>' + esc(c.n) + (c.oblig ? ' *' : '') + '</label>';
      if (c.vals && c.vals.length && c.tipo !== 'string') return lab + '<select data-mlv="' + esc(c.id) + '"><option value="">Elegí…</option>' + c.vals.map((x) => '<option value="' + esc(x.id) + '"' + (x.id === v ? ' selected' : '') + '>' + esc(x.n) + '</option>').join('') + '</select>';
      if (c.tipo === 'boolean') return lab + '<select data-mlv="' + esc(c.id) + '"><option value="">Elegí…</option><option' + (v === 'Sí' ? ' selected' : '') + '>Sí</option><option' + (v === 'No' ? ' selected' : '') + '>No</option></select>';
      if (c.tipo === 'number_unit' && c.unidades.length) { const [num, un] = String(v).split(' '); return lab + '<div style="display:flex;gap:6px"><input data-mlv="' + esc(c.id) + '" data-mlu="n" type="number" inputmode="decimal" value="' + esc(num || '') + '" style="flex:1"><select data-mlv="' + esc(c.id) + '" data-mlu="u" style="width:110px">' + c.unidades.map((u) => '<option' + (u === un ? ' selected' : '') + '>' + esc(u) + '</option>').join('') + '</select></div>'; }
      const list = c.vals && c.vals.length ? ' list="mld_' + esc(c.id) + '"' : '';
      return lab + '<input data-mlv="' + esc(c.id) + '" value="' + esc(v) + '" maxlength="' + (c.max || 255) + '"' + list + ' autocomplete="off"' + (c.ayuda ? ' placeholder="' + esc(c.ayuda.slice(0, 60)) + '"' : '') + '>' +
        (list ? '<datalist id="mld_' + esc(c.id) + '">' + c.vals.slice(0, 200).map((x) => '<option value="' + esc(x.n) + '">').join('') + '</datalist>' : '');
    };
    function pinta() {
      const f = B.ficha && B.ficha !== 'cargando' ? B.ficha : null;
      let h = '<h3><i>🤝</i>Publicar en MercadoLibre</h3><div class="k" style="margin-top:4px">Cuenta: <b>' + esc(est.nick || '') + '</b>. Revisá el borrador y tocá Publicar.</div>';
      if (B.ok) {
        h += '<div class="mlok"><b style="font-size:18px">¡Publicado! 🎉</b><div style="margin-top:4px">' + (B.ok.length > 1 ? 'Se crearon ' + B.ok.length + ' publicaciones (una por talle, MercadoLibre las muestra juntas).' : 'Ya está en MercadoLibre.') + ' Puede tardar unos minutos en aparecer en las búsquedas.</div>' +
          B.ok.map((x) => (x.url ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">Ver ' + esc(x.id) + ' ↗</a>' : '<div>' + esc(x.id) + '</div>')).join('') + '</div>' +
          (B.err && B.err.length ? '<div class="mle"><b>Algunos talles no se publicaron:</b><ul style="margin:6px 0 0;padding-left:18px">' + B.err.map((m) => '<li>' + esc(m) + '</li>').join('') + '</ul></div>' : '') +
          '<div class="mlbar"><button class="go" data-mlx="cerrar" style="flex:1">Listo</button></div>';
        box.innerHTML = h; return;
      }
      if (B.err && B.err.length) h += '<div class="mle"><b>' + (B.errLocal ? 'Falta completar:' : 'MercadoLibre pide revisar esto antes de publicar (no se publicó nada):') + '</b><ul style="margin:6px 0 0;padding-left:18px">' + B.err.map((m) => '<li>' + esc(m) + '</li>').join('') + '</ul></div>';
      // fotos
      h += '<div class="mls"><b>Fotos</b>' + (!B.fotos.length ? '<div class="k">' + (B.cargando ? 'Cargando fotos…' : 'Este producto no tiene fotos. MercadoLibre pide al menos una: cargala en el producto y volvé.') + '</div>' :
        '<div class="mlf">' + B.fotos.map((u, i) => '<img src="' + esc(u) + '" alt="" data-mlfo="' + i + '" class="' + (B.usar[i] ? '' : 'off') + '" title="Tocá para sacarla o volver a ponerla">').join('') + '</div><div class="k" style="margin-top:4px">Tocá una foto para no usarla. MercadoLibre prefiere fondo blanco y buena luz.</div>') + '</div>';
      // título
      h += '<div class="mls"><b>Título</b><input id="ml_t" maxlength="60" value="' + esc(B.titulo) + '"><div class="k" style="margin-top:4px"><span id="ml_tc">' + B.titulo.length + '</span>/60 · Producto, marca, modelo y lo que lo distingue. Ej: Zapatillas Urbanas Hombre Negro Cuero</div></div>';
      // categoría
      h += '<div class="mls"><b>Categoría en MercadoLibre</b>';
      if (B.cats === null) h += '<button class="go alt" data-mlx="cats" style="margin:0">Buscar la categoría</button>';
      else if (B.cats === 'cargando') h += '<div class="k">Buscando…</div>';
      else h += (B.cats.length ? '<div class="mlc">' + B.cats.map((c) => '<button type="button" data-mlcat="' + esc(c.id) + '" class="' + (c.id === B.cat ? 'on' : '') + '">' + esc(c.n) + '<small>' + esc(c.domn || '') + '</small></button>').join('') + '</div>' : '<div class="k">No encontré una categoría. Probá con otras palabras.</div>') +
        '<div style="display:flex;gap:6px;margin-top:8px"><input id="ml_q" value="' + esc(B.q) + '" placeholder="Buscar otra: ej. zapatillas hombre"><button class="go alt" data-mlx="cats" style="margin:0;width:auto;padding:0 14px">Buscar</button></div>';
      if (f && f.ruta) h += '<div class="k" style="margin-top:6px">📂 ' + esc(f.ruta) + '</div>';
      h += '</div>';
      if (B.ficha === 'cargando') h += '<div class="mls k">Trayendo los datos que pide esta categoría…</div>';
      if (f) {
        // datos de la categoría
        const cs = f.campos.filter((c) => !(c.id === 'COLOR' && B.talles.some((t) => t.color)));
        if (cs.length) h += '<div class="mls"><b>Datos del producto</b><div class="k">Los que tienen * los pide MercadoLibre.</div>' + cs.map(campo).join('') + '</div>';
        // talles
        if (B.talles.length) {
          h += '<div class="mls"><b>Talles y cantidades</b><div class="k">Sale de tu stock. Podés publicar menos unidades de las que tenés.</div>';
          if (f.guia) {
            h += '<label>Guía de talles *</label>';
            if (B.guias === null) h += '<button class="go alt" data-mlx="guias" style="margin:0">Buscar guías de talles</button><div class="k" style="margin-top:4px">Completá antes la marca y el género.</div>';
            else if (B.guias === 'cargando') h += '<div class="k">Buscando…</div>';
            else if (!B.guias.length) h += '<div class="k">No hay guías para esa marca y género. Creá una en MercadoLibre (Publicaciones → Guías de talles) y volvé a buscar.</div><button class="go alt" data-mlx="guias" style="margin:6px 0 0">Buscar de nuevo</button>';
            else h += '<select id="ml_g"><option value="">Elegí…</option>' + B.guias.map((g) => '<option value="' + esc(g.id) + '"' + (g.id === B.guia ? ' selected' : '') + '>' + esc(g.n) + '</option>').join('') + '</select>';
          }
          const g = (B.guias && B.guias !== 'cargando' ? B.guias : []).find((x) => x.id === B.guia);
          h += '<table class="mlt" style="margin-top:10px"><tr><th>Talle</th><th>Color</th><th>Cant.</th>' + (g ? '<th>En la guía</th>' : '') + '</tr>' + B.talles.map((t, i) => '<tr><td><b>' + esc(t.z) + '</b></td><td><input data-mlt="color" data-i="' + i + '" value="' + esc(t.color) + '" placeholder="—"></td><td><input data-mlt="q" data-i="' + i + '" type="number" min="0" value="' + esc(t.q) + '" style="width:64px"></td>' +
            (g ? '<td><select data-mlt="fila" data-i="' + i + '"><option value="">Elegí…</option>' + g.filas.map((r) => '<option value="' + esc(r.id) + '"' + (r.id === t.fila ? ' selected' : '') + '>' + esc(r.z) + '</option>').join('') + '</select></td>' : '') + '</tr>').join('') + '</table></div>';
        } else h += '<div class="mls"><b>Cantidad</b><input id="ml_st" type="number" min="1" value="' + B.stock + '" style="max-width:140px"></div>';
        // precio
        h += '<div class="mls"><b>Precio</b><div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap"><div style="width:150px"><label style="margin-top:0">% más que en el local</label><input id="ml_pct" type="number" min="0" max="100" value="' + B.pct + '"></div><div style="flex:1;min-width:150px"><label style="margin-top:0">Precio en MercadoLibre</label><input id="ml_p" type="number" min="1" value="' + (B.precio || '') + '"></div></div>' +
          '<div class="k" style="margin-top:4px">En el local: ' + X.money(+prod.pn || 0) + '. MercadoLibre cobra un cargo por venta: muchos negocios suben un 10 a 20%.</div></div>';
        h += '<div class="mls"><b>Tipo de publicación</b><div class="mlseg">' + [['gold_special', 'Clásica', 'Cargo por venta más bajo'], ['gold_pro', 'Premium', 'Cuotas sin interés, más exposición'], ['free', 'Gratuita', 'Sin cargo, poca exposición']].map((x) => '<button type="button" data-mltp="' + x[0] + '" class="' + (B.tipo === x[0] ? 'on' : '') + '">' + x[1] + '<small>' + x[2] + '</small></button>').join('') + '</div>' +
          '<label>Condición</label><div class="mlseg">' + [['new', 'Nuevo'], ['used', 'Usado']].map((x) => '<button type="button" data-mlco="' + x[0] + '" class="' + (B.cond === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div></div>';
        h += '<div class="mls"><b>Descripción</b><textarea id="ml_d" maxlength="5000" placeholder="Material, medidas, cuidados, qué incluye…">' + esc(B.desc) + '</textarea><div class="k">Sin teléfonos, links ni datos de contacto: MercadoLibre no lo permite.</div></div>';
      }
      h += '<div class="mlbar"><button class="go alt" data-mlx="cerrar" style="flex:1">Cancelar</button><button class="go" data-mlx="pub" style="flex:1.6;background:#FFE600;color:#2D3277"' + (f && !B.busy ? '' : ' disabled') + '>' + (B.busy ? 'Publicando…' : 'Publicar') + '</button></div>';
      box.innerHTML = h;
    }
    function leer() {
      const v = (id) => { const e = box.querySelector('#' + id); return e ? e.value : null; };
      if (v('ml_t') != null) B.titulo = v('ml_t').trim();
      if (v('ml_q') != null) B.q = v('ml_q').trim();
      if (v('ml_d') != null) B.desc = v('ml_d');
      if (v('ml_st') != null) B.stock = Math.max(1, Math.round(+v('ml_st') || 1));
      if (v('ml_p') != null) B.precio = Math.round(+v('ml_p') || 0);
    }
    box.addEventListener('input', (e) => {
      const t = e.target;
      if (t.id === 'ml_t') { const c = box.querySelector('#ml_tc'); if (c) c.textContent = t.value.length; B.titulo = t.value; return; }
      if (t.id === 'ml_pct') { B.pct = Math.max(0, Math.min(100, +t.value || 0)); try { localStorage.setItem(PCT, String(B.pct)); } catch (x) { /* */ } B.precio = Math.round((+prod.pn || 0) * (1 + B.pct / 100)); const p = box.querySelector('#ml_p'); if (p) p.value = B.precio || ''; return; }
      if (t.dataset.mlv) { if (t.dataset.mlu) { const id = t.dataset.mlv, n = box.querySelector('[data-mlv="' + id + '"][data-mlu="n"]').value, u = box.querySelector('[data-mlv="' + id + '"][data-mlu="u"]').value; B.vals[id] = n ? n + ' ' + u : ''; } else B.vals[t.dataset.mlv] = t.value; return; }
      if (t.dataset.mlt) { const r = B.talles[+t.dataset.i]; if (r) r[t.dataset.mlt] = t.dataset.mlt === 'q' ? Math.max(0, Math.round(+t.value || 0)) : t.value; }
    });
    box.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'ml_g') { leer(); elegirGuia(t.value); return; }
      if (t.dataset.mlv && t.tagName === 'SELECT' && !t.dataset.mlu) { B.vals[t.dataset.mlv] = t.value; if (['GENDER', 'BRAND'].includes(t.dataset.mlv) && B.guias) { B.guias = null; B.guia = ''; leer(); pinta(); } }
    });
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button,img'); if (!b) return;
      if (b.dataset.mlfo != null) { const i = +b.dataset.mlfo; B.usar[i] = !B.usar[i]; b.classList.toggle('off', !B.usar[i]); return; }
      if (b.dataset.mlcat) { leer(); elegirCat(b.dataset.mlcat); return; }
      if (b.dataset.mltp) { leer(); B.tipo = b.dataset.mltp; pinta(); return; }
      if (b.dataset.mlco) { leer(); B.cond = b.dataset.mlco; pinta(); return; }
      const a = b.dataset.mlx; if (!a) return;
      if (a === 'cerrar') { if (B.ok || confirm('¿Cerrar el borrador sin publicar?')) cerrar(); return; }
      if (a === 'cats') { leer(); if (!B.q) B.q = B.titulo; buscarCat(); return; }
      if (a === 'guias') { leer(); buscarGuias(); return; }
      if (a === 'pub') { leer(); enviar(); }
    });
    function enviar() {
      const f = B.ficha; if (!f || B.busy) return;
      const falta = [];
      if (!B.titulo) falta.push('Escribí el título.');
      if (!(B.precio > 0)) falta.push('Poné el precio.');
      const fotos = B.subidas || B.fotos.filter((u, i) => B.usar[i]);
      if (!fotos.length) falta.push('Elegí al menos una foto.');
      f.campos.forEach((c) => { if (c.oblig && !String(valDe(c)).trim()) falta.push('Completá: ' + c.n + '.'); });
      if (B.talles.length) {
        if (!B.talles.some((t) => t.q > 0)) falta.push('Poné la cantidad de al menos un talle.');
        if (f.guia && !B.guia) falta.push('Elegí la guía de talles.');
        if (f.guia && B.guia && B.talles.some((t) => t.q > 0 && !t.fila)) falta.push('Elegí a qué talle de la guía corresponde cada talle.');
      }
      if (falta.length) { B.err = falta; B.errLocal = true; pinta(); box.scrollIntoView({ block: 'start' }); o.scrollTop = 0; return; }
      const attrs = f.campos.map((c) => { const v = String(valDe(c)).trim(); if (!v) return null; return c.vals && c.vals.length && c.tipo !== 'string' ? { id: c.id, value_id: v } : { id: c.id, value_name: v }; }).filter(Boolean);
      if (f.sinCodigo && !attrs.some((a) => a.id === 'GTIN')) attrs.push({ id: 'EMPTY_GTIN_REASON', value_id: String(f.sinCodigo.id) });
      const item = { clave: prod.clave, titulo: B.titulo, cat: B.cat, precio: B.precio, cond: B.cond, tipo: B.tipo, desc: B.desc, attrs, sku: prod.s || '', guia: f.guia ? B.guia : '',
        talles: B.talles.map((t) => ({ z: t.z, color: t.color, q: t.q, fila: t.fila })), stock: B.stock, fotos };
      B.busy = true; B.err = null; B.errLocal = false; pinta();
      X.fetch('/ml/publicar', { sid: X.sid(), item }).then((r) => {
        B.busy = false;
        if (r.fotos && r.fotos.length) B.subidas = r.fotos;
        if (r.ok) { B.ok = r.hechas; B.err = r.errores || []; estado(true).then(() => X.alCambiar()).catch(() => {}); }
        else B.err = r.errores && r.errores.length ? r.errores : ['MercadoLibre no aceptó la publicación. Revisá los datos y probá de nuevo.'];
        pinta(); o.scrollTop = 0;
      }).catch((e) => { B.busy = false; B.err = [e.message || 'No se pudo publicar. Revisá internet y probá de nuevo.']; pinta(); o.scrollTop = 0; });
    }
    pinta(); buscarCat();
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-ml]'); if (!b) return;
    if (b.dataset.ml === 'conectar') conectar(b);
    else if (b.dataset.ml === 'desconectar') desconectar();
  });
  return { card, botonProducto, publicar, vuelta, estado };
}
