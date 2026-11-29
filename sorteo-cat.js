// Sorteo (semanal, mensual o de una sola vez) en el catálogo: premio, cuándo se sortea, cómo se ganan números, "tus números" y los ganadores con sus fotos.
import { doc, getDoc, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { cfgSorteo, semBase, cuandoTxt, reglaTxt, basesPorDefecto, tituloSorteo, periodoTxt } from './sorteo.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let cssOk = false;
function css() {
  if (cssOk) return; cssOk = true;
  const st = document.createElement('style');
  st.textContent = '.sct{max-width:var(--mw);margin:0 auto;padding:18px 16px 0}' +
    '.sct .sc{background:#0B1A4F;color:#FFF6E9;border-radius:var(--r,22px);padding:18px;overflow:hidden}' +
    '.sct .st{display:flex;gap:14px;align-items:center}.sct .sf{width:84px;height:84px;border-radius:18px;object-fit:cover;flex:none;background:#102468}' +
    '.sct .sk{font-size:12.5px;font-weight:800;letter-spacing:2px;color:#FFD6AA}.sct .sp{font-size:20px;font-weight:900;line-height:1.15;margin-top:3px}.sct .sw{font-size:14.5px;color:#C9CFEA;margin-top:4px}' +
    '.sct .sr{margin-top:12px;font-size:14.5px;color:#E4E7F5}.sct .sn{margin-top:12px;background:#102468;border-radius:16px;padding:12px 14px}' +
    '.sct .sn small{display:block;font-size:12.5px;font-weight:800;color:#C9CFEA}.sct .sn div{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.sct .sn b{background:#FFD6AA;color:#102468;border-radius:10px;padding:5px 10px;font-size:19px;font-weight:900;letter-spacing:1px;font-variant-numeric:tabular-nums}' +
    '.sct .sb{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}.sct .sb a,.sct .sb button{flex:1;min-width:140px;border:0;border-radius:14px;padding:13px 12px;font:inherit;font-weight:800;font-size:15px;text-align:center;text-decoration:none;cursor:pointer}' +
    '.sct .s1{background:#FFD6AA;color:#102468}.sct .s2{background:rgba(255,246,233,.12);color:#FFF6E9}' +
    '.sct .sg{margin-top:16px}.sct .sg h3{font-size:16px;margin:0 0 8px}.sct .sgr{display:flex;gap:10px;overflow-x:auto;scrollbar-width:none;padding-bottom:4px}.sct .sgr::-webkit-scrollbar{display:none}' +
    '.sct .sgc{flex:none;width:128px;background:var(--soft,#f1f1ef);border-radius:16px;overflow:hidden;color:var(--ink)}.sct .sgc .im{height:96px;background:#E8EAF2;display:flex;align-items:center;justify-content:center;font-size:30px}.sct .sgc img{width:100%;height:100%;object-fit:cover}' +
    '.sct .sgc div:last-child{padding:8px 10px;font-size:12.5px;line-height:1.3}.sct .sgc b{display:block;font-size:14px}' +
    '.scb{position:fixed;inset:0;z-index:80;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center}.scb>div{background:#fff;color:#16171c;border-radius:24px 24px 0 0;max-width:560px;width:100%;max-height:85vh;overflow:auto;padding:20px 18px 28px}' +
    '.scb h3{margin:0 0 10px;font-size:19px}.scb p{white-space:pre-line;margin:0;font-size:15px;line-height:1.45;color:#3F4255}.scb button{margin-top:16px;width:100%;border:0;border-radius:14px;background:#16171c;color:#fff;font:inherit;font-weight:800;padding:14px;cursor:pointer}' +
    '@media(min-width:1100px){.scb{align-items:center}.scb>div{border-radius:24px}}' +
    '.scv{display:flex;align-items:center;gap:10px;background:#B91C1C;color:#fff;border-radius:16px;padding:12px 14px;margin-bottom:12px;text-decoration:none;font-weight:800}.scv i{width:10px;height:10px;border-radius:50%;background:#fff;flex:none;animation:scvL 1.4s infinite}.scv span{flex:1}.scv small{display:block;font-weight:600;opacity:.9}' +
    '.scvp{position:fixed;left:14px;bottom:86px;z-index:40;display:flex;align-items:center;gap:8px;background:#B91C1C;color:#fff;border-radius:99px;padding:10px 16px;font-weight:900;font-size:14px;text-decoration:none;box-shadow:0 8px 24px rgba(0,0,0,.3)}.scvp i{width:9px;height:9px;border-radius:50%;background:#fff;animation:scvL 1.4s infinite}' +
    '@keyframes scvL{50%{opacity:.25}}@media(prefers-reduced-motion:reduce){.scv i,.scvp i{animation:none}}';
  document.head.appendChild(st);
}
const fechaCorta = (sem) => { const p = String(sem || '').split('-'); return p.length === 3 ? (+p[2]) + '/' + (+p[1]) : ''; };

// o: { db, sid, el (contenedor), tienda, pagos (URL del servidor), clienteUrl }
export function sorteoCatalogo(o) {
  css();
  getDoc(doc(o.db, 'stores', o.sid, 'public', 'sorteo')).then((sn) => {
    if (!sn.exists()) return;
    const c = cfgSorteo(sn.data()); if (!c.on || !c.premio) return;
    const sem = semBase(c, Date.now());
    // En vivo: mientras el local está sorteando se ve un aviso arriba de la tarjeta y una pastilla fija.
    const vivoUrl = (o.vivoUrl || '/vivo.html') + '?s=' + encodeURIComponent(o.sid);
    onSnapshot(doc(o.db, 'stores', o.sid, 'public', 'vivo'), (vs) => {
      const V = vs.exists() ? vs.data() : null, ahora = Date.now();
      const vivo = V && V.at && (V.fin ? ahora - V.at < 2 * 3600000 : ahora - V.at < 6 * 3600000);
      let b = o.el.querySelector('.scv'), pill = document.getElementById('scvp');
      if (!vivo) { if (b) b.remove(); if (pill) pill.remove(); return; }
      const txt = V.fin ? '🏆 Terminó el sorteo · mirá los ganadores' : 'EN VIVO · Estamos sorteando';
      if (!b) { b = document.createElement('a'); b.className = 'scv'; b.href = vivoUrl; o.el.insertBefore(b, o.el.firstChild); }
      const np = (V.premios || []).length;
      b.innerHTML = (V.fin ? '' : '<i></i>') + '<span>' + esc(txt) + '<small>' + esc((np > 1 ? np + ' premios' : ((V.premios || [])[0] || {}).n || '') + (V.fin ? '' : ' · Tocá para mirarlo')) + '</small></span>›';
      if (!V.fin) { if (!pill) { pill = document.createElement('a'); pill.id = 'scvp'; pill.className = 'scvp'; pill.href = vivoUrl; document.body.appendChild(pill); } pill.innerHTML = '<i></i>EN VIVO · Sorteo'; }
      else if (pill) pill.remove();
      o.el.hidden = false; o.el.className = 'sct';
    }, () => {});
    if (!sem) return; // el de una sola vez ya pasó (el aviso del vivo igual se muestra)
    const gratis = c.gratis ? o.clienteUrl + '?s=' + encodeURIComponent(o.sid) + '&g=1' : '';
    const gan = c.gan.filter((g) => g && g.num);
    o.el.className = 'sct'; o.el.hidden = false;
    const vb = o.el.querySelector('.scv');
    o.el.innerHTML = '<div class="sc"><div class="st">' + (c.foto ? '<img class="sf" alt="" src="' + esc(c.foto) + '">' : '') +
      '<div><div class="sk">🍀 ' + esc(tituloSorteo(c).toUpperCase()) + '</div><div class="sp">' + esc(c.premios.length > 1 ? c.premios.length + ' premios' : c.premio) + '</div>' + (c.premios.length > 1 ? '<div class="sw">Premio mayor: <b>' + esc(c.premio) + '</b></div>' : '') + '<div class="sw">Se sortea ' + esc(cuandoTxt(c, sem)) + '</div></div></div>' +
      '<div class="sr">' + esc(reglaTxt(c)) + ' Escaneá el QR que te muestran al pagar.</div><div id="scn"></div>' +
      '<div class="sb">' + (gratis ? '<a class="s1" href="' + esc(gratis) + '">Pedí tu número gratis</a>' : '') + '<button type="button" class="s2" id="scbb">Ver las bases</button></div></div>' +
      (gan.length ? '<div class="sg"><h3>🏅 Ganadores</h3><div class="sgr">' + gan.slice(0, 8).map((g) => '<div class="sgc"><div class="im">' + (g.foto ? '<img alt="" src="' + esc(g.foto) + '">' : '🎉') + '</div><div><b>' + esc(g.n || 'Cliente') + '</b>' + (g.p ? esc(g.p) + '<br>' : '') + 'N° ' + esc(String(g.num).padStart(4, '0')) + ' · ' + esc(fechaCorta(g.sem)) + '</div></div>').join('') + '</div></div>' : '');
    if (vb) o.el.insertBefore(vb, o.el.firstChild);
    o.el.querySelector('#scbb').onclick = () => {
      const b = document.createElement('div'); b.className = 'scb';
      b.innerHTML = '<div><h3>Bases del sorteo</h3><p>' + esc(c.bases || basesPorDefecto(c, o.tienda)) + '</p><button type="button">Cerrar</button></div>';
      b.onclick = (e) => { if (e.target === b || e.target.tagName === 'BUTTON') b.remove(); };
      document.body.appendChild(b);
    };
    if (location.hash === '#sorteo') setTimeout(() => o.el.scrollIntoView({ block: 'start' }), 300);
    // Tus números para el sorteo en juego (si ya sumaste compras desde este celu).
    let yo = null; try { yo = JSON.parse(localStorage.getItem('pk_cli_' + o.sid) || 'null'); } catch (e) { /* */ }
    if (!yo || !yo.tel || !o.pagos) return;
    fetch(o.pagos + '/cli/nums', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ s: o.sid, t: yo.tel }) }).then((r) => r.json()).then((d) => {
      const box = o.el.querySelector('#scn'); if (!box) return;
      const l = (d && d.nums) || [];
      box.innerHTML = '<div class="sn"><small>' + (l.length ? esc(yo.n || 'Vos') + ', tus números para ' + periodoTxt(c) : esc(yo.n || 'Vos') + ', todavía no tenés números para ' + periodoTxt(c)) + '</small>' +
        (l.length ? '<div>' + l.slice(0, 30).map((x) => '<b>' + esc(x) + '</b>').join('') + (l.length > 30 ? '<b>+' + (l.length - 30) + '</b>' : '') + '</div>' : '') + '</div>';
    }).catch(() => {});
  }).catch(() => {});
}
