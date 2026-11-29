// Diseño para la compu (pantallas de 1100 px o más): menú al costado, barra arriba, Inicio como tablero,
// caja de mostrador (productos a la izquierda, ticket a la derecha) y stock en tabla. El celular no cambia.
// Se ofrece con un cartel grande ("Actualizar"); si en 7 días no lo tocan, se activa solo en ese equipo.
// Quien lo prueba y prefiere el anterior puede volver (y ya no se activa solo).
const KEY = 'pk_pc', VIS = 'pk_pc_vis', MIN = 'pk_pc_min', DIAS = 7, MQ = '(min-width:1100px)';
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) || ''; if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return ''; } return ''; };

export const pcAncho = () => { try { return matchMedia(MQ).matches; } catch (e) { return false; } };
// ¿Este equipo ya usa el diseño de compu? (elegido, o pasaron 7 días desde que vio el cartel)
export function pcElegido() {
  const v = ls(KEY); if (v === 'si') return true; if (v === 'no') return false;
  const f = +ls(VIS) || 0; return !!f && Date.now() - f >= DIAS * 864e5;
}
export const pcOn = () => pcElegido() && pcAncho();
export function pcGuardar(si) { ls(KEY, si ? 'si' : 'no'); pcAplicar(); }
export function pcAplicar() {
  const r = document.documentElement;
  if (pcElegido()) r.setAttribute('data-pc', '1'); else r.removeAttribute('data-pc');
  if (ls(MIN) === '1') r.setAttribute('data-pcmin', '1'); else r.removeAttribute('data-pcmin');
  if (!document.getElementById('pccss')) { const s = document.createElement('style'); s.id = 'pccss'; s.textContent = CSS; document.head.appendChild(s); }
}
// Cuando la ventana pasa de angosta a ancha (o al revés) hay que rearmar el menú.
export function pcAlCambiar(fn) { try { matchMedia(MQ).addEventListener('change', fn); } catch (e) { /* navegadores viejos */ } }
// Días que faltan para que se active solo (cuenta desde la primera vez que se vio el cartel en este equipo).
function faltan() { const f = +ls(VIS) || 0; return f ? Math.max(1, Math.ceil((f + DIAS * 864e5 - Date.now()) / 864e5)) : DIAS; }

// Cartel grande (solo en la compu y mientras no lo activaron). `alActivar` rearma la app.
export function pcCartel(box, alActivar) {
  if (!box) return;
  const v = ls(KEY), ver = pcAncho() && v !== 'si' && v !== 'no' && !pcElegido();
  box.hidden = !ver;
  if (!ver) { box.innerHTML = ''; return; }
  if (!ls(VIS)) ls(VIS, String(Date.now()));
  const d = faltan();
  box.innerHTML = '<div class="pcof"><div class="pcofi"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg></div>' +
    '<div class="pcoft"><b>Hay una versión nueva de Pekeron para la compu</b><span>Menú al costado, Inicio con todo a la vista, caja con el ticket siempre visible y el stock en tabla. En el celular no cambia nada.</span>' +
    '<small>Si no la activás, se actualiza sola en ' + d + (d === 1 ? ' día' : ' días') + '.</small></div>' +
    '<button type="button" class="pcofb" id="pcofb">Actualizar</button></div>';
  box.querySelector('#pcofb').onclick = () => { pcGuardar(true); alActivar(); window.scrollTo(0, 0); };
}

