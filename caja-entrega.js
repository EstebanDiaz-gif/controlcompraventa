// Al cerrar la caja: ¿la plata queda para el próximo turno o se entrega a administración?
// Configuración del local en cfg/servicios: cjf = 'queda' (por defecto) | 'entrega', cjcb = cambio que queda (pesos).
// En el cierre se guarda: deja (lo que queda en la caja y recibe el próximo turno), ent (lo entregado), entA (a quién).

const n0 = (v) => Math.max(0, Math.round(+v || 0));

export function cfgEntrega(cs) {
  return { modo: cs && cs.cjf === 'entrega' ? 'entrega' : 'queda', cambio: n0(cs && cs.cjcb) };
}

// cnt: lo que contó. Si entrega, queda el cambio (nunca más de lo que hay) y el resto se entrega.
export function calcEntrega(cnt, modo, cambio) {
  const c = n0(cnt);
  if (modo !== 'entrega') return { deja: c, ent: 0 };
  const deja = Math.min(c, n0(cambio));
  return { deja, ent: c - deja };
}

// Bloque del diálogo de cierre.
export function entregaHtml(cfg, esc) {
  const on = cfg.modo === 'entrega';
  return '<label>¿Qué pasa con la plata?</label><div class="seg" style="margin-top:6px"><button type="button" class="pay' + (on ? '' : ' on') + '" data-ce="queda">Queda en la caja</button><button type="button" class="pay' + (on ? ' on' : '') + '" data-ce="entrega">La entrego</button></div>' +
    '<div id="cebox"' + (on ? '' : ' hidden') + '><label>Cambio que dejás para el próximo turno</label><input id="cecb" type="number" inputmode="decimal" min="0" placeholder="0" value="' + (cfg.cambio || '') + '">' +
    '<label>¿A quién se la entregás? (opcional)</label><input id="cea" maxlength="40" autocomplete="off" placeholder="Ej: Administración"></div>' +
    '<div id="cers" class="k" style="margin-top:8px"></div>';
}

// Conecta el bloque. cntIn: el input de lo contado. Devuelve una función que da { deja, ent, entA }.
export function entregaWire(o, cfg, cntIn, money, esc) {
  let modo = cfg.modo;
  const box = o.querySelector('#cebox'), cb = o.querySelector('#cecb'), a = o.querySelector('#cea'), rs = o.querySelector('#cers');
  const val = () => { const r = calcEntrega(cntIn.value, modo, cb.value); r.entA = modo === 'entrega' ? a.value.trim().slice(0, 40) : ''; return r; };
  const pinta = () => {
    if (cntIn.value === '') { rs.innerHTML = ''; return; }
    const r = val();
    if (modo !== 'entrega') { rs.innerHTML = 'Quedan <b>' + money(r.deja) + '</b> en la caja para el próximo turno.'; return; }
    rs.innerHTML = 'Entregás <b>' + money(r.ent) + '</b>' + (r.entA ? ' a ' + esc(r.entA) : '') + ' y quedan <b>' + money(r.deja) + '</b> de cambio para el próximo turno.' +
      (n0(cb.value) > n0(cntIn.value) ? '<br><span style="color:#b3261e">El cambio no puede ser más de lo que contaste.</span>' : '');
  };
  o.querySelectorAll('[data-ce]').forEach((b) => { b.onclick = () => { modo = b.dataset.ce; o.querySelectorAll('[data-ce]').forEach((x) => x.classList.toggle('on', x === b)); box.hidden = modo !== 'entrega'; pinta(); }; });
  cntIn.addEventListener('input', pinta); cb.oninput = pinta; a.oninput = pinta;
  return val;
}

// Al corregir lo contado de un cierre: si se entregó plata, el cambio que quedó no cambia (salvo que no alcance).
export function corregirEntrega(c, cnt) {
  const k = n0(cnt);
  if (!(c.ent > 0)) return { deja: k };
  const deja = Math.min(n0(c.deja), k);
  return { deja, ent: k - deja };
}
