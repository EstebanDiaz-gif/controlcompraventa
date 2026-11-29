// Pantalla del sorteo EN VIVO. La misma pantalla se ve en la tele del local, en el celu del dueño (que la maneja)
// y en el celu de los clientes (vivo.html, desde el catálogo). Lo que se muestra viene de stores/{sid}/public/vivo:
// { sem, at, tienda, titulo, cuando, premios: [{ id, n }], idx (premio que se sortea), estado, num, nom, res: [{ p, num, nom, st }], max, quedan, pres, fin }
//   estado: 'listo' (esperando) · 'gira' (sorteando) · 'salio' (salió un número; si tiene que estar presente, se espera) · 'ok' · 'aus' · 'fin'
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const f4 = (n) => String(n).padStart(4, '0');
let cssOk = false;
function css() {
  if (cssOk) return; cssOk = true;
  const st = document.createElement('style');
  st.textContent = `
.sv{position:fixed;inset:0;z-index:90;background:#0B1A4F;color:#FFF6E9;overflow:auto;font-family:inherit;-webkit-font-smoothing:antialiased}
.sv *{box-sizing:border-box}
.sv-top{display:flex;align-items:center;gap:12px;padding:14px 18px;flex-wrap:wrap}
.sv-tt{flex:1;min-width:0}
@media(max-width:699px){.sv-top{padding:12px 14px}.sv-tt{order:2;flex-basis:100%}.sv-live{margin-right:auto}.sv-btn[data-sv=full]{display:none}}.sv-tt b{display:block;font-size:17px}.sv-tt span{display:block;font-size:13.5px;color:#C9CFEA}
.sv-live{display:inline-flex;align-items:center;gap:7px;padding:7px 13px;border-radius:99px;border:1px solid rgba(248,113,113,.5);background:rgba(239,68,68,.16);color:#FCA5A5;font-size:12.5px;font-weight:800;letter-spacing:.16em}
.sv-live.fin{border-color:rgba(255,246,233,.25);background:rgba(255,246,233,.08);color:#C9CFEA}
.sv-dot{width:9px;height:9px;border-radius:50%;background:#EF4444;animation:svLat 1.6s infinite}
@keyframes svLat{0%{box-shadow:0 0 0 0 rgba(239,68,68,.7)}70%{box-shadow:0 0 0 10px rgba(239,68,68,0)}100%{box-shadow:0 0 0 0 rgba(239,68,68,0)}}
.sv-btn{border:1px solid rgba(255,246,233,.3);background:rgba(255,246,233,.08);color:#FFF6E9;font:inherit;font-weight:700;font-size:14px;padding:9px 14px;border-radius:12px;cursor:pointer}
.sv-x{width:44px;height:44px;border-radius:50%;padding:0;font-size:24px}
.sv-g{display:grid;grid-template-columns:1fr;gap:16px;padding:4px 16px 24px;max-width:1400px;margin:0 auto}
@media(min-width:1000px){.sv-g{grid-template-columns:minmax(0,1fr) 380px;align-items:start;padding:8px 28px 28px}}
.sv-main{text-align:center;display:flex;flex-direction:column;align-items:center;gap:14px;padding:8px 0}
.sv-pk{font-size:14px;font-weight:800;letter-spacing:3px;color:#FFD6AA}.sv-pk.my{color:#FDE68A;font-size:16px}
.sv-pn{font-size:clamp(26px,4.6vw,54px);font-weight:900;line-height:1.08;max-width:900px}
.sv-im{width:clamp(110px,16vw,190px);height:clamp(110px,16vw,190px);border-radius:24px;object-fit:cover;background:#102468}
.sv-box{background:#102468;border:3px solid rgba(255,246,233,.2);border-radius:34px;padding:22px 34px;min-width:min(560px,92vw)}
.sv-box.ok{border-color:#FFD6AA}.sv-box.aus{border-color:rgba(248,113,113,.6)}
.sv-bl{font-size:15px;font-weight:800;letter-spacing:2px;color:#C9CFEA}
.sv-n{font-size:clamp(84px,14vw,178px);font-weight:900;letter-spacing:8px;line-height:1;font-variant-numeric:tabular-nums}
.sv-box.ok .sv-n{color:#FFD6AA}.sv-box.aus .sv-n{color:#FCA5A5;text-decoration:line-through;text-decoration-thickness:6px}
.sv-who{font-size:clamp(24px,3.4vw,38px);font-weight:900}
.sv-sub{font-size:15px;color:#C9CFEA;max-width:620px}
.sv-ctl{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
.sv-go{border:0;border-radius:18px;background:#FFD6AA;color:#102468;font:inherit;font-size:22px;font-weight:900;padding:18px 40px;cursor:pointer}
.sv-si{background:#16A34A;color:#fff}.sv-no{background:#EF4444;color:#fff}.sv-wa{background:#25D366;color:#0B3B1E;text-decoration:none;font-size:18px;padding:15px 24px}
.sv-side{background:#102468;border-radius:24px;padding:16px}
.sv-side h3{margin:0 0 10px;font-size:16px}
.sv-p{display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-top:1px solid rgba(255,246,233,.1)}
.sv-p:first-of-type{border-top:0}
.sv-p .i{flex:none;width:28px;height:28px;border-radius:50%;background:rgba(255,246,233,.1);display:flex;align-items:center;justify-content:center;font-weight:900;font-size:13px}
.sv-p.cur .i{background:#FFD6AA;color:#102468}.sv-p.hecho .i{background:#16A34A;color:#fff}
.sv-p .t{flex:1;min-width:0}.sv-p .t b{display:block;font-size:14.5px}.sv-p .t span{display:block;font-size:13px;color:#C9CFEA}
.sv-p .t s{color:#FCA5A5;font-size:12.5px;margin-right:6px}
.sv-p .w{font-weight:900;color:#FFD6AA;white-space:nowrap;font-variant-numeric:tabular-nums}
.sv-p .wa{color:#4ADE80;text-decoration:none;font-size:18px;margin-left:4px}
.sv-mio{background:#FFD6AA;color:#102468;border-radius:20px;padding:14px 18px;font-weight:900;font-size:20px;max-width:620px}
.sv-mis{font-size:14px;color:#C9CFEA}.sv-mis b{color:#FFF6E9;font-variant-numeric:tabular-nums}
.sv-aus{margin-top:12px;font-size:13.5px}.sv-aus button{margin:6px 6px 0 0;font-size:13px;padding:7px 10px}
@media(prefers-reduced-motion:reduce){.sv-dot{animation:none}}`;
  document.head.appendChild(st);
}
const nomCorto = (n) => { const p = String(n || '').trim().split(/\s+/); return p[0] ? p[0] + (p[1] ? ' ' + p[1][0].toUpperCase() + '.' : '') : 'Cliente'; };
export { nomCorto };