// Menú angosto (solo íconos) o ancho: se recuerda en cada compu.
export function pcAchicar() { ls(MIN, ls(MIN) === '1' ? null : '1'); pcAplicar(); }
// Marca y pie del menú de la compu (se agregan al final de la barra; con CSS la marca va arriba).
export function pcMenuExtra(esc, logo, tienda) {
  return '<div class="pcbr"><img src="' + logo + '" alt="" aria-hidden="true"><span aria-hidden="true"><b>pekeron</b><small>' + esc(tienda || '') + '</small></span>' +
    '<button type="button" class="pctg" data-pctg="1" aria-label="Achicar o agrandar el menú" title="Achicar o agrandar el menú"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button></div>' +
    '<div class="pcft"><button type="button" data-pcap="1" title="Apariencia">' + PALETA + '<span>Apariencia</span></button>' +
    '<button type="button" data-pcno="1" title="Volver al diseño anterior">' + VOLVER + '<span>Volver al diseño anterior</span></button></div>';
}
const PALETA = '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.5-1.6 0-1.2-1-1.6-1-2.8 0-.9.7-1.6 1.6-1.6H16a5 5 0 0 0 5-5c0-3.9-4-7-9-7z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="14.5" cy="7" r="1"/></svg>';
const VOLVER = '<svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>';

