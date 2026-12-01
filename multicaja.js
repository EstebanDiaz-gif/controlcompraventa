// Varias cajas a la vez (distribuidoras, súper con 2–9 puestos de cobro).
// La cantidad de cajas del local está en cfg/servicios.ncj (1 = como siempre, una sola caja).
// Cada equipo (celu, tablet, compu) recuerda qué caja es en localStorage: pk_ncj_{sid}.
// Cada caja abierta guarda su número en `nc` (las viejas, sin nc, cuentan como la caja 1).

export const MAX_CAJAS = 9;

export function cantidad(cs) {
  const n = Math.round(+((cs && cs.ncj) || 1));
  return n >= 1 && n <= MAX_CAJAS ? n : 1;
}

const clave = (sid) => 'pk_ncj_' + sid;

// Qué caja es este equipo (0 si todavía no eligió o eligió una que ya no existe).
export function miCaja(sid, total) {
  if (total <= 1) return 1;
  let n = 0;
  try { n = Math.round(+localStorage.getItem(clave(sid)) || 0); } catch (e) { n = 0; }
  return n >= 1 && n <= total ? n : 0;
}

export function elegirCaja(sid, n) {
  try { if (n) localStorage.setItem(clave(sid), String(n)); else localStorage.removeItem(clave(sid)); } catch (e) { /* nada */ }
}

export const numero = (c) => (c && c.nc) || 1;

// De las cajas abiertas, la de este equipo. Con una sola caja, la primera que se abrió (como antes).
export function deEsteEquipo(abiertas, total, n) {
  const l = (abiertas || []).slice().sort((a, b) => (a.ab || 0) - (b.ab || 0));
  if (total <= 1) return l[0] || null;
  if (!n) return null;
  return l.find((c) => numero(c) === n) || null;
}

// Para comparar al abrir: el último cierre de ESTA caja.
export function ultimoDe(cerradas, total, n) {
  let u = null;
  (cerradas || []).forEach((c) => {
    if (c.st !== 'closed') return;
    if (total > 1 && numero(c) !== n) return;
    if (!u || (c.ci || 0) > (u.ci || 0)) u = c;
  });
  return u;
}

export const nombre = (c, total) => (total > 1 ? 'Caja ' + numero(c) : '');

// Botones para que el equipo elija qué caja es. attr: el data-* que escucha cada módulo.
export function selectorHtml(total, abiertas, attr) {
  let h = '';
  for (let i = 1; i <= total; i++) {
    const c = (abiertas || []).find((x) => numero(x) === i);
    h += '<button type="button" class="mcj' + (c ? ' ab' : '') + '" ' + attr + '="' + i + '"><b>Caja ' + i + '</b><small>' + (c ? 'abierta · ' + esc(c.bn || '') : 'cerrada') + '</small></button>';
  }
  return '<div class="mcjs">' + h + '</div>';
}

export const CSS = '.mcjs{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin-top:10px}' +
  '.mcj{border:1.5px solid var(--line);background:var(--card,#fff);border-radius:14px;padding:10px 12px;text-align:left;cursor:pointer;font:inherit;color:inherit}' +
  '.mcj b{display:block;font-size:16px}.mcj small{display:block;color:var(--mut);font-size:12px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
  '.mcj.ab{border-color:#1a8f4c}.mcj.ab small{color:#1a8f4c}.mcj:hover{border-color:var(--ink)}' +
  '.mcjn{display:inline-block;background:var(--ink);color:var(--bg,#fff);border-radius:8px;padding:1px 8px;font-size:13px;margin-right:6px;vertical-align:1px}';

let cssPuesto = false;
export function ponerCss() {
  if (cssPuesto || typeof document === 'undefined') return;
  cssPuesto = true;
  const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
}

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])); }