// el: contenedor (se le pone la clase .sv). V: datos del vivo. o: { fotos {id: url}, foto (del premio mayor), mios [números del que mira],
//   control (html con los botones del dueño), lado (html extra para el panel), cerrar (fn), girarCon [números para la animación] }
export function pintarVivo(el, V, o) {
  css(); o = o || {};
  el.classList.add('sv');
  const P = V.premios || [], n = P.length, idx = Math.min(V.idx || 0, Math.max(0, n - 1)), pr = P[idx] || {}, mayor = n > 1 && idx === n - 1;
  const foto = (o.fotos && o.fotos[pr.id]) || (idx === n - 1 ? o.foto : '');
  const fin = V.estado === 'fin', mios = o.mios || [];
  let caja = '', abajo = '';
  if (fin) {
    const g = (V.res || []).filter((r) => r.st === 'ok'), last = g.find((r) => r.p === n - 1) || g[g.length - 1];
    caja = last ? '<div class="sv-box ok"><div class="sv-bl">' + (n > 1 ? 'PREMIO MAYOR' : 'NÚMERO GANADOR') + '</div><div class="sv-n">' + f4(last.num) + '</div></div><div class="sv-who">¡Ganó ' + esc(last.nom) + '!</div>' : '';
    abajo = '<div class="sv-sub">El sorteo terminó. ¡Gracias por participar!</div>';
  } else if (V.estado === 'gira') {
    caja = '<div class="sv-box"><div class="sv-bl">SORTEANDO…</div><div class="sv-n" data-gira="1">····</div></div>';
  } else if (V.estado === 'salio' || V.estado === 'ok' || V.estado === 'aus') {
    const cl = V.estado === 'ok' ? ' ok' : V.estado === 'aus' ? ' aus' : '';
    caja = '<div class="sv-box' + cl + '"><div class="sv-bl">' + (V.estado === 'aus' ? 'NO ESTABA' : 'SALIÓ EL NÚMERO') + '</div><div class="sv-n">' + f4(V.num) + '</div></div>' +
      '<div class="sv-who">' + (V.estado === 'ok' ? '¡Ganó ' + esc(V.nom) + '!' : V.estado === 'aus' ? esc(V.nom) + ' no está' : esc(V.nom)) + '</div>' +
      (V.estado === 'salio' && V.pres ? '<div class="sv-sub">¿Está en el local? Si no está, se vuelve a sortear este premio.</div>' : '') +
      (V.estado === 'aus' ? '<div class="sv-sub">Se vuelve a sortear el mismo premio.</div>' : '');
  } else {
    caja = '<div class="sv-box"><div class="sv-bl">' + (mayor ? 'PREMIO MAYOR' : 'PRÓXIMO NÚMERO') + '</div><div class="sv-n">????</div></div>';
  }
  if (!fin && V.quedan != null) abajo += '<div class="sv-sub">' + V.quedan + (V.quedan === 1 ? ' número' : ' números') + ' en el bolillero</div>';
  if (mios.length && (V.estado === 'salio' || V.estado === 'ok') && mios.indexOf(f4(V.num)) >= 0) caja += '<div class="sv-mio">🎉 ¡Salió tu número ' + f4(V.num) + '!' + (V.estado === 'salio' && V.pres ? ' Acercate al mostrador.' : '') + '</div>';
  const salio = {}; (V.res || []).forEach((r) => { (salio[r.p] = salio[r.p] || []).push(r); });
  const lista = P.map((x, i) => {
    const rs = salio[i] || [], g = rs.find((r) => r.st === 'ok'), malos = rs.filter((r) => r.st === 'aus' || r.st === 'anul');
    const cls = g ? ' hecho' : i === idx && !fin ? ' cur' : '';
    return '<div class="sv-p' + cls + '"><span class="i">' + (i === n - 1 && n > 1 ? '🏆' : i + 1) + '</span><div class="t"><b>' + esc(x.n) + '</b>' +
      (g ? '<span>' + esc(g.nom) + (o.wa && o.wa(g) ? ' <a class="wa" href="' + o.wa(g) + '" target="_blank" rel="noopener" title="Avisarle por WhatsApp">💬</a>' : '') + '</span>' : i === idx && !fin ? '<span>Se está sorteando</span>' : '') +
      (malos.length ? '<span>' + malos.map((r) => '<s>' + f4(r.num) + '</s>').join('') + 'no estaba' + (malos.length > 1 ? 'n' : '') + '</span>' : '') + '</div>' +
      (g ? '<span class="w">' + f4(g.num) + '</span>' : '') + '</div>';
  }).join('');
  el.innerHTML = '<div class="sv-top"><div class="sv-tt"><b>' + esc(V.tienda || '') + ' · ' + esc(V.titulo || 'Sorteo') + '</b><span>' + esc(V.cuando ? 'Sorteo ' + V.cuando : '') + '</span></div>' +
    '<span class="sv-live' + (fin ? ' fin' : '') + '">' + (fin ? 'TERMINÓ' : '<i class="sv-dot"></i>EN VIVO') + '</span>' +
    (document.fullscreenEnabled ? '<button type="button" class="sv-btn" data-sv="full">' + (document.fullscreenElement ? 'Salir de pantalla completa' : '⛶ Pantalla completa') + '</button>' : '') +
    (o.cerrar ? '<button type="button" class="sv-btn sv-x" data-sv="x" aria-label="Cerrar">×</button>' : '') + '</div>' +
    '<div class="sv-g"><div class="sv-main">' + (fin ? '' : '<div class="sv-pk' + (mayor ? ' my' : '') + '">' + (mayor ? '🏆 PREMIO MAYOR' : n > 1 ? 'PREMIO ' + (idx + 1) + ' DE ' + n : 'SE SORTEA') + '</div>' +
      (foto ? '<img class="sv-im" alt="" src="' + esc(foto) + '">' : '') + '<div class="sv-pn">' + esc(pr.n || '') + '</div>') +
    caja + (o.control || '') + abajo +
    (mios.length ? '<div class="sv-mis">Tus números: <b>' + mios.slice(0, 20).join(' · ') + (mios.length > 20 ? ' …' : '') + '</b></div>' : '') + '</div>' +
    '<aside class="sv-side"><h3>' + (n > 1 ? 'Premios' : 'Resultado') + '</h3>' + lista + (o.lado || '') + '</aside></div>';
  el.querySelectorAll('[data-sv]').forEach((b) => {
    b.onclick = () => {
      if (b.dataset.sv === 'x' && o.cerrar) o.cerrar();
      if (b.dataset.sv === 'full') { try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch (e) { /* */ } setTimeout(() => pintarVivo(el, V, o), 300); }
    };
  });
  // Animación mientras se sortea: números al azar del bolillero (o entre 1 y el último).
  clearInterval(el._gira);
  const g = el.querySelector('[data-gira]');
  if (g) {
    const L = o.girarCon && o.girarCon.length ? o.girarCon : null, mx = Math.max(1, V.max || 1);
    el._gira = setInterval(() => { if (!g.isConnected) { clearInterval(el._gira); return; } g.textContent = f4(L ? L[Math.floor(Math.random() * L.length)].num : 1 + Math.floor(Math.random() * mx)); }, 70);
  }
}