const P = '[data-pc="1"]';
const CSS = [
  // Cartel de "Actualizar" (se ve en la compu antes de activar)
  '.pcof{display:grid;grid-template-columns:56px minmax(0,1fr);gap:14px 16px;align-items:center;background:#102468;color:#FFF6E9;border-radius:22px;padding:20px 22px;margin:0 0 16px;box-shadow:0 8px 28px rgba(16,36,104,.22)}',
  '.pcofi{width:56px;height:56px;border-radius:16px;background:#1D3FAF;display:flex;align-items:center;justify-content:center}.pcofi svg{width:30px;height:30px;stroke:#FFD6AA;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
  '.pcoft b{display:block;font-size:20px;font-weight:900;line-height:1.2}.pcoft span{display:block;font-size:15px;opacity:.92;margin-top:4px;line-height:1.4}.pcoft small{display:block;font-size:13.5px;color:#FFD6AA;font-weight:700;margin-top:6px}',
  '.pcofb{grid-column:1 / -1;border:0;border-radius:16px;background:#FFD6AA;color:#102468;font:inherit;font-size:21px;font-weight:900;padding:18px 34px;cursor:pointer;box-shadow:0 4px 0 rgba(0,0,0,.18)}.pcofb:hover{filter:brightness(1.04)}',
  '.tabs .pcbr,.tabs .pcft,.pcnv,#s-ini .pco{display:none}',
  '@media (min-width:1100px){',
  // ---------- Base: menú al costado ----------
  P + ' body{padding-left:252px}',
  P + ' main{max-width:1320px;padding:22px 34px 48px}',
  P + ' .tabs{top:0;bottom:0;right:auto;left:0;width:252px;flex-direction:column;justify-content:flex-start;gap:3px;padding:18px 14px;border-top:0;border-right:1px solid var(--line);box-shadow:none;overflow:auto;z-index:6}',
  P + ' .tabs button,' + P + ' .tabs button.tx{display:flex;flex:none;max-width:none;width:100%;flex-direction:row;align-items:center;gap:12px;padding:11px 14px;border-radius:12px;font-size:15px;font-weight:700;justify-content:flex-start;cursor:pointer;text-align:left}',
  P + ' .tabs button svg{flex:none}',
  P + ' .tabs button.on::before{display:none}',
  P + ' .tabs .tmas{display:none}',
  P + ' .tabs .pcbr{display:flex;order:-1;align-items:center;gap:10px;padding:4px 8px 18px}',
  P + ' .tabs .pcbr img{width:38px;height:38px;border-radius:10px;flex:none}',
  P + ' .tabs .pcbr b{display:block;font-size:22px;font-weight:900;letter-spacing:-.01em;line-height:1}',
  P + ' .tabs .pcbr small{display:block;font-size:12.5px;font-weight:600;opacity:.8;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:170px}',
  P + ' .tabs .pctg{margin-left:auto;width:32px;height:32px;flex:none;border:0;border-radius:9px;background:rgba(127,127,127,.14);color:inherit;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}',
  P + ' .tabs .pctg svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;transition:transform .2s}',
  P + ' .tabs .pctg:hover{background:rgba(127,127,127,.26)}',
  // Menú achicado: una columna finita con los íconos (el nombre aparece al pasar el mouse).
  P + '[data-pcmin] body{padding-left:76px}',
  P + '[data-pcmin] .tabs{width:76px;padding:14px 10px;align-items:center}',
  P + '[data-pcmin] .tabs button,' + P + '[data-pcmin] .tabs button.tx{width:52px;height:48px;padding:0;justify-content:center;gap:0}',
  P + '[data-pcmin] .tabs button span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
  P + '[data-pcmin] .tabs .pcbr{flex-direction:column;padding:2px 0 14px;gap:10px}',
  P + '[data-pcmin] .tabs .pcbr span{display:none}',
  P + '[data-pcmin] .tabs .pctg{margin:0;width:36px;height:32px}' + P + '[data-pcmin] .tabs .pctg svg{transform:rotate(180deg)}',
  P + '[data-pcmin] .tabs .pcft{align-items:center}',
  P + ' .tabs .pcft{display:flex;flex-direction:column;gap:2px;margin-top:auto;padding-top:14px}',
  P + ' .tabs .pcft button{font-size:14px;font-weight:600;padding:9px 14px;opacity:.85}',
  // Clásica: menú azul Pekeron con letras crema. La Nueva usa sus colores (blanco o azul oscuro).
  P + ':not([data-ui="n"]) .tabs{background:#102468;color:#FFF6E9;border-right:0}',
  P + ':not([data-ui="n"]) .tabs button{color:rgba(255,246,233,.82)}',
  P + ':not([data-ui="n"]) .tabs button:hover{background:rgba(255,255,255,.07);color:#fff}',
  P + ':not([data-ui="n"]) .tabs button.on{background:#1D3FAF;color:#fff}',
  P + '[data-ui="n"] .tabs{background:var(--nav)}',
  P + '[data-ui="n"] .tabs button.on{background:color-mix(in srgb,var(--sell) 13%,transparent);color:var(--sell)}',
  P + '[data-ui="n"] .tabs button:hover{background:color-mix(in srgb,var(--sell) 7%,transparent)}',
  // Barra de arriba: tienda + rol + Nueva venta (la marca ya está en el menú)
  P + ' #hdr{display:flex;align-items:center;gap:12px;margin:0 0 18px}',
  P + ' #hdr .top{order:3;margin:0}',
  P + ' #hdr .top .brand{display:none}',
  P + ' #hs{width:auto;min-width:260px;max-width:420px;margin:0;flex:0 1 auto}',
  P + ' .pcnv{display:inline-flex;order:2;align-items:center;gap:8px;margin:0 0 0 auto;width:auto;padding:0 20px;height:46px;border-radius:14px}',
  P + ' .pcnv kbd{font:inherit;font-size:12px;opacity:.8;border:1px solid currentColor;border-radius:6px;padding:0 6px}',
  P + ' #acct{margin-top:28px}',
  // Ventanas y avisos: centrados y más anchos
  P + ' #uihoja{align-items:center}' + P + ' #uihoja .uih{border-radius:24px;max-width:560px}',
  // ---------- Inicio como tablero ----------
  P + ' #s-ini .pco{display:block}',
  P + ' #s-ini.pcd:not([hidden]){display:grid;grid-template-columns:minmax(0,1.7fr) minmax(320px,1fr);gap:18px;align-items:start}',
  P + ' #s-ini .ini-main,' + P + ' #s-ini .ini-side{min-width:0}',
  P + ' #s-ini .ini-more{grid-column:1 / -1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}',
  P + ' #s-ini .ini-k{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-top:14px}',
  P + ' #s-ini .ini-k div{padding:16px 18px}' + P + ' #s-ini .ini-k b{font-size:24px}',
  P + ' #s-ini .ini-h{padding:22px 24px}' + P + ' #s-ini .ini-h b{font-size:44px}',
  P + ' #s-ini .ini-side .ini-t{margin-top:0}',
  P + ' #s-ini .ini-c{background:var(--card);border-radius:20px;padding:18px 20px;box-shadow:0 1px 3px rgba(15,27,61,.06);margin-top:16px}',
  P + ' #s-ini .ini-more .ini-c{margin-top:0}',
  P + ' #s-ini .ini-c h3{margin:0 0 10px;font-size:17px;font-weight:900;display:flex;justify-content:space-between;align-items:baseline;gap:8px}',
  P + ' #s-ini .ini-c h3 button{border:0;background:none;color:var(--sell);font:inherit;font-size:14px;font-weight:800;cursor:pointer;padding:0}',
  P + ' #s-ini .ini-c .ln{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-top:1px solid var(--line);font-size:15px}',
  P + ' #s-ini .ini-c .ln:first-of-type{border-top:0}',
  P + ' #s-ini .ini-c .ln b{white-space:nowrap}' + P + ' #s-ini .ini-c .ln .neg{color:#B42318}',
  P + ' #s-ini .ini-c .vac{color:var(--mut);font-size:14.5px}',
  P + ' #s-ini .ini-w{display:flex;align-items:flex-end;gap:12px;height:180px;padding:6px 0 4px;border-bottom:1px solid var(--line)}',
  P + ' #s-ini .ini-w div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px;height:100%;min-width:0}',
  P + ' #s-ini .ini-w i{display:block;width:100%;max-width:46px;border-radius:8px 8px 3px 3px;background:color-mix(in srgb,var(--sell) 28%,transparent)}',
  P + ' #s-ini .ini-w .hoy i{background:var(--sell)}',
  P + ' #s-ini .ini-w small{font-size:12px;font-weight:700;color:var(--mut);white-space:nowrap}',
  P + ' #s-ini .ini-wd{display:flex;gap:12px;margin-top:8px}' + P + ' #s-ini .ini-wd span{flex:1;text-align:center;font-size:13px;font-weight:700;color:var(--mut)}',
  P + ' #s-ini .ini-g2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}',
  P + ' #s-ini .ini-g2 div{background:color-mix(in srgb,var(--sell) 7%,transparent);border-radius:14px;padding:12px 14px}',
  P + ' #s-ini .ini-g2 small{display:block;font-size:13px;color:var(--mut);font-weight:700}' + P + ' #s-ini .ini-g2 b{display:block;font-size:21px;font-weight:900;margin-top:2px}',
  P + ' #s-ini .ini-gx{margin-top:10px;border-radius:14px;padding:12px 14px;font-weight:800;background:#E3F5E8;color:#14532D}' + P + ' #s-ini .ini-gx.baja{background:#FEE4E2;color:#7A271A}',
  P + ' #s-ini .ini-gx small{display:block;font-weight:600;font-size:13.5px;margin-top:2px}',
  // ---------- Caja de mostrador (almacén y kiosco): productos a la izquierda, ticket a la derecha ----------
  // Todo entra en la pantalla (no se baja): arriba la caja y de dónde viene el pedido; los productos y las ventas de hoy se deslizan adentro de su panel.
  P + ' #s-caja.pcpos:not([hidden]){display:grid;grid-template-columns:minmax(0,1fr) minmax(360px,410px);gap:16px;height:calc(100vh - 110px);min-height:540px}',
  P + ' main:has(> #appui > #s-caja.pcpos:not([hidden])){padding-bottom:16px}',
  P + ' #s-caja.pcpos > .pcl{min-width:0;min-height:0;display:flex;flex-direction:column;gap:12px}',
  P + ' #s-caja.pcpos > .pcl > *{flex:none}' + P + ' #s-caja.pcpos .card{margin:0}',
  P + ' #s-caja.pcpos #cjpx:not(:empty){max-height:32%;overflow:auto;border-radius:22px}',
  P + ' .pcbar{padding:12px 14px}' + P + ' .pcbr1{display:flex;align-items:center;gap:10px}' + P + ' .pcb1{margin-right:auto;min-width:0}' + P + ' .pcb1 b{display:block;font-size:15px;white-space:nowrap}' + P + ' .pcb1 small{display:block;color:var(--mut);font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  P + ' .pcb2{border:0;background:color-mix(in srgb,var(--sell) 8%,transparent);border-radius:12px;padding:5px 12px;text-align:right;font:inherit;color:var(--ink);cursor:pointer;flex:none}' + P + ' .pcb2 small{display:block;font-size:11.5px;color:var(--mut);font-weight:700}' + P + ' .pcb2 b{font-size:18px;white-space:nowrap}',
  P + ' .pcbr2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}' + P + ' .pcbr2 .go{margin:0;padding:10px 12px;font-size:14.5px}',
  P + ' #s-caja.pcpos #cjcanal .can{display:flex;align-items:center;gap:8px;padding:10px}' + P + ' #s-caja.pcpos #cjcanal .cant{display:none}' + P + ' #s-caja.pcpos #cjcanal .canl{flex:1;gap:8px}',
  P + ' #s-caja.pcpos #cjcanal .canb{flex-direction:row;justify-content:center;gap:8px;padding:12px 6px;font-size:15px}' + P + ' #s-caja.pcpos #cjcanal .canb svg{width:20px;height:20px}',
  P + ' #s-caja.pcpos #cjcanal .cana{margin:0;flex:none;display:flex;gap:6px}' + P + ' #s-caja.pcpos #cjcanal .capp{height:46px;padding:0 12px}',
  P + ' #s-caja.pcpos .pcr > #cjbar{flex:none}' + P + ' #s-caja.pcpos .pcr > #cjbar:empty{display:none}',
  P + ' #s-caja.pcpos .pcbus{flex:1;min-height:0;display:flex;flex-direction:column}',
  P + ' #s-caja.pcpos #cjq{height:52px;font-size:18px}',
  P + ' #s-caja.pcpos #cjres.pcg{flex:1;min-height:0;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;grid-auto-rows:max-content;align-content:start;margin:10px -6px 0;padding:2px 6px 10px}',
  P + ' #s-caja.pcpos #cjres.pcg .pl{flex-direction:column;align-items:flex-start;justify-content:space-between;gap:6px;min-height:92px;margin:0;padding:12px;border:0;border-radius:16px;text-align:left;background:var(--card);box-shadow:inset 0 0 0 1px var(--line)}',
  P + ' #s-caja.pcpos #cjres.pcg .pl:hover{box-shadow:inset 0 0 0 2px var(--sell)}',
  P + ' #s-caja.pcpos #cjres.pcg .pl > span b{font-size:14.5px;line-height:1.2}' + P + ' #s-caja.pcpos #cjres.pcg .pl > b{font-size:16px}',
  P + ' #s-caja.pcpos #cjres.pcg .pl.cf{display:grid;grid-template-rows:96px auto 1fr;align-items:start;gap:6px;padding:0 0 12px;overflow:hidden}' + P + ' #s-caja.pcpos #cjres.pcg .pl.cf > span,' + P + ' #s-caja.pcpos #cjres.pcg .pl.cf > b{padding:0 12px}' + P + ' #s-caja.pcpos #cjres.pcg .pl.cf > b{align-self:end}',
  P + ' #s-caja.pcpos .pim{display:block;width:100%;height:96px;flex:none;object-fit:cover;background:var(--line)}',
  P + ' #s-caja.pcpos #cjres.pcg .pctt{grid-column:1 / -1;margin:4px 2px 0}',
  P + ' #s-caja.pcpos > .pcr{min-width:0;min-height:0;display:flex;flex-direction:column;gap:12px}',
  P + ' #s-caja.pcpos .pcr > #cjcart{flex:0 1 auto;min-height:0;overflow:auto;border-radius:22px}' + P + ' #s-caja.pcpos .pcr > #cjcart > .card + .card{margin-top:12px}',
  P + ' #s-caja.pcpos .pcr > #cjhoy{flex:1;min-height:0;overflow:auto;border-radius:22px}' + P + ' #s-caja.pcpos .pcr.lleno > #cjhoy{display:none}',
  P + ' #s-caja.pcpos .pcr .pcvac{padding:12px 10px 4px}' + P + ' #s-caja.pcpos .pcr .pcvac svg{width:34px;height:34px}',
  P + ' #s-caja.pcpos .pcr #cjcart [data-al="cobrar"]{position:sticky;bottom:0;z-index:1;box-shadow:0 -12px 14px var(--card)}',
  // Sin el pie de la cuenta (no hace bajar) y el aviso de pedidos al costado del ticket.
  P + ' body:has(#s-caja.pcpos:not([hidden])) #banner .tmb,' + P + ' body:has(#s-ini.pcg:not([hidden])) #banner .tmb{display:none}' + P + ' body:has(#s-caja.pcpos:not([hidden])) #acct{display:none}' + P + ' body:has(#s-caja.pcpos:not([hidden])) #pedfab{right:446px}',
  P + ' .pcvac{text-align:center;padding:28px 10px;color:var(--mut)}' + P + ' .pcvac svg{width:44px;height:44px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;opacity:.6}',
  P + ' .pcvac b{display:block;color:var(--ink);font-size:18px;margin:8px 0 4px}',
  P + ' .pckb{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px;color:var(--mut);margin:12px 4px 0}' + P + ' .pckb kbd{font:inherit;font-weight:800;color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:0 6px;background:var(--card)}',
  // ---------- Stock en tabla ----------
  P + ' .pctw{overflow-x:auto;margin:0 -6px}',
  P + ' .pct{width:100%;border-collapse:collapse;font-size:14.5px}',
  P + ' .pct th{text-align:left;font-size:12.5px;font-weight:800;color:var(--mut);padding:10px 10px;border-bottom:1.5px solid var(--line);white-space:nowrap}',
  P + ' .pct th button{border:0;background:none;color:inherit;font:inherit;cursor:pointer;padding:0;display:inline-flex;gap:4px;align-items:center}',
  P + ' .pct th button.on{color:var(--ink)}',
  P + ' .pct td{text-align:left;padding:10px 10px;border-bottom:1px solid var(--line);vertical-align:middle}',
  P + ' .pct tr:hover td{background:color-mix(in srgb,var(--sell) 5%,transparent)}',
  P + ' .pct .r{text-align:right;white-space:nowrap}',
  P + ' .pct .pn{display:flex;align-items:center;gap:10px;min-width:220px}' + P + ' .pct .pn img{width:38px;height:38px;object-fit:cover;border-radius:9px;flex:none}',
  P + ' .pct .pn b{display:block;font-weight:800}' + P + ' .pct .pn small{display:block;font-size:12.5px;color:var(--mut)}',
  P + ' .pct .sq{display:inline-block;min-width:44px;text-align:center;border-radius:99px;padding:3px 10px;font-weight:800;background:color-mix(in srgb,var(--sell) 10%,transparent)}',
  P + ' .pct .sq.neg{background:#FEE4E2;color:#912018}',
  P + ' .pct .tag{float:none;margin:0}',
  P + ' .pct .est{display:block;font-size:11.5px;font-weight:800;color:#9A3412}',
  P + ' .pct .ac{white-space:nowrap;text-align:right}' + P + ' .pct .ac button{border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;font-size:13px;font-weight:700;border-radius:9px;padding:6px 10px;cursor:pointer;margin-left:4px}',
  P + ' .pct .ac button:hover{border-color:var(--sell)}',
  // ---------- Resto de las secciones: tarjetas en dos columnas donde se puede ----------
  P + ' .hst{grid-template-columns:repeat(auto-fill,minmax(110px,1fr))}',
  '}'
].join('\n');
