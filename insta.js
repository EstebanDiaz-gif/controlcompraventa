// Publicar un producto en Instagram: arma la imagen (foto + nombre + precio + tienda) y un texto editable,
// y abre el menú de compartir del celular para elegir Instagram (publicación o historia).
// Instagram no deja que otra app publique sola: la persona termina la publicación en Instagram.
// El texto no viaja con la imagen (Instagram lo ignora), así que se copia para pegarlo.
//
// También arma estados de WhatsApp (9:16, texto corto como descripción) y deja publicar sin precio
// ("Consultá precio") para que la gente pregunte.
//
// abrirInsta({ nombre, precio, porKg, talles, detalle, cat, foto, fotoHD, logo, tienda, link, money, dest: 'ig'|'wa', historia: fn? })
//   foto: imagen chica (data URL) · fotoHD: () => Promise<data URL | ''> con la foto grande, si hay.
//   talles: ['38','39'] (se dibujan como etiquetas) · logo: logo de la tienda (data URL), si tiene.
//
// Tres estilos (Moderno, Minimal, Impacto) en dos formatos (publicación 4:5 e historia 9:16).
// Si la tienda tiene una fecha especial activa (Navidad, Día de la Madre…), se suma un cuarto estilo de esa fecha:
//   tema: { nombre, emoji, titulo, wa, regalo, deco, ban: { g, ink, cd, cdi }, cuenta: 'Faltan 5 días' }
// El color de acento sale de la foto (su color más vivo), así cada producto queda combinado con su imagen.

const FMT = { post: { w: 1080, h: 1350, t: 'Feed (publicación)' }, story: { w: 1080, h: 1920, t: 'Historia' } };
const EST = { moderno: 'Moderno', minimal: 'Minimal', impacto: 'Impacto' };
const FD = '"Bricolage Grotesque", "Archivo", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const FS = '"Fraunces", Georgia, "Times New Roman", serif';

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function tag(s) { const t = String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, ''); return t ? '#' + t.toLowerCase() : ''; }
function cssVar(n, def) { try { const v = getComputedStyle(document.body).getPropertyValue(n).trim(); return v || def; } catch (e) { return def; } }
function loadImg(src) { return new Promise((res) => { if (!src) { res(null); return; } const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }

// ---------- tipografías (Google Fonts): se cargan una vez; si no llegan, queda la del sistema ----------
let fontsP = null;
function fuentes() {
  if (fontsP) return fontsP;
  fontsP = new Promise((res) => {
    const fin = () => {
      if (!document.fonts || !document.fonts.load) { res(); return; }
      Promise.all(['800 80px "Bricolage Grotesque"', '600 30px "Bricolage Grotesque"', '700 64px "Fraunces"', 'italic 600 40px "Fraunces"', 'italic 600 80px "Fraunces"', '80px "Anton"', '700 80px "Caveat"', '400 40px "Courier Prime"', '700 40px "Courier Prime"', '80px "Lobster"', '80px "Monoton"', '700 80px "Playfair Display"', '800 60px "Playfair Display"', 'italic 700 80px "Playfair Display"'].map((f) => document.fonts.load(f).catch(() => null))).then(() => res(), () => res());
    };
    const l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Fraunces:ital,opsz,wght@0,9..144,600..700;1,9..144,600&family=Anton&family=Caveat:wght@700&family=Courier+Prime:wght@400;700&family=Lobster&family=Monoton&family=Playfair+Display:ital,wght@0,700;0,800;1,700&display=swap';
    l.onload = fin; l.onerror = () => res(); document.head.appendChild(l);
    setTimeout(res, 3500);
  });
  return fontsP;
}

// ---------- color ----------
function hex(c) { return '#' + [c.r, c.g, c.b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
function parse(s) { const m = String(s || '').trim().match(/^#?([0-9a-f]{6})$/i); if (!m) return { r: 29, g: 63, b: 175 }; const n = parseInt(m[1], 16); return { r: n >> 16, g: (n >> 8) & 255, b: n & 255 }; }
function mix(a, b, t) { return { r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t }; }
function lum(c) { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); }
function rgba(c, a) { return 'rgba(' + Math.round(c.r) + ',' + Math.round(c.g) + ',' + Math.round(c.b) + ',' + a + ')'; }
// Oscurece hasta que el blanco se lea bien encima.
function paraBlanco(c) { let x = c, i = 0; while (lum(x) > 0.2 && i++ < 12) x = mix(x, { r: 0, g: 0, b: 0 }, 0.12); return x; }
// El color más vivo de la foto (se ignoran blancos, negros y grises).
function vivo(img) {
  try {
    const n = 40, c = document.createElement('canvas'); c.width = n; c.height = n;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, n, n);
    const d = x.getImageData(0, 0, n, n).data, cub = {};
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = mx ? (mx - mn) / mx : 0;
      if (mx < 40 || s < 0.28 || (mx > 245 && s < 0.4)) continue;
      const k = (r >> 5) + ',' + (g >> 5) + ',' + (b >> 5), e = cub[k] || (cub[k] = { r: 0, g: 0, b: 0, n: 0, w: 0 });
      e.r += r; e.g += g; e.b += b; e.n++; e.w += 1 + s * 2;
    }
    let best = null; Object.keys(cub).forEach((k) => { if (!best || cub[k].w > best.w) best = cub[k]; });
    if (!best || best.n < 12) return null;
    return { r: best.r / best.n, g: best.g / best.n, b: best.b / best.n };
  } catch (e) { return null; }
}

export function textoInsta(o, est, vr) {
  if (o.promo && est === 'promo') return textoPromo(o);
  const T = est === 'temporada' && o.tema, l = [];
  if (T) { l.push(T.emoji + ' ' + T.titulo + ' ' + T.emoji, ''); }
  else if (VTX[vr]) l.push(VTX[vr], '');
  l.push('✨ ' + o.nombre);
  if (o.precio > 0) l.push('💲 ' + o.money(o.precio) + (o.porKg ? ' el kilo' : '') + (o.antes > o.precio ? ' (antes ' + o.money(o.antes) + ')' : ''));
  else if (o.consultar) l.push('💬 Consultá el precio ' + (o.wa ? 'respondiendo este estado' : 'por mensaje'));
  if (o.detalle) l.push(o.detalle);
  if (T && T.regalo && T.wa) l.push('🎁 Ideal ' + T.wa);
  // En el estado de WhatsApp el texto va corto y sin hashtags; el link se puede tocar.
  if (o.wa) { if (o.link && !o.consultar) l.push('', '🛍️ Pedilo desde el catálogo: ' + o.link); else if (!o.consultar) l.push('', '📲 Respondé este estado para pedirlo'); return l.join('\n'); }
  l.push('', o.consultar ? '📲 Escribinos por mensaje o mirá nuestro catálogo (link en la bio)' : '📲 Pedilo por WhatsApp o desde nuestro catálogo (link en la bio)');
  if (o.link && !o.consultar) l.push(o.link);
  const m1 = String(o.nombre || '').split(/\s+/)[0] || '', tags = [tag(o.tienda), tag(o.cat), m1.length > 2 ? tag(m1) : '', T ? tag(T.nombre) : ''].filter((x, i, a) => x && a.indexOf(x) === i);
  if (tags.length) l.push('', tags.join(' '));
  return l.join('\n');
}

function textoPromo(o) {
  const P = o.promo, l = [], it = (P.items || []).map((i) => (i.q > 1 ? i.q + '× ' : '') + i.n).join(' + ');
  const f = (ms) => { const d = new Date(ms); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); };
  if (P.t === 'cant' && P.px > 0) l.push('🔥 ¡PROMO! ' + P.min + ' x ' + o.money(P.px), '🏷️ Llevando ' + P.min + (P.cat ? ' de ' + P.cat : '') + ', pagás ' + o.money(P.px) + ' en total');
  else if (P.t === 'cant') l.push('🔥 ¡PROMO! ' + P.pct + '% OFF', '🏷️ Llevando ' + P.min + ' o más' + (P.cat ? ' en ' + P.cat : ''));
  else l.push('🔥 ¡PROMO! ' + o.nombre);
  if (it) l.push('🛒 ' + it);
  if (P.desc) l.push(P.desc);
  if (o.precio > 0) l.push('💲 ' + o.money(o.precio) + (o.antes > o.precio ? ' (antes ' + o.money(o.antes) + ', ahorrás ' + Math.round((1 - o.precio / o.antes) * 100) + '%)' : ''));
  if (P.hasta) l.push('⏰ Válida hasta el ' + f(P.hasta));
  if (o.wa) { l.push('', P.t === 'cant' ? '📲 Respondé este estado y aprovechala' : '📲 Respondé este estado y pedila'); if (o.link) l.push('🛍️ ' + o.link); return l.join('\n'); }
  l.push('', '📲 Pedila por WhatsApp o desde nuestro catálogo (link en la bio)'); if (o.link) l.push(o.link);
  l.push('', [tag(o.tienda), '#promo', '#oferta'].filter(Boolean).join(' '));
  return l.join('\n');
}

// ---------- dibujo ----------
const CONS = 'Consultá precio';
// Frase chiquita de abajo: depende de dónde se publica (Instagram o estado de WhatsApp) y de si lleva precio.
function pie(o, st, base) {
  if (o.wa) return o.consultar ? 'Respondé este estado y te pasamos el precio' : 'Respondé este estado para pedirlo 💬';
  if (st) return o.consultar ? 'Consultanos por mensaje 💬' : 'Tocá el enlace y pedilo 👇';
  return (o.consultar ? 'Consultá el precio por mensaje' : (base || 'Pedilo por WhatsApp')) + ' · link en la bio';
}
// Corta el texto en renglones que entren en `w` (como mucho `max` renglones, con … al final).
function lineas(ctx, txt, w, max) {
  const words = String(txt || '').split(/\s+/).filter(Boolean), out = [];
  let cur = '';
  words.forEach((wd) => { const t = cur ? cur + ' ' + wd : wd; if (ctx.measureText(t).width <= w || !cur) cur = t; else { out.push(cur); cur = wd; } });
  if (cur) out.push(cur);
  if (out.length > max) { out.length = max; let s = out[max - 1]; while (s.length > 1 && ctx.measureText(s + '…').width > w) s = s.slice(0, -1); out[max - 1] = s + '…'; }
  return out;
}
// Achica la letra hasta que el texto entre en `max` renglones.
function ajustar(ctx, txt, w, max, peso, tam, min, fam) {
  let t = tam, l;
  for (; t >= min; t -= 4) { ctx.font = peso + ' ' + t + 'px ' + fam; l = lineas(ctx, txt, w, 99); if (l.length <= max) break; }
  ctx.font = peso + ' ' + Math.max(t, min) + 'px ' + fam;
  return { l: lineas(ctx, txt, w, max), t: Math.max(t, min) };
}
function rr(ctx, x, y, w, h, r) { r = Math.min(r, h / 2, w / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function cover(ctx, img, x, y, w, h) { const r = Math.max(w / img.width, h / img.height), sw = w / r, sh = h / r; ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h); }
function espaciado(ctx, txt, x, y, sp, align) {
  const s = String(txt); let w = 0; for (const ch of s) w += ctx.measureText(ch).width + sp; w -= sp;
  let cx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x; const a0 = ctx.textAlign; ctx.textAlign = 'left';
  for (const ch of s) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + sp; } ctx.textAlign = a0; return w;
}
function logoCirc(ctx, lg, x, y, d, borde) {
  if (!lg) return false;
  ctx.save(); if (borde) { ctx.fillStyle = borde; ctx.beginPath(); ctx.arc(x + d / 2, y + d / 2, d / 2 + 5, 0, Math.PI * 2); ctx.fill(); }
  ctx.beginPath(); ctx.arc(x + d / 2, y + d / 2, d / 2, 0, Math.PI * 2); ctx.clip(); ctx.fillStyle = '#fff'; ctx.fillRect(x, y, d, d); cover(ctx, lg, x, y, d, d); ctx.restore(); return true;
}
// Etiquetas (talles) en una fila; devuelve el ancho usado.
function chips(ctx, l, x, y, maxW, o) {
  ctx.font = o.font; let cx = x, n = 0;
  for (const t of l) {
    const w = ctx.measureText(t).width + o.pad * 2; if (cx + w > x + maxW) { if (n < l.length) { /* no entra más */ } break; }
    rr(ctx, cx, y, w, o.h, o.h / 2);
    if (o.fill) { ctx.fillStyle = o.fill; ctx.fill(); }
    if (o.line) { ctx.strokeStyle = o.line; ctx.lineWidth = 3; ctx.stroke(); }
    ctx.fillStyle = o.ink; ctx.textBaseline = 'middle'; ctx.fillText(t, cx + o.pad, y + o.h / 2 + 2); ctx.textBaseline = 'alphabetic';
    cx += w + o.gap; n++;
  }
  return cx - x;
}
function sinFoto(ctx, W, H, ac) {
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, hex(mix(ac, { r: 255, g: 255, b: 255 }, 0.15))); g.addColorStop(1, hex(paraBlanco(ac)));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(W * (0.15 + i * 0.22), H * (0.2 + (i % 2) * 0.25), 160 + i * 40, 0, Math.PI * 2); ctx.fill(); }
}

// MODERNO: foto a pantalla completa, degradé oscuro y texto blanco encima; precio en una píldora del color de la foto.
function moderno(ctx, W, H, o, img, ac, fmt) {
  if (img) cover(ctx, img, 0, 0, W, H); else sinFoto(ctx, W, H, ac);
  let g = ctx.createLinearGradient(0, 0, 0, 300); g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, 300);
  const y0 = H * (fmt === 'story' ? 0.42 : 0.38);
  g = ctx.createLinearGradient(0, y0, 0, H); g.addColorStop(0, 'rgba(8,8,12,0)'); g.addColorStop(0.45, 'rgba(8,8,12,.62)'); g.addColorStop(1, 'rgba(8,8,12,.94)'); ctx.fillStyle = g; ctx.fillRect(0, y0, W, H - y0);
  // marca arriba
  const M = 64, top = fmt === 'story' ? 120 : 60; let lx = M;
  if (o._lg) { logoCirc(ctx, o._lg, M, top, 92, 'rgba(255,255,255,.9)'); lx = M + 92 + 24; }
  ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 12; ctx.font = '700 38px ' + FD;
  ctx.fillText(lineas(ctx, o.tienda || '', W - lx - M, 1)[0] || '', lx, top + 60); ctx.shadowBlur = 0;
  // abajo, de abajo hacia arriba
  let y = H - (fmt === 'story' ? 280 : 70);
  ctx.globalAlpha = 0.78; ctx.fillStyle = '#fff'; ctx.font = '600 30px ' + FD;
  ctx.fillText(pie(o, fmt === 'story'), M, y); ctx.globalAlpha = 1;
  y -= 56;
  const precio = o.precio > 0 ? o.money(o.precio) + (o.porKg ? ' /kg' : '') : (o.consultar ? CONS : '');
  if (precio) {
    ctx.font = '800 76px ' + FD; const pw = ctx.measureText(precio).width + 76, ph = 116;
    ctx.fillStyle = hex(ac); rr(ctx, M, y - ph, pw, ph, ph / 2); ctx.fill();
    ctx.fillStyle = lum(ac) > 0.45 ? '#111' : '#fff'; ctx.fillText(precio, M + 38, y - 32);
    if (o.talles && o.talles.length) chips(ctx, o.talles, M + pw + 22, y - ph + (ph - 64) / 2, W - M * 2 - pw - 22, { font: '700 30px ' + FD, h: 64, pad: 22, gap: 12, line: 'rgba(255,255,255,.7)', ink: '#fff' });
    y -= ph + 40;
  } else if (o.talles && o.talles.length) { chips(ctx, o.talles, M, y - 64, W - M * 2, { font: '700 30px ' + FD, h: 64, pad: 22, gap: 12, line: 'rgba(255,255,255,.7)', ink: '#fff' }); y -= 64 + 40; }
  const N = ajustar(ctx, o.nombre, W - M * 2, 3, '800', fmt === 'story' ? 104 : 92, 56, FD);
  ctx.fillStyle = '#fff'; const lh = N.t * 1.02;
  for (let i = N.l.length - 1; i >= 0; i--) { ctx.fillText(N.l[i], M, y); y -= lh; }
  if (o.cat) { ctx.fillStyle = hex(mix(ac, { r: 255, g: 255, b: 255 }, 0.55)); ctx.font = '700 28px ' + FD; espaciado(ctx, String(o.cat).toUpperCase(), M, y + 8, 5); }
}

// MINIMAL: fondo claro teñido con el color de la foto, foto en una tarjeta con sombra y tipografía editorial.
function minimal(ctx, W, H, o, img, ac, fmt) {
  const bg = mix(ac, { r: 248, g: 245, b: 240 }, 0.9), ink = { r: 24, g: 22, b: 20 }, acD = paraBlanco(ac);
  ctx.fillStyle = hex(bg); ctx.fillRect(0, 0, W, H);
  const M = 72, st = fmt === 'story';
  // encabezado: logo + tienda en versalitas
  let top = st ? 150 : 70, lx = M;
  if (o._lg) { logoCirc(ctx, o._lg, M, top - 6, 64, null); lx = M + 64 + 20; }
  ctx.fillStyle = hex(ink); ctx.font = '700 26px ' + FD; espaciado(ctx, String(o.tienda || '').toUpperCase(), lx, top + 36, 6);
  if (o.cat) { ctx.globalAlpha = 0.55; ctx.font = '600 24px ' + FD; espaciado(ctx, String(o.cat).toUpperCase(), W - M, top + 36, 4, 'right'); ctx.globalAlpha = 1; }
  // foto
  const fy = top + 84, fh = st ? 1040 : 820, fw = W - M * 2;
  ctx.save(); ctx.shadowColor = 'rgba(40,30,20,.22)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 22; ctx.fillStyle = '#fff'; rr(ctx, M, fy, fw, fh, 34); ctx.fill(); ctx.restore();
  ctx.save(); rr(ctx, M, fy, fw, fh, 34); ctx.clip(); if (img) cover(ctx, img, M, fy, fw, fh); else { ctx.fillStyle = hex(mix(ac, { r: 255, g: 255, b: 255 }, 0.6)); ctx.fillRect(M, fy, fw, fh); } ctx.restore();
  // texto
  let y = fy + fh + (st ? 120 : 96);
  const N = ajustar(ctx, o.nombre, W - M * 2, 2, '700', st ? 80 : 66, 44, FS);
  ctx.fillStyle = hex(ink); N.l.forEach((s, i) => ctx.fillText(s, M, y + i * N.t * 1.08)); y += (N.l.length - 1) * N.t * 1.08;
  y += st ? 40 : 28; ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.fillRect(M, y, W - M * 2, 2); y += st ? 84 : 70;
  const precio = o.precio > 0 ? o.money(o.precio) + (o.porKg ? ' el kilo' : '') : (o.consultar ? CONS : '');
  let pwd = 0; if (precio) { ctx.fillStyle = hex(acD); ctx.font = '800 ' + (st ? 72 : 60) + 'px ' + FD; ctx.fillText(precio, M, y); pwd = ctx.measureText(precio).width + 40; }
  ctx.fillStyle = hex(ink); ctx.globalAlpha = 0.7; ctx.font = '500 ' + (st ? 32 : 28) + 'px ' + FD; ctx.textAlign = 'right';
  if (o.talles && o.talles.length) ctx.fillText(lineas(ctx, 'Talles ' + o.talles.join(' · '), W - M * 2 - pwd, 1)[0], W - M, y - 4);
  ctx.textAlign = 'left'; ctx.globalAlpha = 1;
  ctx.fillStyle = hex(ink); ctx.globalAlpha = 0.5; ctx.font = 'italic 600 ' + (st ? 34 : 28) + 'px ' + FS; ctx.textAlign = 'center';
  ctx.fillText(pie(o, st).replace(/ [👇💬]$/u, ''), W / 2, Math.max(y + (st ? 110 : 64), H - (st ? 300 : 52))); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
}

// IMPACTO: color pleno, la foto como polaroid inclinada, el precio gigante y un sticker.
function impacto(ctx, W, H, o, img, ac, fmt) {
  const bg = paraBlanco(ac), st = fmt === 'story', yel = '#FFE14D';
  ctx.fillStyle = hex(bg); ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = rgba(mix(bg, { r: 255, g: 255, b: 255 }, 0.25), 0.35);
  ctx.beginPath(); ctx.arc(W * 0.92, st ? 330 : 170, st ? 420 : 360, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(W * 0.04, H * 0.86, 260, 0, Math.PI * 2); ctx.fill();
  // tienda arriba
  const M = 64, top = st ? 130 : 56; let lx = M;
  if (o._lg) { logoCirc(ctx, o._lg, M, top, 76, '#fff'); lx = M + 76 + 22; }
  ctx.fillStyle = '#fff'; ctx.font = '800 36px ' + FD; ctx.fillText(lineas(ctx, o.tienda || '', W - lx - M, 1)[0] || '', lx, top + 50);
  // polaroid
  const s = st ? 780 : 620, cx = W / 2, cy = (st ? 320 : 160) + s / 2 + 40;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.055);
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 24; ctx.fillStyle = '#fff'; ctx.fillRect(-s / 2 - 24, -s / 2 - 24, s + 48, s + 48 + 40); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  if (img) { ctx.save(); ctx.beginPath(); ctx.rect(-s / 2, -s / 2, s, s); ctx.clip(); cover(ctx, img, -s / 2, -s / 2, s, s); ctx.restore(); } else { ctx.fillStyle = hex(mix(ac, { r: 255, g: 255, b: 255 }, 0.5)); ctx.fillRect(-s / 2, -s / 2, s, s); }
  ctx.restore();
  // sticker
  ctx.save(); ctx.translate(cx + s / 2 - 10, cy - s / 2 + 20); ctx.rotate(0.22);
  ctx.fillStyle = yel; ctx.beginPath(); const R = st ? 112 : 96;
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, r = i % 2 ? R : R * 0.88; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#111'; ctx.textAlign = 'center'; const sk = o.consultar ? ['¡CONSULTÁ', 'YA!'] : ['¡PEDILO', 'YA!']; ctx.font = '800 ' + (st ? 34 : 30) * (o.consultar ? 0.8 : 1) + 'px ' + FD; ctx.fillText(sk[0], 0, -4); ctx.font = '800 ' + (st ? 34 : 30) + 'px ' + FD; ctx.fillText(sk[1], 0, st ? 34 : 30); ctx.textAlign = 'left'; ctx.restore();
  // nombre y precio
  let y = cy + s / 2 + (st ? 180 : 165);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  const N = ajustar(ctx, o.nombre, W - M * 2, 2, '800', st ? 78 : 64, 42, FD);
  N.l.forEach((t, i) => ctx.fillText(t, W / 2, y + i * N.t * 1.05)); y += (N.l.length - 1) * N.t * 1.05;
  const precio = o.precio > 0 ? o.money(o.precio) + (o.porKg ? ' /kg' : '') : (o.consultar ? CONS : '');
  if (precio) {
    y += st ? 60 : 40; const PT = ajustar(ctx, precio, W - M * 2 - 80, 1, '800', st ? 150 : 124, 70, FD);
    const pw = ctx.measureText(precio).width + 80, ph = PT.t * 1.12;
    ctx.save(); ctx.translate(W / 2, y + ph / 2); ctx.rotate(-0.025); ctx.fillStyle = yel; rr(ctx, -pw / 2, -ph / 2, pw, ph, 22); ctx.fill();
    ctx.fillStyle = '#111'; ctx.fillText(precio, 0, PT.t * 0.36); ctx.restore(); y += ph;
  }
  if (o.talles && o.talles.length) { y += st ? 80 : 56; ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.9; ctx.font = '700 ' + (st ? 36 : 30) + 'px ' + FD; ctx.fillText(lineas(ctx, 'Talles ' + o.talles.join(' · '), W - M * 2, 1)[0], W / 2, y); ctx.globalAlpha = 1; }
  ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.8; ctx.font = '600 ' + (st ? 32 : 28) + 'px ' + FD; ctx.fillText(pie(o, st), W / 2, st ? Math.max(y + 90, H - 300) : H - 44); ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

// FECHA ESPECIAL: degradé y colores de la fecha, adornos de fondo, título en letra caligráfica,
// la foto en un marco con arco y la cuenta regresiva.
function colores(g) { return (String(g || '').match(/#[0-9a-f]{3,6}\b/gi) || []).map((h) => h.length === 4 ? '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3] : h); }
function florC(ctx, x, y, r, c1, c2, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); ctx.fillStyle = c1;
  for (let i = 0; i < 5; i++) { ctx.save(); ctx.rotate(i * Math.PI * 2 / 5); ctx.beginPath(); ctx.ellipse(0, -r * 0.46, r * 0.3, r * 0.46, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
  ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
function adorno(ctx, dc, x, y, sz, rot) {
  if (String(dc).indexOf('flor:') === 0) { const p = dc.split(':'); florC(ctx, x, y, sz / 2, p[1], p[2], rot); return; }
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); ctx.font = sz + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(dc, 0, 0); ctx.restore();
}
function arco(ctx, x, y, w, h) { const r = w / 2; ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + r); ctx.arc(x + r, y + r, r, Math.PI, 0); ctx.lineTo(x + w, y + h - 28); ctx.arcTo(x + w, y + h, x + w - 28, y + h, 28); ctx.lineTo(x + 28, y + h); ctx.arcTo(x, y + h, x, y + h - 28, 28); ctx.closePath(); }
function temporada(ctx, W, H, o, img, ac, fmt) {
  const T = o.tema || {}, B = T.ban || {}, cs = colores(B.g), st = fmt === 'story';
  const ink = B.ink || '#fff', cd = B.cd || '#fff', cdi = B.cdi || '#111';
  const g = ctx.createLinearGradient(0, 0, W, H); (cs.length ? cs : ['#1D3FAF', '#3b5bd6']).forEach((c, i, a) => g.addColorStop(a.length > 1 ? i / (a.length - 1) : 0, c));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // adornos chiquitos de fondo, siempre en el mismo lugar
  const dec = (T.deco || []).map((d) => d[0]); let k = 7;
  const rnd = () => { k = (k * 9301 + 49297) % 233280; return k / 233280; };
  ctx.globalAlpha = 0.16;
  for (let yy = 40; yy < H; yy += st ? 210 : 190) for (let xx = (yy / 10) % 120; xx < W; xx += 230) { if (dec.length) adorno(ctx, dec[Math.floor(rnd() * dec.length)], xx + rnd() * 60, yy + rnd() * 50, 46 + rnd() * 18, rnd() - 0.5); }
  ctx.globalAlpha = 1;
  const M = 64, top = st ? 120 : 56;
  // tienda y cuenta regresiva
  let lx = M; if (o._lg) { logoCirc(ctx, o._lg, M, top, 70, cd); lx = M + 70 + 20; }
  ctx.fillStyle = ink; ctx.font = '800 32px ' + FD; ctx.fillText(lineas(ctx, o.tienda || '', W / 2 - lx, 1)[0] || '', lx, top + 46);
  if (T.cuenta) { ctx.font = '800 30px ' + FD; const cw = ctx.measureText(T.cuenta).width + 48; ctx.fillStyle = cd; rr(ctx, W - M - cw, top + 8, cw, 58, 29); ctx.fill(); ctx.fillStyle = cdi; ctx.fillText(T.cuenta, W - M - cw + 24, top + 48); }
  // título
  ctx.textAlign = 'center'; ctx.fillStyle = ink;
  const TT = ajustar(ctx, T.titulo || T.nombre || '', W - M * 2, 1, 'italic 600', st ? 92 : 78, 46, FS);
  const ty = top + (st ? 210 : 170); ctx.fillText(TT.l[0] || '', W / 2, ty);
  ctx.globalAlpha = 0.7; ctx.fillRect(W / 2 - 150, ty + 28, 110, 3); ctx.fillRect(W / 2 + 40, ty + 28, 110, 3); ctx.globalAlpha = 1;
  adorno(ctx, T.emoji || '✨', W / 2, ty + 30, 34, 0);
  // foto en arco
  const fw = st ? 840 : 700, fh = st ? 940 : 660, fx = (W - fw) / 2, fy = ty + (st ? 90 : 72);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.32)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 22; ctx.fillStyle = cd; arco(ctx, fx - 14, fy - 14, fw + 28, fh + 28); ctx.fill(); ctx.restore();
  ctx.save(); arco(ctx, fx, fy, fw, fh); ctx.clip(); if (img) cover(ctx, img, fx, fy, fw, fh); else { ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(fx, fy, fw, fh); } ctx.restore();
  if (dec[0]) adorno(ctx, dec[0], fx + fw - 10, fy + fw * 0.18, st ? 150 : 128, 0.18);
  if (dec[1]) adorno(ctx, dec[1], fx + 10, fy + fh - 30, st ? 112 : 96, -0.2);
  // nombre, precio, talles
  let y = fy + fh + (st ? 120 : 92); ctx.fillStyle = ink;
  const N = ajustar(ctx, o.nombre, W - M * 2, 2, '800', st ? 70 : 54, 38, FD);
  N.l.forEach((t, i) => ctx.fillText(t, W / 2, y + i * N.t * 1.05)); y += (N.l.length - 1) * N.t * 1.05;
  const precio = o.precio > 0 ? o.money(o.precio) + (o.porKg ? ' /kg' : '') : (o.consultar ? CONS : '');
  if (precio) { y += st ? 40 : 26; ctx.font = '800 ' + (st ? 76 : 62) + 'px ' + FD; const pw = ctx.measureText(precio).width + 70, ph = st ? 112 : 92; ctx.fillStyle = cd; rr(ctx, W / 2 - pw / 2, y, pw, ph, ph / 2); ctx.fill(); ctx.fillStyle = cdi; ctx.fillText(precio, W / 2, y + ph * 0.72); y += ph; }
  if (o.talles && o.talles.length) { y += st ? 62 : 46; ctx.fillStyle = ink; ctx.globalAlpha = 0.85; ctx.font = '700 ' + (st ? 34 : 28) + 'px ' + FD; ctx.fillText(lineas(ctx, 'Talles ' + o.talles.join(' · '), W - M * 2, 1)[0], W / 2, y); ctx.globalAlpha = 1; }
  ctx.fillStyle = ink; ctx.globalAlpha = 0.85; ctx.font = 'italic 600 ' + (st ? 36 : 30) + 'px ' + FS;
  const pieT = pie(o, st, T.regalo && T.wa ? 'Ideal ' + T.wa : '');
  ctx.fillText(pieT, W / 2, st ? Math.max(y + 90, H - 300) : H - 38); ctx.globalAlpha = 1; ctx.textAlign = 'left';
}


// ======================= Variantes: Navidad (4) y Cocina (6) =======================
// Se eligen desde una grilla de miniaturas cuando la pestaña es 🎄 Navidad o 🍽️ Cocina.
const FA = '"Anton", Impact, "Arial Narrow", sans-serif', FC = '"Caveat", "Comic Sans MS", cursive', FM = '"Courier Prime", "Courier New", monospace',
  FL = '"Lobster", Georgia, serif', FN = '"Monoton", Impact, sans-serif', FP = '"Playfair Display", Georgia, "Times New Roman", serif';
export const VAR = {
  navidad: [['nv-feliz', '¡Feliz Navidad!', 'Reservá el tuyo 📞'], ['nv-estilo', 'Con estilo', '¡Pedí el tuyo! 💬'], ['nv-especial', 'Edición especial', 'Consultanos ↗'], ['nv-ya', '¡Probalo ya!', '¡Reservas limitadas! 🏃']],
  // Ropa, calzado y los demás rubros: primero los dos de regalo, después los cuatro de siempre.
  navidadR: [['nv-regalo', 'El regalo ideal', 'Pedilo por mensaje 💬'], ['nv-urbana', 'Navidad urbana', 'Consultanos por DM / WhatsApp']],
  ropa: [['ro-lookbook', 'Lookbook', 'Catálogo exclusivo · pedilo por mensaje'], ['ro-street', 'Streetwear', 'Pedilo por WhatsApp →'], ['ro-sale', 'Sale', '¡Corré que vuelan! 🏃']],
  almacen: [['al-frescos', 'Frescos', 'Pedilo por WhatsApp 🛵'], ['al-combo', 'Combo', 'Pedilo por WhatsApp 💬'], ['al-promo', 'Promo relámpago', '¡Aprovechá, solo por hoy! ⚡']],
  promo: [['pr-combo', 'Combo', 'Pedila por WhatsApp 💬'], ['pr-flash', 'Relámpago', '¡Aprovechala! ⚡'], ['pr-ticket', 'Cupón', 'Pedila por mensaje 💬']],
  promoC: [['pr-off', 'Grande', 'Pedí por WhatsApp 💬'], ['pr-ticket', 'Cupón', 'Pedila por mensaje 💬']],
  cocina: [['ck-antojo', 'Antojo', 'Pedilo desde el catálogo ↑'], ['ck-combo', 'Combo', 'Lo quiero'], ['ck-mantel', 'Mantel', 'Reservá el tuyo'], ['ck-pizarra', 'Pizarra', 'Pedí por WhatsApp'], ['ck-comanda', 'Comanda', 'Armá tu pedido en el catálogo'], ['ck-abierto', 'Abierto', 'Hacé tu pedido']]
};
const ctaDe = (v) => { for (const k in VAR) { const x = VAR[k].find((y) => y[0] === v); if (x) return x[2]; } return ''; };
function semilla(n) { let k = n || 7; return () => { k = (k * 9301 + 49297) % 233280; return k / 233280; }; }
function precioT(o) { return o.precio > 0 ? o.money(o.precio) + (o.porKg ? ' /kg' : '') : (o.consultar ? CONS : ''); }
function cabecera(ctx, o, x, y, ink, borde, d) {
  d = d || 72; let lx = x; if (o._lg) { logoCirc(ctx, o._lg, x, y, d, borde); lx = x + d + 20; }
  ctx.fillStyle = ink; ctx.font = '800 ' + Math.round(d * 0.46) + 'px ' + FD; ctx.textAlign = 'left';
  ctx.fillText(lineas(ctx, o.tienda || '', 620, 1)[0] || '', lx, y + d * 0.64);
}
function circFoto(ctx, img, cx, cy, r, fondo) {
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  if (img) cover(ctx, img, cx - r, cy - r, r * 2, r * 2); else { ctx.fillStyle = fondo || 'rgba(255,255,255,.2)'; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); }
  ctx.restore();
}
function estrella(ctx, x, y, r, c, puntas, interior) {
  puntas = puntas || 5; interior = interior || 0.45; ctx.save(); ctx.fillStyle = c; ctx.beginPath();
  for (let i = 0; i < puntas * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / puntas, rr2 = i % 2 ? r * interior : r; ctx.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
  ctx.closePath(); ctx.fill(); ctx.restore();
}
function pastilla(ctx, txt, cx, y, font, fill, ink, padX, h) {
  ctx.font = font; const w = ctx.measureText(txt).width + padX * 2; ctx.fillStyle = fill; rr(ctx, cx - w / 2, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, cx, y + h / 2 + 2); ctx.textBaseline = 'alphabetic'; return w;
}
function boton(ctx, txt, W, y, fill, ink) { ctx.font = '800 38px ' + FD; const w = Math.min(W - 128, ctx.measureText(txt).width + 120), h = 92; ctx.fillStyle = fill; rr(ctx, (W - w) / 2, y, w, h, h / 2); ctx.fill(); ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.fillText(txt, W / 2, y + 60); }
function centrado(ctx, txt, W, y, font, ink, max, lh) {
  ctx.textAlign = 'center'; ctx.fillStyle = ink; ctx.font = font; const l = lineas(ctx, txt, W - 128, max || 2);
  l.forEach((t, i) => ctx.fillText(t, W / 2, y + i * (lh || 60))); return l.length;
}
function pieV(o, v, st) { return o.wa ? pie(o, st) : (o.consultar ? 'Consultanos por mensaje 💬' : ctaDe(v)); }

// ---------- NAVIDAD ----------
function nvFeliz(ctx, W, H, o, img, st) {
  const T = o.tema || {}, g = ctx.createRadialGradient(W / 2, H * 0.4, 60, W / 2, H * 0.45, H * 0.8); g.addColorStop(0, '#1f5a3a'); g.addColorStop(1, '#0a2617');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); const rnd = semilla(11), oro = '#E9C46A';
  ctx.globalAlpha = 0.5; for (let i = 0; i < 46; i++) estrella(ctx, rnd() * W, rnd() * H, 4 + rnd() * 9, oro, 4, 0.3); ctx.globalAlpha = 1;
  // guirnalda de luces y dos estrellas colgando
  ctx.strokeStyle = 'rgba(233,196,106,.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 16); ctx.quadraticCurveTo(W / 2, 80, W, 16); ctx.stroke();
  for (let i = 1; i < 12; i++) { const t = i / 12, x = W * t, y = 16 + 2 * 64 * t * (1 - t); ctx.fillStyle = ['#ffd166', '#ef476f', '#06d6a0', '#fff3b0'][i % 4]; ctx.beginPath(); ctx.arc(x, y + 10, 9, 0, Math.PI * 2); ctx.fill(); }
  [[W - 150, st ? 250 : 170], [W - 70, st ? 200 : 140]].forEach((p) => { ctx.strokeStyle = 'rgba(233,196,106,.6)'; ctx.beginPath(); ctx.moveTo(p[0], 0); ctx.lineTo(p[0], p[1] - 26); ctx.stroke(); estrella(ctx, p[0], p[1], 26, oro); });
  const top = st ? 130 : 92; cabecera(ctx, o, 64, top, '#F4E1A6', oro, 58);
  ctx.textAlign = 'center'; ctx.fillStyle = oro; const TT = ajustar(ctx, T.titulo || '¡Feliz Navidad!', W - 220, 1, 'italic 700', st ? 96 : 80, 50, FP);
  const ty = top + (st ? 180 : 130); ctx.fillText(TT.l[0], W / 2, ty);
  const r = st ? 320 : 220, cy = ty + 50 + r + (st ? 40 : 10);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 40; ctx.fillStyle = '#0a2617'; ctx.beginPath(); ctx.arc(W / 2, cy, r + 22, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  circFoto(ctx, img, W / 2, cy, r); ctx.strokeStyle = oro; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(W / 2, cy, r + 14, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(W / 2, cy, r + 32, 0, Math.PI * 2); ctx.stroke();
  adorno(ctx, '🌲', W / 2 - r * 0.92, cy + r * 0.62, st ? 110 : 84, -0.3); adorno(ctx, '🎁', W / 2 + r * 0.9, cy + r * 0.7, st ? 100 : 76, 0.2);
  let y = cy + r + (st ? 130 : 96); const n = centrado(ctx, o.nombre, W, y, '800 ' + (st ? 66 : 52) + 'px ' + FD, '#F4E1A6', 2, st ? 72 : 58); y += (n - 1) * (st ? 72 : 58);
  const pr = precioT(o); if (pr) { y += st ? 40 : 26; pastilla(ctx, pr, W / 2, y, '800 ' + (st ? 60 : 48) + 'px ' + FD, oro, '#0a2617', 44, st ? 100 : 80); y += st ? 100 : 80; }
  ctx.globalAlpha = 0.9; centrado(ctx, pieV(o, 'nv-feliz', st), W, st ? Math.max(y + 110, H - 250) : H - 40, '600 ' + (st ? 40 : 32) + 'px ' + FD, '#fff', 1); ctx.globalAlpha = 1;
}
function nvEstilo(ctx, W, H, o, img, st) {
  ctx.fillStyle = '#F5EFE6'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(160,150,140,.18)'; ctx.lineWidth = 3; const rnd = semilla(5);
  for (let i = 0; i < 9; i++) { ctx.beginPath(); const y0 = rnd() * H; ctx.moveTo(-20, y0); ctx.bezierCurveTo(W * 0.3, y0 + 120 * (rnd() - 0.5), W * 0.6, y0 + 200 * (rnd() - 0.5), W + 20, y0 + 160 * (rnd() - 0.5)); ctx.stroke(); }
  const top = st ? 120 : 60, ink = '#2B2118', oro = '#C9A45C', rojo = '#B3261E'; cabecera(ctx, o, 64, top, ink, '#fff', 64);
  ctx.textAlign = 'center'; ctx.fillStyle = ink; const ty = top + (st ? 200 : 150); const TT = ajustar(ctx, 'Navidad con estilo', W - 240, 1, '700', st ? 82 : 70, 46, FP);
  ctx.fillText(TT.l[0], W / 2 - 30, ty); adorno(ctx, '⭐', W / 2 + ctx.measureText(TT.l[0]).width / 2 + 10, ty - TT.t * 0.32, TT.t * 0.8, 0);
  const fw = st ? 740 : 600, fh = st ? 800 : 560, fx = (W - fw) / 2, fy = ty + (st ? 80 : 56);
  ctx.save(); ctx.translate(W / 2, fy + fh / 2); ctx.rotate(0.05); ctx.strokeStyle = oro; ctx.lineWidth = 5; ctx.strokeRect(-fw / 2 - 30, -fh / 2 - 26, fw + 60, fh + 52); ctx.restore();
  ctx.save(); ctx.translate(W / 2, fy + fh / 2); ctx.rotate(-0.035); ctx.shadowColor = 'rgba(60,40,20,.3)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18; ctx.fillStyle = '#fff'; ctx.fillRect(-fw / 2, -fh / 2, fw, fh); ctx.shadowColor = 'transparent';
  ctx.beginPath(); ctx.rect(-fw / 2 + 14, -fh / 2 + 14, fw - 28, fh - 28); ctx.clip(); if (img) cover(ctx, img, -fw / 2 + 14, -fh / 2 + 14, fw - 28, fh - 28); ctx.restore();
  ctx.save(); ctx.translate(W / 2, fy + fh / 2); ctx.rotate(-0.035); ctx.strokeStyle = ink; ctx.lineWidth = 6; ctx.strokeRect(-fw / 2, -fh / 2, fw, fh); ctx.restore();
  const pr = precioT(o); if (pr) { ctx.save(); ctx.translate(fx + fw - 40, fy + fh - 40); ctx.rotate(-0.035); pastilla(ctx, pr, -60, -30, '800 ' + (st ? 46 : 40) + 'px ' + FD, rojo, '#fff', 30, st ? 76 : 66); ctx.restore(); }
  let y = fy + fh + (st ? 140 : 110); const n = centrado(ctx, o.nombre, W, y, '700 ' + (st ? 66 : 54) + 'px ' + FP, ink, 2, st ? 74 : 60); y += (n - 1) * (st ? 74 : 60);
  if (o.talles && o.talles.length) { y += 56; centrado(ctx, 'Talles ' + o.talles.join(' · '), W, y, '700 32px ' + FD, ink, 1); }
  ctx.globalAlpha = 0.85; centrado(ctx, pieV(o, 'nv-estilo', st), W, st ? Math.max(y + 110, H - 250) : H - 40, 'italic 600 ' + (st ? 40 : 32) + 'px ' + FP, ink, 1); ctx.globalAlpha = 1;
}
function nvEspecial(ctx, W, H, o, img, st) {
  const g = ctx.createRadialGradient(W / 2, H * 0.42, 40, W / 2, H * 0.45, H * 0.75); g.addColorStop(0, '#242424'); g.addColorStop(1, '#070707'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const rnd = semilla(23); for (let i = 0; i < 70; i++) { ctx.globalAlpha = 0.15 + rnd() * 0.5; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 1 + rnd() * 2.5, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 0.8; for (let i = 0; i < 6; i++) estrella(ctx, rnd() * W, rnd() * H, 10 + rnd() * 12, '#fff', 4, 0.18); ctx.globalAlpha = 1;
  const top = st ? 120 : 60; cabecera(ctx, o, 64, top, '#fff', '#fff', 64);
  const ty = top + (st ? 200 : 150); ctx.fillStyle = '#fff'; ctx.font = '800 ' + (st ? 62 : 52) + 'px ' + FP; const w0 = espaciado(ctx, 'EDICIÓN ESPECIAL', W / 2 - 34, ty, 6, 'center');
  adorno(ctx, '🎁', W / 2 - 34 + w0 / 2 + 50, ty - 20, st ? 60 : 50, 0);
  const fs = st ? 720 : 560, fx = (W - fs) / 2, fy = ty + (st ? 80 : 56);
  ctx.save(); ctx.shadowColor = 'rgba(255,255,255,.35)'; ctx.shadowBlur = 60; ctx.fillStyle = '#fff'; ctx.fillRect(fx - 14, fy - 14, fs + 28, fs + 28); ctx.restore();
  ctx.fillStyle = '#111'; ctx.fillRect(fx, fy, fs, fs); if (img) { ctx.save(); ctx.beginPath(); ctx.rect(fx, fy, fs, fs); ctx.clip(); cover(ctx, img, fx, fy, fs, fs); ctx.restore(); }
  let y = fy + fs + (st ? 130 : 96); const n = centrado(ctx, o.nombre, W, y, '700 ' + (st ? 64 : 52) + 'px ' + FD, '#fff', 2, st ? 72 : 58); y += (n - 1) * (st ? 72 : 58);
  const pr = precioT(o); if (pr) { y += st ? 84 : 66; centrado(ctx, pr, W, y, '600 ' + (st ? 60 : 50) + 'px ' + FD, '#fff', 1); }
  ctx.globalAlpha = 0.85; centrado(ctx, pieV(o, 'nv-especial', st), W, st ? Math.max(y + 110, H - 250) : H - 40, '600 ' + (st ? 40 : 32) + 'px ' + FD, '#fff', 1); ctx.globalAlpha = 1;
}
function nvYa(ctx, W, H, o, img, st) {
  const T = o.tema || {}, g = ctx.createRadialGradient(W / 2, H * 0.42, 80, W / 2, H * 0.5, H * 0.8); g.addColorStop(0, '#D7262B'); g.addColorStop(1, '#7A0A0E');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); const rnd = semilla(31); ctx.globalAlpha = 0.25; for (let i = 0; i < 40; i++) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 2 + rnd() * 5, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1;
  const top = st ? 120 : 56; cabecera(ctx, o, 64, top, '#fff', '#fff', 60);
  const ty = top + (st ? 210 : 150); ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = '900 ' + (st ? 96 : 80) + 'px ' + FD;
  ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 14; ctx.fillText('¡PROBALO YA!', W / 2, ty); ctx.shadowBlur = 0;
  const R = st ? 360 : 260, cx = W / 2, cy = ty + 70 + R + (st ? 30 : 0);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 40; ctx.fillStyle = '#7A0A0E'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  // aro de bastón de caramelo
  const seg = 48, lw = st ? 38 : 30; for (let i = 0; i < seg; i++) { ctx.strokeStyle = ['#ffffff', '#E63946', '#F4C430'][i % 3]; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(cx, cy, R - lw / 2, i * Math.PI * 2 / seg, (i + 1) * Math.PI * 2 / seg + 0.01); ctx.stroke(); }
  circFoto(ctx, img, cx, cy, R - lw - 6, '#9b1116');
  if (T.cuenta) { ctx.save(); ctx.translate(cx + R * 0.78, cy - R * 0.86); ctx.rotate(0.16); ctx.font = '900 ' + (st ? 40 : 34) + 'px ' + FD; const l = T.cuenta.replace(/^Faltan /, 'Faltan\n').split('\n');
    const w = Math.max.apply(null, l.map((x) => ctx.measureText(x).width)) + 56, h = l.length * (st ? 46 : 40) + 36; ctx.fillStyle = '#fff'; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.setLineDash([16, 10]); ctx.strokeStyle = '#E63946'; ctx.lineWidth = 6; ctx.strokeRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16); ctx.setLineDash([]);
    ctx.fillStyle = '#B3171C'; ctx.textAlign = 'center'; l.forEach((x, i) => ctx.fillText(x, 0, -h / 2 + 18 + (i + 1) * (st ? 46 : 40) - 6)); ctx.restore(); }
  let y = cy + R + (st ? 120 : 90); const n = centrado(ctx, o.nombre, W, y, '800 ' + (st ? 66 : 54) + 'px ' + FD, '#FFD23F', 2, st ? 72 : 60); y += (n - 1) * (st ? 72 : 60);
  const pr = precioT(o); if (pr) { y += st ? 36 : 24; const h = st ? 104 : 84, w = pastilla(ctx, pr, W / 2 - 30, y, '900 ' + (st ? 62 : 50) + 'px ' + FD, '#FFD23F', '#7A0A0E', 44, h);
    ctx.fillStyle = '#E63946'; ctx.beginPath(); ctx.arc(W / 2 - 30 + w / 2 + h * 0.42, y + h / 2, h * 0.42, 0, Math.PI * 2); ctx.fill(); estrella(ctx, W / 2 - 30 + w / 2 + h * 0.42, y + h / 2, h * 0.24, '#FFD23F'); y += h; }
  centrado(ctx, pieV(o, 'nv-ya', st), W, st ? Math.max(y + 110, H - 250) : H - 40, '700 ' + (st ? 40 : 32) + 'px ' + FD, '#fff', 1);
}

// ---------- NAVIDAD para ropa, calzado y los demás rubros ----------
function tallesTxt(t) { if (!t || !t.length) return ''; const n = t.map(Number); return n.every((x) => !isNaN(x)) && t.length > 2 ? 'Talles: ' + Math.min.apply(null, n) + ' - ' + Math.max.apply(null, n) : 'Talles: ' + t.join(' · '); }
function copo(ctx, x, y, r, c, a) {
  ctx.save(); ctx.translate(x, y); ctx.strokeStyle = c; ctx.globalAlpha = a; ctx.lineWidth = Math.max(2, r / 9); ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r); ctx.moveTo(0, -r * 0.55); ctx.lineTo(-r * 0.25, -r * 0.8); ctx.moveTo(0, -r * 0.55); ctx.lineTo(r * 0.25, -r * 0.8); ctx.stroke(); }
  ctx.restore();
}
function estrellaLinea(ctx, x, y, r, c, a) {
  ctx.save(); ctx.strokeStyle = c; ctx.globalAlpha = a; ctx.lineWidth = 2.5; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const an = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(an) * rr2, y + Math.sin(an) * rr2); }
  ctx.closePath(); ctx.stroke(); ctx.restore();
}
function nvRegalo(ctx, W, H, o, img, st) {
  const T = o.tema || {}, g = ctx.createRadialGradient(W / 2, H * 0.4, 60, W / 2, H * 0.45, H * 0.8); g.addColorStop(0, '#11452b'); g.addColorStop(1, '#05200f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); const oro = '#D8B76A', rnd = semilla(41);
  for (let i = 0; i < 34; i++) { ctx.globalAlpha = 0.1 + rnd() * 0.22; ctx.fillStyle = rnd() > 0.5 ? oro : '#ffffff'; ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 2 + rnd() * 6, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1;
  const lado = () => (rnd() > 0.5 ? W - 20 - rnd() * 50 : 20 + rnd() * 50);
  for (let i = 0; i < 8; i++) copo(ctx, lado(), 60 + rnd() * (H - 120), 22 + rnd() * 16, '#cfe3d6', 0.22);
  for (let i = 0; i < 8; i++) estrella(ctx, lado(), 60 + rnd() * (H - 120), 12 + rnd() * 14, oro, 4, 0.2);
  const top = st ? 150 : 76; ctx.textAlign = 'center';
  if (o._lg) { logoCirc(ctx, o._lg, W / 2 - 34, top - 58, 68, '#fff'); }
  ctx.fillStyle = '#fff'; ctx.font = '800 40px ' + FD; ctx.fillText(lineas(ctx, o.tienda || '', W - 160, 1)[0] || '', W / 2, top + (o._lg ? 56 : 0));
  const ty = top + (o._lg ? 56 : 0) + (st ? 150 : 110); ctx.fillStyle = '#fff'; const TT = ajustar(ctx, 'ESPECIAL NAVIDAD', W - 120, 1, '900', st ? 100 : 84, 50, FD); ctx.fillText(TT.l[0], W / 2, ty);
  ctx.fillStyle = oro; ctx.font = '400 ' + (st ? 80 : 64) + 'px ' + FP; const sub = 'El regalo ideal', sw = ctx.measureText(sub).width; ctx.fillText(sub, W / 2 - (st ? 40 : 32), ty + (st ? 100 : 80));
  adorno(ctx, '🎁', W / 2 - (st ? 40 : 32) + sw / 2 + (st ? 56 : 46), ty + (st ? 72 : 56), st ? 72 : 58, 0);
  const pw = W - 180, ph = st ? 860 : 560, px = 90, py = ty + (st ? 170 : 130);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 16; ctx.fillStyle = '#fff'; rr(ctx, px - 14, py - 14, pw + 28, ph + 28, 40); ctx.fill(); ctx.restore();
  ctx.save(); rr(ctx, px, py, pw, ph, 28); ctx.clip(); if (img) cover(ctx, img, px, py, pw, ph); else { ctx.fillStyle = '#e9e4dc'; ctx.fillRect(px, py, pw, ph); } ctx.restore();
  if (T.cuenta) { ctx.font = '800 ' + (st ? 36 : 30) + 'px ' + FD; const cw = ctx.measureText(T.cuenta).width + 56, ch = st ? 72 : 60; ctx.fillStyle = '#B3261E'; rr(ctx, px + pw - cw + 10, py - ch / 2 - 10, cw, ch, ch / 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(T.cuenta, px + pw - cw / 2 + 10, py - 10 + (st ? 13 : 11)); }
  let y = py + ph + (st ? 120 : 90); const n = centrado(ctx, o.nombre, W, y, '800 ' + (st ? 66 : 54) + 'px ' + FD, '#fff', 2, st ? 72 : 60); y += (n - 1) * (st ? 72 : 60);
  const pr = precioT(o); if (pr) { y += st ? 34 : 24; ctx.font = '900 ' + (st ? 70 : 56) + 'px ' + FD; const w = ctx.measureText(pr).width + 90, h = st ? 112 : 92; ctx.fillStyle = '#fff'; rr(ctx, W / 2 - w / 2, y, w, h, 22); ctx.fill(); ctx.strokeStyle = '#B3261E'; ctx.lineWidth = 7; rr(ctx, W / 2 - w / 2 + 4, y + 4, w - 8, h - 8, 18); ctx.stroke();
    ctx.fillStyle = '#C9A24E'; ctx.fillText(pr, W / 2, y + h * 0.73); y += h; }
  const tl = tallesTxt(o.talles); if (tl) { y += st ? 66 : 52; centrado(ctx, tl, W, y, '600 ' + (st ? 36 : 30) + 'px ' + FD, '#fff', 1); }
  centrado(ctx, pieV(o, 'nv-regalo', st), W, st ? Math.max(y + 120, H - 230) : H - 36, '600 ' + (st ? 40 : 32) + 'px ' + FD, oro, 1);
}
function nvUrbana(ctx, W, H, o, img, st) {
  let g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b1626'); g.addColorStop(0.55, '#0a1220'); g.addColorStop(1, '#141018'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const rnd = semilla(53), cols = ['255,170,80', '255,210,120', '120,200,255', '255,120,90', '255,240,200'];
  for (let i = 0; i < 46; i++) { const x = rnd() * W, y = H * (0.25 + rnd() * 0.75), r = 20 + rnd() * 70, c = cols[Math.floor(rnd() * cols.length)], a = 0.08 + rnd() * 0.22;
    const b = ctx.createRadialGradient(x, y, 0, x, y, r); b.addColorStop(0, 'rgba(' + c + ',' + a + ')'); b.addColorStop(0.7, 'rgba(' + c + ',' + a * 0.6 + ')'); b.addColorStop(1, 'rgba(' + c + ',0)'); ctx.fillStyle = b; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
  const oro = '#D9B56C', top = st ? 150 : 76; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  const TT = ajustar(ctx, 'NAVIDAD URBANA', W - 110, 1, '500', st ? 104 : 86, 50, FD); ctx.fillText(TT.l[0], W / 2, top + TT.t * 0.8);
  ctx.globalAlpha = 0.92; ctx.font = '400 ' + (st ? 50 : 42) + 'px ' + FD; ctx.fillText('Edición especial fiestas', W / 2, top + TT.t * 0.8 + (st ? 80 : 64)); ctx.globalAlpha = 1;
  const cx = 110, cw = W - 220, cy = top + TT.t * 0.8 + (st ? 160 : 120), ps0 = cw - 80, ph0 = st ? ps0 : ps0 * 0.6;
  ctx.font = '800 ' + (st ? 60 : 48) + 'px ' + FD; const nL = lineas(ctx, o.nombre, W - 128, 2).length, pr0 = precioT(o), tl0 = tallesTxt(o.talles);
  const chh = 40 + ph0 + (st ? 100 : 76) + (st ? 84 : 64) + (nL - 1) * (st ? 66 : 54) + (pr0 ? (st ? 34 : 22) + (st ? 108 : 86) : 0) + (tl0 ? (st ? 60 : 46) : 0) + (st ? 56 : 40);
  [[cx - 40, cy + 60, 46], [cx + cw + 36, cy + 130, 38], [cx - 30, cy + chh * 0.55, 34], [cx + cw + 30, cy + chh * 0.7, 44]].forEach((p, i) => (i % 2 ? copo : (c, x, y, r, col, a) => estrellaLinea(c, x, y, r, col, a))(ctx, p[0], p[1], p[2], oro, 0.75));
  copo(ctx, cx + cw + 40, cy + chh * 0.35, 30, oro, 0.6); estrella(ctx, cx + cw + 10, cy - 20, 16, oro, 4, 0.2); estrella(ctx, cx - 10, cy + chh * 0.85, 14, oro, 4, 0.2);
  ctx.save(); ctx.fillStyle = 'rgba(20,24,34,.55)'; rr(ctx, cx, cy, cw, chh, 30); ctx.fill(); ctx.strokeStyle = 'rgba(217,181,108,.75)'; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
  const ps = cw - 80, px = cx + 40, py = cy + 40, ph = ph0;
  ctx.fillStyle = '#fff'; rr(ctx, px - 10, py - 10, ps + 20, ph + 20, 28); ctx.fill(); ctx.save(); rr(ctx, px, py, ps, ph, 22); ctx.clip(); if (img) cover(ctx, img, px, py, ps, ph); ctx.restore();
  let y = py + ph + (st ? 100 : 76); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '400 ' + (st ? 42 : 34) + 'px ' + FD; ctx.fillText(lineas(ctx, o.tienda || '', cw - 60, 1)[0] || '', W / 2, y);
  y += st ? 84 : 64; const n = centrado(ctx, o.nombre, W, y, '800 ' + (st ? 60 : 48) + 'px ' + FD, '#fff', 2, st ? 66 : 54); y += (n - 1) * (st ? 66 : 54);
  const pr = precioT(o); if (pr) { y += st ? 34 : 22; ctx.font = '800 ' + (st ? 66 : 52) + 'px ' + FD; const w = ctx.measureText(pr).width + 110, h = st ? 108 : 86; const gg = ctx.createLinearGradient(W / 2 - w / 2, 0, W / 2 + w / 2, 0); gg.addColorStop(0, '#a98549'); gg.addColorStop(0.5, '#e8cf8e'); gg.addColorStop(1, '#a98549');
    ctx.fillStyle = gg; rr(ctx, W / 2 - w / 2, y, w, h, h / 2); ctx.fill(); ctx.fillStyle = '#1a1408'; ctx.fillText(pr, W / 2, y + h * 0.72); y += h; }
  const tl = tallesTxt(o.talles); if (tl) { y += st ? 60 : 46; centrado(ctx, tl.replace('Talles: ', 'Talles '), W, y, '500 ' + (st ? 34 : 28) + 'px ' + FD, '#fff', 1); }
  const fy = st ? Math.max(cy + chh + 110, H - 260) : Math.min(H - 84, Math.max(cy + chh + 64, H - 110)); ctx.fillStyle = '#fff';
  if (o.wa || o.consultar) centrado(ctx, pieV(o, 'nv-urbana', st), W, fy + 40, '700 ' + (st ? 40 : 32) + 'px ' + FD, '#fff', 1);
  else { ctx.font = '800 ' + (st ? 44 : 34) + 'px ' + FD; const t1 = '¡Regalo ideal!'; ctx.fillText(t1, W / 2 + 26, fy); adorno(ctx, '🎁', W / 2 + 26 - ctx.measureText(t1).width / 2 - 34, fy - 14, st ? 44 : 34, 0); centrado(ctx, 'Consultanos por DM / WhatsApp', W, fy + (st ? 58 : 44), '700 ' + (st ? 40 : 30) + 'px ' + FD, '#fff', 1); }
}

// ---------- RUBROS: ropa y calzado (Lookbook, Streetwear, Sale) y almacén (Frescos, Combo, Promo relámpago) ----------
// Cada estilo (Minimal, Moderno, Impacto) suma un diseño del rubro, que viene elegido; el de siempre queda como "Clásico".
const RUB = { ropa: { minimal: 'ro-lookbook', moderno: 'ro-street', impacto: 'ro-sale' }, almacen: { minimal: 'al-frescos', moderno: 'al-combo', impacto: 'al-promo' } };
const VTX = { 'ro-lookbook': '✨ Nuevo en el catálogo', 'ro-street': '🔥 ¡Nuevo ingreso!', 'ro-sale': '⚠️ ¡Últimas unidades en SALE!', 'al-frescos': '🥬 Fresco del día', 'al-combo': '🍯 ¡Combo ahorro!', 'al-promo': '⚡ ¡Promo relámpago! Solo por hoy' };
function precioK(o) { return o.precio > 0 ? o.money(o.precio) + (o.porKg ? ' x kg' : '') : (o.consultar ? CONS : ''); }
function antesDe(o) { return o.precio > 0 && o.antes > o.precio ? o.antes : 0; }
function sonPares(o) { return !!(o.talles && o.talles.length && o.talles.every((t) => !isNaN(Number(t)))); }
// "Antes $70.000" centrado, con el monto tachado.
function tachado(ctx, o, cx, y, tam, ink) {
  const a = 'Antes ', m = o.money(antesDe(o)); ctx.font = '600 ' + tam + 'px ' + FD; const wa = ctx.measureText(a).width, wm = ctx.measureText(m).width, x0 = cx - (wa + wm) / 2;
  ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.fillText(a, x0, y); ctx.fillText(m, x0 + wa, y);
  ctx.strokeStyle = ink; ctx.lineWidth = Math.max(3, tam / 11); ctx.beginPath(); ctx.moveTo(x0 + wa - 4, y - tam * 0.32); ctx.lineTo(x0 + wa + wm + 4, y - tam * 0.32); ctx.stroke(); ctx.textAlign = 'center';
}
// Logo y nombre de la tienda centrados en una línea.
function marcaCentro(ctx, o, W, y, ink, tam) {
  ctx.font = '800 ' + tam + 'px ' + FD; const t = lineas(ctx, o.tienda || '', W - 260, 1)[0] || '', d = Math.round(tam * 1.6), tw = ctx.measureText(t).width, gw = (o._lg ? d + 18 : 0) + tw;
  let x = (W - gw) / 2; if (o._lg) { logoCirc(ctx, o._lg, x, y - d * 0.68, d, null); x += d + 18; }
  ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.fillText(t, x, y); ctx.textAlign = 'center';
}

function roLookbook(ctx, W, H, o, img, st) {
  const ink = '#1b1a18'; ctx.fillStyle = '#F2EFE9'; ctx.fillRect(0, 0, W, H);
  const M = 100, top = st ? 170 : 84; marcaCentro(ctx, o, W, top, ink, st ? 42 : 36);
  const fx = M, fw = W - M * 2, fy = top + (st ? 56 : 44), fh = st ? 1040 : 720;
  ctx.fillStyle = '#fff'; ctx.fillRect(fx, fy, fw, fh); ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.strokeRect(fx + 1.5, fy + 1.5, fw - 3, fh - 3);
  if (img) { ctx.save(); ctx.beginPath(); ctx.rect(fx + 20, fy + 20, fw - 40, fh - 40); ctx.clip(); cover(ctx, img, fx + 20, fy + 20, fw - 40, fh - 40); ctx.restore(); }
  let y = fy + fh + (st ? 110 : 88); const n = centrado(ctx, o.nombre, W, y, '800 ' + (st ? 62 : 52) + 'px ' + FD, ink, 2, st ? 70 : 60); y += (n - 1) * (st ? 70 : 60) + (st ? 104 : 86);
  const pr = precioK(o), tz = o.talles || [], s = st ? 64 : 56, fp = '800 ' + (st ? 64 : 54) + 'px ' + FD, ft = '700 ' + (st ? 30 : 26) + 'px ' + FD;
  ctx.font = fp; const pw = pr ? ctx.measureText(pr).width : 0; ctx.font = ft;
  const bws = tz.map((t) => Math.max(s, ctx.measureText(String(t)).width + 24)), bw = bws.reduce((a, b) => a + b, 0) + Math.max(0, tz.length - 1) * 10, tot = pw + (pr && tz.length ? 40 : 0) + bw;
  const caja = (x) => { const cy = y - (st ? 64 : 54) * 0.36; tz.forEach((t, i) => { ctx.strokeStyle = ink; ctx.lineWidth = 2.5; rr(ctx, x, cy - s / 2, bws[i], s, 9); ctx.stroke(); ctx.font = ft; ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.fillText(String(t), x + bws[i] / 2, cy + s * 0.17); x += bws[i] + 10; }); };
  if (tot <= W - M * 2) { let x = (W - tot) / 2; if (pr) { ctx.font = fp; ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.fillText(pr, x, y); x += pw + 40; } caja(x); }
  else { if (pr) centrado(ctx, pr, W, y, fp, ink, 1); if (tz.length) { y += st ? 64 : 52; centrado(ctx, tallesTxt(tz), W, y, '600 ' + (st ? 32 : 28) + 'px ' + FD, ink, 1); } }
  if (antesDe(o)) { y += st ? 62 : 50; tachado(ctx, o, W / 2, y, st ? 32 : 28, '#8a8580'); }
  ctx.globalAlpha = 0.65; centrado(ctx, pieV(o, 'ro-lookbook', st), W, st ? Math.max(y + 130, H - 250) : H - 46, '600 ' + (st ? 32 : 26) + 'px ' + FD, ink, 1); ctx.globalAlpha = 1;
}
function roStreet(ctx, W, H, o, img, st) {
  ctx.fillStyle = '#121212'; ctx.fillRect(0, 0, W, H); const rnd = semilla(17), lima = '#C8F53A';
  ctx.fillStyle = 'rgba(255,255,255,.04)'; for (let i = 0; i < 1400; i++) ctx.fillRect(rnd() * W, rnd() * H, 2, 2);
  const px = st ? 110 : 170, pw = W - px * 2, py = st ? 230 : 90, ph = st ? 900 : 600;
  ctx.fillStyle = '#fff'; rr(ctx, px - 12, py - 12, pw + 24, ph + 24, 46); ctx.fill();
  ctx.save(); rr(ctx, px, py, pw, ph, 36); ctx.clip(); if (img) cover(ctx, img, px, py, pw, ph); else { ctx.fillStyle = '#2a2a2a'; ctx.fillRect(px, py, pw, ph); } ctx.restore();
  ctx.font = '900 ' + (st ? 34 : 30) + 'px ' + FD; const et = 'NUEVO INGRESO', ew = ctx.measureText(et).width + 56; pastilla(ctx, et, px + pw - ew / 2 - 20, py + 22, ctx.font, lima, '#111', 28, st ? 74 : 64);
  let y = py + ph + (st ? 110 : 92); ctx.globalAlpha = 0.9; centrado(ctx, o.tienda || '', W, y, '700 ' + (st ? 46 : 40) + 'px ' + FD, '#fff', 1); ctx.globalAlpha = 1;
  y += st ? 78 : 64; const n = centrado(ctx, o.nombre, W, y, '800 ' + (st ? 64 : 54) + 'px ' + FD, '#fff', 2, st ? 72 : 60); y += (n - 1) * (st ? 72 : 60);
  const pr = precioK(o); if (pr) { y += st ? 46 : 34; const h = st ? 96 : 80; pastilla(ctx, pr, W / 2, y, '900 ' + (st ? 58 : 48) + 'px ' + FD, '#fff', '#111', 40, h); y += h; }
  if (antesDe(o)) { y += st ? 58 : 46; tachado(ctx, o, W / 2, y, st ? 32 : 28, 'rgba(255,255,255,.7)'); }
  const tl = tallesTxt(o.talles); if (tl) { y += st ? 58 : 46; ctx.globalAlpha = 0.85; centrado(ctx, tl, W, y, '600 ' + (st ? 32 : 28) + 'px ' + FD, '#fff', 1); ctx.globalAlpha = 1; }
  const t = pieV(o, 'ro-street', st);
  if (st) { const by = Math.max(y + 70, H - 380); ctx.fillStyle = lima; ctx.fillRect(0, by, W, 110); centrado(ctx, t, W, by + 70, '800 40px ' + FD, '#111', 1); }
  else { ctx.fillStyle = lima; ctx.fillRect(0, H - 96, W, 96); centrado(ctx, t, W, H - 34, '800 36px ' + FD, '#111', 1); }
}
function roSale(ctx, W, H, o, img, st) {
  ctx.fillStyle = '#0d0d0d'; ctx.fillRect(0, 0, W, H); const amar = '#FFD400', rojo = '#E3262F';
  ctx.textAlign = 'center'; ctx.font = '400 ' + (st ? 330 : 300) + 'px ' + FA; ctx.fillStyle = '#242424'; const step = st ? 300 : 272;
  for (let k = 0, yy = st ? 430 : 330; yy < H + step; yy += step, k++) ctx.fillText('SALE', W / 2 + (k % 2 ? 70 : -70), yy);
  const top = st ? 170 : 58, ph = st ? 78 : 66; pastilla(ctx, sonPares(o) ? '¡ÚLTIMOS PARES!' : '¡ÚLTIMAS UNIDADES!', W / 2, top, '900 ' + (st ? 40 : 34) + 'px ' + FD, amar, '#111', 34, ph);
  const r = st ? 320 : 262, cx = W / 2, cy = top + ph + (st ? 60 : 42) + r;
  ctx.fillStyle = amar; ctx.beginPath(); ctx.arc(cx, cy, r + 18, 0, Math.PI * 2); ctx.fill(); circFoto(ctx, img, cx, cy, r, '#333');
  const an = antesDe(o), et = an ? '-' + Math.round((1 - o.precio / an) * 100) + '%' : '¡LIQUIDACIÓN!';
  ctx.save(); ctx.translate(cx + r * 0.8, cy - r * 0.55); ctx.rotate(0.32); ctx.font = '900 ' + (st ? (an ? 52 : 34) : (an ? 46 : 30)) + 'px ' + FD;
  const tw = ctx.measureText(et).width + 70, th = st ? 96 : 84; ctx.fillStyle = rojo; ctx.beginPath(); ctx.moveTo(-tw / 2, 0); ctx.lineTo(-tw / 2 + 30, -th / 2); ctx.lineTo(tw / 2, -th / 2); ctx.lineTo(tw / 2, th / 2); ctx.lineTo(-tw / 2 + 30, th / 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#0d0d0d'; ctx.beginPath(); ctx.arc(-tw / 2 + 30, 0, 9, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(et, 14, 3); ctx.textBaseline = 'alphabetic'; ctx.restore();
  let y = cy + r + (st ? 104 : 86); const n = centrado(ctx, o.nombre, W, y, '700 ' + (st ? 46 : 38) + 'px ' + FD, '#fff', 2, st ? 54 : 46); y += (n - 1) * (st ? 54 : 46);
  y += st ? 128 : 104; ctx.font = '900 ' + (st ? 120 : 98) + 'px ' + FD; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#000'; ctx.lineWidth = 14; ctx.strokeText('¡SALE!', W / 2, y); ctx.fillStyle = amar; ctx.fillText('¡SALE!', W / 2, y);
  if (an) { y += st ? 66 : 54; tachado(ctx, o, W / 2, y, st ? 40 : 34, '#fff'); }
  const pr = precioK(o); if (pr) { y += st ? 30 : 22; const h = st ? 110 : 92; pastilla(ctx, pr, W / 2, y, '900 ' + (st ? 70 : 58) + 'px ' + FD, amar, '#111', 44, h); y += h; }
  const tl = tallesTxt(o.talles); if (tl) { y += st ? 62 : 48; ctx.globalAlpha = 0.85; centrado(ctx, tl, W, y, '600 ' + (st ? 32 : 28) + 'px ' + FD, '#fff', 1); ctx.globalAlpha = 1; }
  ctx.globalAlpha = 0.85; centrado(ctx, pieV(o, 'ro-sale', st), W, st ? Math.max(y + 100, H - 250) : Math.max(y + 60, H - 40), '700 ' + (st ? 34 : 28) + 'px ' + FD, '#fff', 1); ctx.globalAlpha = 1;
}
function alFrescos(ctx, W, H, o, img, st) {
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); const g = ctx.createRadialGradient(W / 2, 0, 40, W / 2, 0, W * 0.9); g.addColorStop(0, 'rgba(120,190,90,.16)'); g.addColorStop(1, 'rgba(120,190,90,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const top = st ? 160 : 56, h0 = st ? 74 : 64; if (o._lg) logoCirc(ctx, o._lg, 64, top - 4, h0 + 8, null);
  pastilla(ctx, 'Fresco del día 🌿', W / 2, top, '700 ' + (st ? 34 : 30) + 'px ' + FD, '#E3F4DA', '#2E7D32', 34, h0);
  const px = 110, pw = W - 220, py = top + h0 + 36, ph = st ? 980 : 740;
  ctx.save(); rr(ctx, px, py, pw, ph, 44); ctx.clip(); ctx.fillStyle = '#F3F7F1'; ctx.fillRect(px, py, pw, ph); if (img) cover(ctx, img, px, py, pw, ph); ctx.restore();
  let y = py + ph + (st ? 100 : 78); centrado(ctx, o.tienda || '', W, y, '700 ' + (st ? 46 : 40) + 'px ' + FD, '#3E8E41', 1);
  y += st ? 76 : 64; const n = centrado(ctx, o.nombre, W, y, '800 ' + (st ? 62 : 52) + 'px ' + FD, '#1F4D2B', 2, st ? 70 : 60); y += (n - 1) * (st ? 70 : 60);
  const pr = precioK(o); if (pr) { y += st ? 100 : 84; centrado(ctx, pr, W, y, '900 ' + (st ? 84 : 70) + 'px ' + FD, '#2E7D32', 1); }
  if (antesDe(o)) { y += st ? 60 : 48; tachado(ctx, o, W / 2, y, st ? 32 : 28, '#7a8a7c'); }
  centrado(ctx, pieV(o, 'al-frescos', st), W, st ? Math.max(y + 110, H - 250) : Math.max(y + 56, H - 44), '600 ' + (st ? 32 : 28) + 'px ' + FD, '#5c6b5e', 1);
}
function alCombo(ctx, W, H, o, img, st) {
  ctx.fillStyle = '#E8D9BC'; ctx.fillRect(0, 0, W, H); const azul = '#1C2F5E';
  ctx.font = '800 ' + (st ? 60 : 50) + 'px ' + FD; const nL = lineas(ctx, o.nombre, W - 300, 2).length, pr = precioK(o), lh = st ? 68 : 58;
  const cx = 120, cw = W - 240, cy = st ? 230 : 120, fh = st ? 760 : 540, ch = 40 + fh + (st ? 90 : 76) + (st ? 70 : 60) + (nL - 1) * lh + (pr ? (st ? 40 : 30) + (st ? 96 : 80) : 0) + (st ? 54 : 44);
  ctx.save(); ctx.shadowColor = 'rgba(60,40,10,.25)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 16; ctx.fillStyle = '#fff'; rr(ctx, cx, cy, cw, ch, 40); ctx.fill(); ctx.restore();
  ctx.save(); rr(ctx, cx + 40, cy + 40, cw - 80, fh, 26); ctx.clip(); ctx.fillStyle = '#F4EFE6'; ctx.fillRect(cx + 40, cy + 40, cw - 80, fh); if (img) cover(ctx, img, cx + 40, cy + 40, cw - 80, fh); ctx.restore();
  let y = cy + 40 + fh + (st ? 90 : 76); centrado(ctx, o.tienda || '', W, y, '800 ' + (st ? 50 : 44) + 'px ' + FD, azul, 1);
  y += st ? 70 : 60; centrado(ctx, o.nombre, W, y, '800 ' + (st ? 60 : 50) + 'px ' + FD, azul, 2, lh); y += (nL - 1) * lh;
  if (pr) { y += st ? 40 : 30; pastilla(ctx, pr, W / 2, y, '900 ' + (st ? 58 : 48) + 'px ' + FD, '#6FB3E6', '#fff', 44, st ? 96 : 80); }
  const R = st ? 112 : 98, com = /combo|\+|pack|kit/i.test(o.nombre || '');
  ctx.save(); ctx.translate(cx + cw - 36, cy + 30); ctx.rotate(0.22); ctx.fillStyle = '#C62828'; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, R - 12, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '900 ' + (st ? 32 : 28) + 'px ' + FD; ctx.fillText(com ? '¡COMBO' : '¡PRECIO', 0, -4); ctx.fillText('AHORRO!', 0, st ? 32 : 28); ctx.restore();
  y = cy + ch + (st ? 80 : 64); const ex = o.detalle || (antesDe(o) ? '' : o.cat || '');
  if (antesDe(o)) tachado(ctx, o, W / 2, y, st ? 38 : 32, '#3b3020'); else if (ex) centrado(ctx, ex, W, y, '600 ' + (st ? 40 : 34) + 'px ' + FD, '#3b3020', 1);
  ctx.globalAlpha = 0.75; centrado(ctx, pieV(o, 'al-combo', st), W, st ? Math.max(y + 110, H - 250) : Math.max(y + 60, H - 42), '600 ' + (st ? 32 : 28) + 'px ' + FD, '#3b3020', 1); ctx.globalAlpha = 1;
}
function alPromo(ctx, W, H, o, img, st) {
  let g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#FF7A1A'); g.addColorStop(1, '#F25405'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  g = ctx.createRadialGradient(W / 2, H * 0.3, 20, W / 2, H * 0.3, W * 0.8); g.addColorStop(0, 'rgba(255,220,150,.35)'); g.addColorStop(1, 'rgba(255,220,150,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const top = st ? 180 : 84; centrado(ctx, o.tienda || '', W, top, '900 ' + (st ? 58 : 50) + 'px ' + FD, '#fff', 1);
  const n = centrado(ctx, o.nombre, W, top + (st ? 64 : 56), '700 ' + (st ? 44 : 38) + 'px ' + FD, '#FFF1E0', 2, st ? 52 : 44), by = top + (st ? 64 : 56) + (n - 1) * (st ? 52 : 44) + (st ? 210 : 170), bw = W - 170, bh = st ? 280 : 236;
  ctx.save(); ctx.translate(W / 2, by); ctx.rotate(-0.06); ctx.shadowColor = 'rgba(120,40,0,.35)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12; ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(-bw / 2 + 30, -bh / 2); ctx.lineTo(bw / 2, -bh / 2); ctx.lineTo(bw / 2 - 30, bh / 2); ctx.lineTo(-bw / 2, bh / 2); ctx.closePath(); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.font = '900 ' + (st ? 92 : 78) + 'px ' + FD; ctx.fillText('¡OFERTA!', 30, -bh * 0.06);
  const pr = precioK(o) || '¡Consultá!', P = ajustar(ctx, pr, bw - 200, 1, '900', st ? 112 : 94, 50, FD); ctx.fillText(P.l[0], 30, bh * 0.36); ctx.restore();
  const R = st ? 100 : 86; ctx.save(); ctx.translate(140, by - bh / 2 - 6); ctx.rotate(-0.2); ctx.fillStyle = '#FFD60A'; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#E0A800'; ctx.lineWidth = 4; ctx.stroke(); ctx.fillStyle = '#C62828'; ctx.textAlign = 'center'; ctx.font = '900 ' + (st ? 36 : 31) + 'px ' + FD; ctx.fillText('¡SOLO', 0, -4); ctx.fillText('HOY!', 0, st ? 36 : 31); ctx.restore();
  let y = by + bh / 2 + 30; if (antesDe(o)) { y += st ? 50 : 40; tachado(ctx, o, W / 2, y, st ? 38 : 32, '#fff'); }
  const fy = st ? H - 300 : H - 70, py = y + (st ? 50 : 36), ph = Math.max(160, fy - py - (st ? 60 : 40)), pw = Math.min(W - 220, st ? 860 : 820), px = (W - pw) / 2;
  ctx.fillStyle = '#fff'; rr(ctx, px - 10, py - 10, pw + 20, ph + 20, 34); ctx.fill(); ctx.save(); rr(ctx, px, py, pw, ph, 26); ctx.clip(); ctx.fillStyle = '#FFE6D2'; ctx.fillRect(px, py, pw, ph); if (img) cover(ctx, img, px, py, pw, ph); ctx.restore();
  centrado(ctx, pieV(o, 'al-promo', st), W, fy + (st ? 40 : 36), '800 ' + (st ? 36 : 30) + 'px ' + FD, '#fff', 1);
}

// ---------- PROMOS (combos y descuentos por cantidad), desde la pantalla Promociones ----------
// o.promo = la promo; o._imgs = fotos de los productos que incluye (o la foto propia de la promo).
const fechaC = (ms) => { const d = new Date(ms); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); };
function itemsTxt(P) { return (P.items || []).map((i) => (i.q > 1 ? i.q + '× ' : '') + i.n).join(' + '); }
function pctAhorro(o) { return o.precio > 0 && o.antes > o.precio ? Math.round((1 - o.precio / o.antes) * 100) : 0; }
function fotosDe(o, img) { return o._imgs && o._imgs.length ? o._imgs : img ? [img] : []; }
function ctaPr(o, v) { const c = o.promo && o.promo.t === 'cant'; return o.wa ? (c ? 'Respondé este estado y aprovechala 💬' : 'Respondé este estado y pedila 💬') : (c && v === 'pr-ticket' ? 'Escribinos y aprovechala 💬' : ctaDe(v)); }
// Varias fotos en un recuadro: 1 entera, 2 lado a lado, 3 una grande y dos chicas, 4 en cuadrícula.
function collage(ctx, imgs, x, y, w, h, r, fondo) {
  ctx.save(); rr(ctx, x, y, w, h, r); ctx.clip(); ctx.fillStyle = fondo || '#eee'; ctx.fillRect(x, y, w, h);
  const l = imgs.slice(0, 4), g = 8, n = l.length;
  const c = (im, a, b, c2, d) => { if (im) cover(ctx, im, a, b, c2, d); };
  if (n === 1) c(l[0], x, y, w, h);
  else if (n === 2) { c(l[0], x, y, (w - g) / 2, h); c(l[1], x + (w + g) / 2, y, (w - g) / 2, h); }
  else if (n === 3) { const a = w * 0.58; c(l[0], x, y, a - g / 2, h); c(l[1], x + a + g / 2, y, w - a - g / 2, (h - g) / 2); c(l[2], x + a + g / 2, y + (h + g) / 2, w - a - g / 2, (h - g) / 2); }
  else if (n >= 4) { const a = (w - g) / 2, b = (h - g) / 2; c(l[0], x, y, a, b); c(l[1], x + a + g, y, a, b); c(l[2], x, y + b + g, a, b); c(l[3], x + a + g, y + b + g, a, b); }
  ctx.restore();
}
function sello(ctx, x, y, R, rot, fill, ink, l1, l2) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = fill; ctx.beginPath();
  for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, r = i % 2 ? R : R * 0.9; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill();
  ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.font = '800 ' + Math.round(R * 0.26) + 'px ' + FD; ctx.fillText(l1, 0, -R * 0.08); ctx.font = '900 ' + Math.round(R * 0.4) + 'px ' + FD; ctx.fillText(l2, 0, R * 0.36); ctx.restore();
}
function prCombo(ctx, W, H, o, img, st) {
  const P = o.promo || {}, amar = '#FCA311', fotos = fotosDe(o, img);
  ctx.fillStyle = '#14213D'; ctx.fillRect(0, 0, W, H); const g = ctx.createRadialGradient(W * 0.85, 0, 40, W * 0.85, 0, W); g.addColorStop(0, 'rgba(252,163,17,.22)'); g.addColorStop(1, 'rgba(252,163,17,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  let y = st ? 170 : 80; marcaCentro(ctx, o, W, y, '#fff', st ? 40 : 34);
  y += st ? 46 : 34; pastilla(ctx, '🔥 PROMO', W / 2, y, '900 ' + (st ? 34 : 30) + 'px ' + FD, amar, '#14213D', 30, st ? 70 : 60); y += (st ? 70 : 60) + (st ? 100 : 80);
  const T = ajustar(ctx, o.nombre, W - 140, 2, '900', st ? 84 : 70, 44, FD); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; T.l.forEach((t, i) => ctx.fillText(t, W / 2, y + i * T.t * 1.05)); y += (T.l.length - 1) * T.t * 1.05;
  const it = itemsTxt(P), pr = precioK(o), an = antesDe(o), ab = pctAhorro(o);
  const resto = (it ? (st ? 76 : 62) : 0) + (pr ? (st ? 110 : 92) : 0) + (an ? (st ? 60 : 50) : 0) + (P.hasta ? (st ? 56 : 46) : 0), fin = st ? H - 330 : H - 110;
  if (fotos.length) { const cy = y + (st ? 50 : 36), ch = Math.min(st ? 860 : 680, fin - cy - resto), cw = W - 180;
    if (ch > 160) { ctx.fillStyle = '#fff'; rr(ctx, 80, cy - 10, cw + 20, ch + 20, 34); ctx.fill(); collage(ctx, fotos, 90, cy, cw, ch, 26, '#f1eee8'); y = cy + ch + 10; if (ab) sello(ctx, W - 120, cy + 20, st ? 110 : 96, 0.2, amar, '#14213D', 'AHORRÁS', ab + '%'); } }
  if (it) { y += st ? 76 : 62; ctx.globalAlpha = 0.9; centrado(ctx, it, W, y, '600 ' + (st ? 36 : 30) + 'px ' + FD, '#fff', 1); ctx.globalAlpha = 1; }
  if (pr) { y += st ? 110 : 92; centrado(ctx, pr, W, y, '900 ' + (st ? 96 : 80) + 'px ' + FD, amar, 1); }
  if (an) { y += st ? 60 : 50; tachado(ctx, o, W / 2, y, st ? 36 : 30, 'rgba(255,255,255,.7)'); }
  if (P.hasta) { y += st ? 56 : 46; centrado(ctx, '⏰ Hasta el ' + fechaC(P.hasta), W, y, '700 ' + (st ? 32 : 28) + 'px ' + FD, '#fff', 1); }
  ctx.globalAlpha = 0.85; centrado(ctx, ctaPr(o, 'pr-combo'), W, st ? Math.max(y + 100, H - 250) : Math.max(y + 56, H - 44), '700 ' + (st ? 34 : 28) + 'px ' + FD, '#fff', 1); ctx.globalAlpha = 1;
}
function prFlash(ctx, W, H, o, img, st) {
  const P = o.promo || {}, fotos = fotosDe(o, img);
  let g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#FF7A1A'); g.addColorStop(1, '#E94E04'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(W / 2, H * 0.36); ctx.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 16; i++) { ctx.rotate(Math.PI / 8); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-90, -H); ctx.lineTo(90, -H); ctx.closePath(); ctx.fill(); } ctx.restore();
  const top = st ? 180 : 80; centrado(ctx, o.tienda || '', W, top, '900 ' + (st ? 50 : 42) + 'px ' + FD, '#fff', 1);
  const by = top + (st ? 200 : 160), bw = W - 170, bh = st ? 270 : 224;
  ctx.save(); ctx.translate(W / 2, by); ctx.rotate(-0.06); ctx.shadowColor = 'rgba(120,40,0,.35)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12; ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(-bw / 2 + 30, -bh / 2); ctx.lineTo(bw / 2, -bh / 2); ctx.lineTo(bw / 2 - 30, bh / 2); ctx.lineTo(-bw / 2, bh / 2); ctx.closePath(); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#111'; ctx.textAlign = 'center'; const T = ajustar(ctx, o.nombre, bw - 160, 1, '900', st ? 76 : 64, 36, FD); ctx.fillText(T.l[0], 24, -bh * 0.08);
  const pr = precioK(o) || '¡Consultá!', PP = ajustar(ctx, pr, bw - 200, 1, '900', st ? 104 : 88, 48, FD); ctx.fillStyle = '#E94E04'; ctx.fillText(PP.l[0], 24, bh * 0.36); ctx.restore();
  sello(ctx, 140, by - bh / 2 - 6, st ? 100 : 86, -0.2, '#FFD60A', '#B3261E', P.hasta ? 'HASTA EL' : '¡SOLO', P.hasta ? fechaC(P.hasta) : 'HOY!');
  let y = by + bh / 2 + 24; const an = antesDe(o), ab = pctAhorro(o);
  if (an) { y += st ? 54 : 44; tachado(ctx, o, W / 2, y, st ? 36 : 30, '#fff'); if (ab) { ctx.font = '800 ' + (st ? 36 : 30) + 'px ' + FD; } }
  const it = itemsTxt(P); if (it) { y += st ? 60 : 50; centrado(ctx, it, W, y, '700 ' + (st ? 34 : 29) + 'px ' + FD, '#FFF1E0', 1); }
  const fy = st ? H - 300 : H - 70;
  if (fotos.length) { const py = y + (st ? 44 : 32), ph = fy - py - (st ? 60 : 40), pw = W - 200; if (ph > 160) { ctx.fillStyle = '#fff'; rr(ctx, 90, py - 10, pw + 20, ph + 20, 34); ctx.fill(); collage(ctx, fotos, 100, py, pw, ph, 26, '#FFE6D2'); if (ab) sello(ctx, W - 110, py + ph - 20, st ? 100 : 88, 0.18, '#FFD60A', '#B3261E', 'AHORRÁS', ab + '%'); } }
  centrado(ctx, ctaPr(o, 'pr-flash'), W, fy + (st ? 40 : 36), '800 ' + (st ? 36 : 30) + 'px ' + FD, '#fff', 1);
}
function prTicket(ctx, W, H, o, img, st) {
  const P = o.promo || {}, cant = P.t === 'cant', fotos = cant ? [] : fotosDe(o, img), c = parse(o.marca || ''), bg = o.marca && lum(c) < 0.35 ? hex(c) : '#1E3A8A';
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); ctx.fillStyle = 'rgba(255,255,255,.06)'; for (let i = -H; i < W; i += 70) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 30, 0); ctx.lineTo(i + 30 + H, H); ctx.lineTo(i + H, H); ctx.closePath(); ctx.fill(); }
  const tx = 90, tw = W - 180, ink = '#16181d', it = cant ? '' : itemsTxt(P), pr = cant ? (P.px > 0 ? P.min + ' x ' + o.money(P.px) : P.pct + '% OFF') : precioK(o), an = antesDe(o);
  ctx.font = '900 ' + (st ? 76 : 64) + 'px ' + FD; const nL = lineas(ctx, cant ? (P.cat ? 'En ' + P.cat : 'En toda la tienda') : o.nombre, tw - 100, 2).length, lh = st ? 82 : 70;
  const fh = fotos.length ? (st ? 560 : 400) : 0;
  const arriba = (st ? 70 : 60) + (fh ? fh + 50 : 0) + (st ? 80 : 66) + (nL - 1) * lh + (it ? (st ? 62 : 52) : 0) + (cant ? (st ? 62 : 52) : 0) + (st ? 50 : 40);
  const abajo = (st ? 150 : 124) + (an ? (st ? 56 : 46) : 0) + (P.hasta ? (st ? 54 : 46) : 0) + (st ? 50 : 40);
  const th = arriba + abajo, ty = st ? Math.max(200, (H - th) / 2 - 60) : Math.max(60, (H - 60 - th) / 2), cutY = ty + arriba;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 16; ctx.fillStyle = '#FFFDF7'; rr(ctx, tx, ty, tw, th, 30); ctx.fill(); ctx.restore();
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(tx, cutY, 34, 0, Math.PI * 2); ctx.arc(tx + tw, cutY, 34, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 4; ctx.setLineDash([16, 14]); ctx.beginPath(); ctx.moveTo(tx + 50, cutY); ctx.lineTo(tx + tw - 50, cutY); ctx.stroke(); ctx.setLineDash([]);
  let y = ty + (st ? 70 : 60); ctx.fillStyle = bg; ctx.font = '800 ' + (st ? 30 : 26) + 'px ' + FD; ctx.textAlign = 'center'; espaciado(ctx, ('CUPÓN · ' + (o.tienda || '')).toUpperCase(), W / 2, y, 5, 'center');
  if (fh) { collage(ctx, fotos, tx + 40, y + 30, tw - 80, fh, 22, '#efeae0'); y += fh + 50; }
  if (cant) { y += st ? 80 : 66; centrado(ctx, P.px > 0 ? 'Llevando ' + P.min : 'Llevando ' + P.min + ' o más', W, y, '900 ' + (st ? 76 : 64) + 'px ' + FD, ink, 1); y += st ? 62 : 52; centrado(ctx, P.cat ? 'en ' + P.cat : 'en toda la tienda', W, y, '600 ' + (st ? 40 : 34) + 'px ' + FD, '#555', 1); }
  else { y += st ? 80 : 66; centrado(ctx, o.nombre, W, y, '900 ' + (st ? 76 : 64) + 'px ' + FD, ink, 2, lh); y += (nL - 1) * lh; if (it) { y += st ? 62 : 52; centrado(ctx, it, W, y, '600 ' + (st ? 34 : 29) + 'px ' + FD, '#555', 1); } }
  y = cutY + (st ? 150 : 124); centrado(ctx, pr || '¡Consultá!', W, y, '900 ' + (st ? 110 : 92) + 'px ' + FD, bg, 1);
  if (an) { y += st ? 56 : 46; tachado(ctx, o, W / 2, y, st ? 34 : 30, '#777'); }
  if (P.hasta) { y += st ? 54 : 46; centrado(ctx, 'Válido hasta el ' + fechaC(P.hasta), W, y, '700 ' + (st ? 32 : 28) + 'px ' + FD, ink, 1); }
  ctx.globalAlpha = 0.9; centrado(ctx, ctaPr(o, 'pr-ticket'), W, st ? Math.max(ty + th + 100, H - 250) : H - 30, '700 ' + (st ? 34 : 28) + 'px ' + FD, '#fff', 1); ctx.globalAlpha = 1;
}
function prOff(ctx, W, H, o, img, st) {
  const P = o.promo || {}; let g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#D6246E'); g.addColorStop(1, '#FF8A00'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.beginPath(); ctx.arc(W * 0.85, H * 0.18, 300, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(W * 0.1, H * 0.85, 260, 0, Math.PI * 2); ctx.fill();
  let y = st ? 190 : 100; marcaCentro(ctx, o, W, y, '#fff', st ? 44 : 38);
  const cy = st ? H * 0.43 : H * 0.44; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 30;
  if (P.px > 0) { ctx.font = '900 ' + (st ? 330 : 280) + 'px ' + FD; ctx.fillText(P.min + ' x', W / 2, cy); const PP = ajustar(ctx, o.money(P.px), W - 120, 1, '900', st ? 190 : 160, 80, FD); ctx.fillText(PP.l[0], W / 2, cy + (st ? 190 : 160)); }
  else { ctx.font = '900 ' + (st ? 360 : 300) + 'px ' + FD; ctx.fillText((P.pct || 0) + '%', W / 2, cy); ctx.font = '900 ' + (st ? 150 : 124) + 'px ' + FD; ctx.fillText('OFF', W / 2, cy + (st ? 150 : 126)); }
  ctx.shadowBlur = 0;
  y = cy + (st ? 270 : 220) + (P.px > 0 ? (st ? 40 : 30) : 0); centrado(ctx, P.px > 0 ? 'Cada ' + P.min + ' unidades' : 'Llevando ' + (P.min || 2) + ' o más', W, y, '800 ' + (st ? 62 : 52) + 'px ' + FD, '#fff', 1);
  y += st ? 66 : 56; centrado(ctx, P.cat ? 'en ' + P.cat : 'en toda la tienda', W, y, '600 ' + (st ? 42 : 36) + 'px ' + FD, '#FFF1E6', 1);
  if (P.hasta) { y += st ? 90 : 70; pastilla(ctx, '⏰ Hasta el ' + fechaC(P.hasta), W / 2, y - (st ? 50 : 44), '800 ' + (st ? 34 : 30) + 'px ' + FD, '#fff', '#D6246E', 30, st ? 70 : 60); }
  centrado(ctx, ctaPr(o, 'pr-off'), W, st ? Math.max(y + 110, H - 250) : H - 50, '700 ' + (st ? 36 : 30) + 'px ' + FD, '#fff', 1);
}

// ---------- COCINA ----------
function rojoDe(o) { const c = parse(o.marca || ''); return o.marca && lum(c) < 0.5 ? c : { r: 227, g: 30, b: 36 }; }
function ckAntojo(ctx, W, H, o, img, st) {
  const R = hex(rojoDe(o)); if (img) cover(ctx, img, 0, 0, W, H); else { ctx.fillStyle = '#3a2618'; ctx.fillRect(0, 0, W, H); }
  let g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(0,0,0,.45)'); g.addColorStop(0.22, 'rgba(0,0,0,0)'); g.addColorStop(0.45, 'rgba(0,0,0,0)'); g.addColorStop(0.8, 'rgba(0,0,0,.9)'); g.addColorStop(1, 'rgba(0,0,0,.95)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); cabecera(ctx, o, 64, st ? 120 : 56, '#fff', '#fff', 64);
  const pr = precioT(o); if (pr) { ctx.save(); ctx.translate(W - 230, st ? 480 : 300); ctx.rotate(0.14); ctx.font = '400 ' + (st ? 92 : 76) + 'px ' + FA; const w = ctx.measureText(pr).width + 70, h = st ? 150 : 124;
    ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 30; ctx.fillStyle = '#FFD23F'; rr(ctx, -w / 2, -h / 2, w, h, 26); ctx.fill(); ctx.shadowBlur = 0; ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.fillText(pr, 0, h / 2 - 28); ctx.restore(); }
  let y = H - (st ? 260 : 70);
  if (!o.wa) { boton(ctx, pieV(o, 'ck-antojo', st), W, y - 92, R, '#fff'); y -= 130; } else { ctx.globalAlpha = 0.85; centrado(ctx, pie(o, st), W, y, '600 34px ' + FD, '#fff', 1); ctx.globalAlpha = 1; y -= 70; }
  if (o.detalle || o.cat) { ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = '500 36px ' + FD; ctx.fillText(lineas(ctx, o.detalle || o.cat, W - 128, 1)[0], 64, y); y -= 60; }
  ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; const N = ajustar(ctx, String(o.nombre || '').toUpperCase(), W - 128, 2, '400', st ? 190 : 150, 80, FA);
  for (let i = N.l.length - 1; i >= 0; i--) { ctx.fillText(N.l[i], 64, y); y -= N.t * 0.92; }
  ctx.font = '800 32px ' + FD; const k = 'EL MÁS PEDIDO', kw = ctx.measureText(k).width + 48; ctx.fillStyle = '#fff'; rr(ctx, 64, y - 30, kw, 62, 31); ctx.fill(); ctx.fillStyle = '#111'; ctx.fillText(k, 88, y + 12);
}
function ckCombo(ctx, W, H, o, img, st) {
  const R = rojoDe(o); ctx.fillStyle = hex(R); ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(W / 2, H * 0.45); ctx.fillStyle = 'rgba(255,255,255,.09)'; for (let i = 0; i < 18; i++) { ctx.rotate(Math.PI / 9); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-90, -H); ctx.lineTo(90, -H); ctx.closePath(); ctx.fill(); } ctx.restore();
  cabecera(ctx, o, 64, st ? 120 : 56, '#fff', '#fff', 60);
  ctx.textAlign = 'center'; let cf = st ? 300 : 230; ctx.font = '400 ' + cf + 'px ' + FA; while (cf > 120 && ctx.measureText('COMBO').width > W - 90) { cf -= 10; ctx.font = '400 ' + cf + 'px ' + FA; } const ty = st ? 560 : 360; ctx.fillStyle = hex(mix(R, { r: 0, g: 0, b: 0 }, 0.45)); ctx.fillText('COMBO', W / 2, ty + 14); ctx.fillStyle = '#FFD23F'; ctx.fillText('COMBO', W / 2, ty);
  const fw = W - 160, fh = st ? 620 : 470, fx = 80, fy = ty + 50;
  ctx.save(); ctx.translate(W / 2, fy + fh / 2); ctx.rotate(-0.045); ctx.shadowColor = 'rgba(60,0,0,.45)'; ctx.shadowBlur = 40; ctx.fillStyle = '#fff'; rr(ctx, -fw / 2 - 16, -fh / 2 - 16, fw + 32, fh + 32, 46); ctx.fill(); ctx.shadowBlur = 0;
  rr(ctx, -fw / 2, -fh / 2, fw, fh, 34); ctx.clip(); if (img) cover(ctx, img, -fw / 2, -fh / 2, fw, fh); ctx.restore();
  let y = fy + fh + (st ? 120 : 90); ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = '800 ' + (st ? 60 : 48) + 'px ' + FD;
  const nl = lineas(ctx, o.nombre, W * 0.55, 2); nl.forEach((t, i) => ctx.fillText(t, 70, y + i * (st ? 66 : 54)));
  const pr = precioT(o); if (pr) { const cx = W - 220, cy = fy + fh + (st ? 120 : 80), r = st ? 170 : 130; ctx.save(); ctx.translate(cx, cy); ctx.rotate(0.18); estrella(ctx, 0, 0, r, '#FFD23F', 14, 0.8);
    ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.font = '800 ' + (st ? 30 : 24) + 'px ' + FD; ctx.fillText('TODO POR', 0, -r * 0.18); ctx.font = '400 ' + (st ? 70 : 54) + 'px ' + FA; ctx.fillText(pr, 0, r * 0.32); ctx.restore(); }
  if (!o.wa) boton(ctx, pieV(o, 'ck-combo', st), W, H - (st ? 330 : 120), '#fff', hex(R)); else { ctx.globalAlpha = 0.85; centrado(ctx, pie(o, st), W, H - (st ? 260 : 50), '600 34px ' + FD, '#fff', 1); ctx.globalAlpha = 1; }
}
function ckMantel(ctx, W, H, o, img, st) {
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); const c = st ? 120 : 110; ctx.fillStyle = 'rgba(214,32,38,.55)';
  for (let x = 0; x < W; x += c * 2) ctx.fillRect(x, 0, c, H); for (let y = 0; y < H; y += c * 2) ctx.fillRect(0, y, W, c);
  cabecera(ctx, o, 64, st ? 120 : 50, '#2a1a10', '#fff', 60);
  const bx = 70, bw = W - 140, by = st ? 230 : 150, bh = st ? 250 : 200; ctx.save(); ctx.shadowColor = 'rgba(90,0,0,.25)'; ctx.shadowBlur = 24; ctx.fillStyle = '#FFFAF0'; rr(ctx, bx, by, bw, bh, 30); ctx.fill(); ctx.restore();
  ctx.textAlign = 'center'; ctx.fillStyle = '#8a1a1d'; ctx.font = '800 30px ' + FD; espaciado(ctx, (o.cat || 'Hecho en casa').toUpperCase(), W / 2, by + 62, 4, 'center');
  ctx.fillStyle = '#c81e24'; const N = ajustar(ctx, o.nombre, bw - 60, 2, '400', st ? 92 : 76, 50, FL); N.l.forEach((t, i) => ctx.fillText(t, W / 2, by + 62 + 20 + N.t * (i + 0.95)));
  const r = st ? 330 : 240, cy = by + bh + r + (st ? 60 : 40); ctx.save(); ctx.shadowColor = 'rgba(80,0,0,.35)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 20; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(W / 2, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  ctx.strokeStyle = '#ece5da'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(W / 2, cy, r * 0.82, 0, Math.PI * 2); ctx.stroke(); circFoto(ctx, img, W / 2, cy, r * 0.72, '#f1e9dc');
  const pr = precioT(o); let y = cy + r + (st ? 70 : 40);
  if (pr) { ctx.save(); ctx.translate(W - 250, y + 40); ctx.rotate(-0.06); ctx.font = '400 ' + (st ? 72 : 58) + 'px ' + FA; const w = ctx.measureText(pr).width + 90, h = st ? 112 : 92; ctx.fillStyle = '#2b1a12'; ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, -h / 2); ctx.lineTo(w / 2 - 30, 0); ctx.lineTo(w / 2, h / 2); ctx.lineTo(-w / 2, h / 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(pr, -14, h / 2 - 24); ctx.restore(); }
  if (o.detalle) { ctx.fillStyle = '#FFFAF0'; ctx.font = '800 34px ' + FD; const l = lineas(ctx, o.detalle, W * 0.45, 2); rr(ctx, 64, y, W * 0.45 + 40, l.length * 44 + 30, 18); ctx.fill(); ctx.fillStyle = '#2b1a12'; ctx.textAlign = 'left'; l.forEach((t, i) => ctx.fillText(t, 84, y + 52 + i * 44)); }
  if (!o.wa) boton(ctx, pieV(o, 'ck-mantel', st), W, H - (st ? 330 : 120), hex(rojoDe(o)), '#fff'); else { ctx.fillStyle = '#FFFAF0'; rr(ctx, 64, H - (st ? 320 : 110), W - 128, 70, 35); ctx.fill(); centrado(ctx, pie(o, st), W, H - (st ? 273 : 63), '700 32px ' + FD, '#2b1a12', 1); }
}
function ckPizarra(ctx, W, H, o, img, st) {
  ctx.fillStyle = '#7a4f2a'; ctx.fillRect(0, 0, W, H); const b = 34; ctx.fillStyle = '#24302a'; ctx.fillRect(b, b, W - b * 2, H - b * 2);
  let g = ctx.createRadialGradient(W * 0.3, H * 0.2, 20, W * 0.3, H * 0.2, W); g.addColorStop(0, 'rgba(255,255,255,.08)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(b, b, W - b * 2, H - b * 2);
  cabecera(ctx, o, 80, st ? 110 : 70, '#f3efe2', '#f3efe2', 56);
  ctx.textAlign = 'center'; ctx.fillStyle = '#FFE36E'; ctx.font = '700 ' + (st ? 90 : 72) + 'px ' + FC; const ty = st ? 330 : 230; ctx.fillText('Hoy', W / 2, ty);
  ctx.fillStyle = '#f3efe2'; ctx.font = '700 ' + (st ? 150 : 116) + 'px ' + FC; ctx.fillText('Plato del día', W / 2, ty + (st ? 140 : 110));
  const fw = st ? 640 : 470, fh = st ? 520 : 360, fy = ty + (st ? 210 : 160);
  ctx.save(); ctx.translate(W / 2, fy + fh / 2); ctx.rotate(-0.04); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 30; ctx.fillStyle = '#fff'; ctx.fillRect(-fw / 2 - 18, -fh / 2 - 18, fw + 36, fh + 80); ctx.shadowBlur = 0;
  ctx.beginPath(); ctx.rect(-fw / 2, -fh / 2, fw, fh); ctx.clip(); if (img) cover(ctx, img, -fw / 2, -fh / 2, fw, fh); ctx.restore();
  ctx.save(); ctx.translate(W / 2, fy - 18); ctx.rotate(0.05); ctx.fillStyle = 'rgba(255,236,170,.8)'; ctx.fillRect(-80, -22, 160, 44); ctx.restore();
  let y = fy + fh + (st ? 220 : 190); ctx.fillStyle = '#f3efe2'; ctx.font = '700 ' + (st ? 82 : 64) + 'px ' + FC; const nl = lineas(ctx, o.nombre, W - 220, 2);
  nl.forEach((t, i) => ctx.fillText(t, W / 2, y + i * (st ? 80 : 62))); y += (nl.length - 1) * (st ? 80 : 62);
  const pr = precioT(o); if (pr) { y += st ? 110 : 84; ctx.fillStyle = '#FFE36E'; ctx.font = '700 ' + (st ? 110 : 84) + 'px ' + FC; ctx.fillText(pr, W / 2, y);
    ctx.strokeStyle = '#FFE36E'; ctx.lineWidth = 5; ctx.beginPath(); const pw = ctx.measureText(pr).width; ctx.ellipse(W / 2, y - (st ? 34 : 26), pw / 2 + 50, st ? 80 : 62, -0.04, 0, Math.PI * 2); ctx.stroke(); }
  ctx.fillStyle = '#f3efe2'; ctx.font = '700 ' + (st ? 56 : 44) + 'px ' + FC; ctx.fillText(pieV(o, 'ck-pizarra', st), W / 2, st ? Math.max(y + 130, H - 190) : H - 64);
}
function ckComanda(ctx, W, H, o, img, st) {
  ctx.fillStyle = '#c89b6d'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = 'rgba(0,0,0,.06)'; for (let y = 0; y < H; y += 26) for (let x = (y / 26) % 2 * 13; x < W; x += 26) { ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill(); }
  cabecera(ctx, o, 64, st ? 120 : 46, '#2a1a10', '#fff', 60);
  const tw = W - 180, tx = 90, ty = st ? 260 : 150, fh = st ? 720 : 330, lh = 74, pr = precioT(o), th = 140 + fh + 40 + lh * 2 + 200 + (o.detalle ? 40 : 0);
  ctx.save(); ctx.translate(W / 2, ty + th / 2); ctx.rotate(-0.02); ctx.translate(-W / 2, -ty - th / 2); ctx.shadowColor = 'rgba(60,30,0,.35)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18;
  ctx.fillStyle = '#fffdf6'; ctx.beginPath(); ctx.moveTo(tx, ty); for (let x = tx; x < tx + tw; x += 30) { ctx.lineTo(x + 15, ty - 14); ctx.lineTo(x + 30, ty); }
  ctx.lineTo(tx + tw, ty + th); for (let x = tx + tw; x > tx; x -= 30) { ctx.lineTo(x - 15, ty + th + 14); ctx.lineTo(x - 30, ty + th); } ctx.closePath(); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#1d1a16'; ctx.textAlign = 'center'; ctx.font = '700 46px ' + FM; ctx.fillText(lineas(ctx, String(o.tienda || 'PEDIDO').toUpperCase(), tw - 80, 1)[0], W / 2, ty + 76); ctx.font = '400 30px ' + FM; ctx.fillText('Pedido para hoy', W / 2, ty + 118);
  const fy = ty + 150; ctx.save(); ctx.beginPath(); ctx.rect(tx + 40, fy, tw - 80, fh); ctx.clip(); if (img) cover(ctx, img, tx + 40, fy, tw - 80, fh); else { ctx.fillStyle = '#eee5d4'; ctx.fillRect(tx + 40, fy, tw - 80, fh); } ctx.restore();
  let y = fy + fh + 30; ctx.setLineDash([10, 8]); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tx + 40, y); ctx.lineTo(tx + tw - 40, y); ctx.stroke(); ctx.setLineDash([]);
  ctx.textAlign = 'left'; ctx.font = '400 36px ' + FM; const nl = lineas(ctx, '1x ' + o.nombre, tw - 300, 2); nl.forEach((t, i) => ctx.fillText(t, tx + 40, y + 56 + i * 44));
  ctx.textAlign = 'right'; if (pr) ctx.fillText(pr, tx + tw - 40, y + 56); y += 56 + nl.length * 44 + (o.detalle ? 0 : 0);
  if (o.detalle) { ctx.textAlign = 'left'; ctx.font = '400 28px ' + FM; ctx.fillStyle = 'rgba(29,26,22,.7)'; ctx.fillText(lineas(ctx, o.detalle, tw - 80, 1)[0], tx + 40, y); ctx.fillStyle = '#1d1a16'; y += 40; }
  ctx.fillRect(tx + 40, y, tw - 80, 4); y += 62; ctx.textAlign = 'left'; ctx.font = '700 46px ' + FM; ctx.fillText('TOTAL', tx + 40, y); ctx.textAlign = 'right'; if (pr) ctx.fillText(pr, tx + tw - 40, y);
  ctx.save(); ctx.translate(tx + tw - 190, y + 110); ctx.rotate(-0.16); ctx.strokeStyle = '#c81e1e'; ctx.lineWidth = 8; ctx.font = '400 56px ' + FA; const sw = ctx.measureText('¡LISTO!').width + 50; ctx.globalAlpha = 0.85; rr(ctx, -sw / 2, -44, sw, 88, 14); ctx.stroke(); ctx.fillStyle = '#c81e1e'; ctx.textAlign = 'center'; ctx.fillText('¡LISTO!', 0, 22); ctx.restore(); ctx.restore();
  if (!o.wa) boton(ctx, pieV(o, 'ck-comanda', st), W, H - (st ? 300 : 120), hex(rojoDe(o)), '#fff'); else centrado(ctx, pie(o, st), W, H - (st ? 250 : 50), '700 32px ' + FD, '#2a1a10', 1);
}
function ckAbierto(ctx, W, H, o, img, st) {
  ctx.fillStyle = '#1b1414'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#141010'; const bw = 216, bh = 108;
  for (let r = 0, y = 0; y < H; r++, y += bh) { ctx.fillRect(0, y, W, 7); for (let x = (r % 2) * bw / 2; x < W; x += bw) ctx.fillRect(x, y, 7, bh); }
  let g = ctx.createRadialGradient(W / 2, H * 0.3, 40, W / 2, H * 0.3, W); g.addColorStop(0, 'rgba(255,40,70,.3)'); g.addColorStop(1, 'rgba(255,40,70,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  cabecera(ctx, o, 64, st ? 120 : 50, '#fff', '#fff', 60);
  ctx.textAlign = 'center'; ctx.font = '400 ' + (st ? 150 : 120) + 'px ' + FN; const ny = st ? 440 : 270;
  [[46, '#ff2d55'], [22, '#ff2d55'], [8, '#ffffff']].forEach((s) => { ctx.shadowColor = s[1]; ctx.shadowBlur = s[0]; ctx.fillStyle = '#ffe3ea'; ctx.fillText('ABIERTO', W / 2, ny); }); ctx.shadowBlur = 0;
  const hs = o.horario || 'Hoy'; ctx.fillStyle = '#fff'; const HH = ajustar(ctx, hs, W - 140, 2, '400', st ? 110 : 84, 54, FA); HH.l.forEach((t, i) => ctx.fillText(t, W / 2, ny + (st ? 160 : 120) + i * HH.t));
  const r = st ? 250 : 170, cy = ny + (st ? 160 : 120) + (HH.l.length - 1) * HH.t + r + (st ? 90 : 60);
  ctx.save(); ctx.shadowColor = '#ff2d55'; ctx.shadowBlur = 40; ctx.strokeStyle = '#ff6b86'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(W / 2, cy, r + 10, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); circFoto(ctx, img, W / 2, cy, r, '#2a1f1f');
  let y = cy + r + (st ? 100 : 72); const n = centrado(ctx, o.nombre, W, y, '800 ' + (st ? 52 : 42) + 'px ' + FD, '#fff', 1); const pr = precioT(o);
  if (pr) { y += st ? 64 : 52; centrado(ctx, pr, W, y, '400 ' + (st ? 64 : 50) + 'px ' + FA, '#ff8aa1', 1); }
  if (!o.wa) boton(ctx, pieV(o, 'ck-abierto', st), W, H - (st ? 300 : 120), hex(rojoDe(o)), '#fff'); else { ctx.globalAlpha = 0.85; centrado(ctx, pie(o, st), W, H - (st ? 250 : 50), '600 32px ' + FD, '#fff', 1); ctx.globalAlpha = 1; }
}
const VFN = { 'pr-combo': prCombo, 'pr-flash': prFlash, 'pr-ticket': prTicket, 'pr-off': prOff, 'ro-lookbook': roLookbook, 'ro-street': roStreet, 'ro-sale': roSale, 'al-frescos': alFrescos, 'al-combo': alCombo, 'al-promo': alPromo, 'nv-regalo': nvRegalo, 'nv-urbana': nvUrbana, 'nv-feliz': nvFeliz, 'nv-estilo': nvEstilo, 'nv-especial': nvEspecial, 'nv-ya': nvYa, 'ck-antojo': ckAntojo, 'ck-combo': ckCombo, 'ck-mantel': ckMantel, 'ck-pizarra': ckPizarra, 'ck-comanda': ckComanda, 'ck-abierto': ckAbierto };

export function dibujar(cv, o, img, fmt, est, vr, sc) {
  const F = FMT[fmt] || FMT.post, W = F.w, H = F.h, ctx = cv.getContext('2d'); sc = sc || 1;
  cv.width = Math.round(W * sc); cv.height = Math.round(H * sc); ctx.setTransform(sc, 0, 0, sc, 0, 0); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  if (vr && VFN[vr]) { try { VFN[vr](ctx, W, H, o, img, fmt === 'story'); } catch (e) { /* si algo falla, queda lo dibujado */ } ctx.textAlign = 'left'; return; }
  const ac = (img && vivo(img)) || parse(o.color);
  ({ moderno, minimal, impacto, temporada }[est] || moderno)(ctx, W, H, o, img, ac, fmt);
}

const DEST = { ig: '📱 Redes sociales', wa: '🟢 Estado de WhatsApp' };
const PRE = { si: 'Con precio', no: 'Sin precio (que consulten)' };
const TIT = { ig: '📱 Publicar en redes sociales', wa: '🟢 Subir a tu estado de WhatsApp' };
const AYU = {
  ig: 'Sirve para <b>Instagram, Facebook, TikTok</b> o la red que uses. Elegí <b>Feed</b> (publicación) o <b>Historia</b> y tocá <b>Compartir</b>: el texto se copia solo. En la red, elegí dónde publicarla y en el texto mantené apretado y tocá <b>Pegar</b>.',
  wa: 'Tocá <b>Compartir</b>, elegí <b>WhatsApp</b> y arriba de todo <b>Mi estado</b>. El texto va como descripción (si no aparece, mantené apretado y tocá <b>Pegar</b>). Los que respondan el estado te escriben directo.'
};

// abrirInsta(o): o.dest 'ig' (Instagram, por defecto) o 'wa' (estado de WhatsApp).
export function abrirInsta(o) {
  o.color = o.color || cssVar('--btn', '#1D3FAF');
  // Con una fecha especial activa, su estilo aparece primero y elegido.
  // Navidad trae 4 diseños y los negocios de comida tienen la pestaña Cocina con 6: se eligen en una grilla de miniaturas.
  const nav = !!(o.tema && o.tema.id === 'navidad'), ES = {};
  if (o.tema) ES.temporada = o.tema.emoji + ' ' + (o.tema.nombre.length > 12 ? o.tema.nombre.split(' ').slice(-1)[0] : o.tema.nombre);
  if (o.cocina) ES.cocina = '🍽️ Cocina';
  // Una promo: su pestaña va primero (y sola si es un descuento por cantidad, que no tiene foto ni precio).
  if (o.promo) { delete ES.temporada; delete ES.cocina; ES.promo = '🔥 Promo'; }
  if (!o.promo || o.promo.t !== 'cant') Object.assign(ES, EST);
  const NV = o.cocina ? VAR.navidad.concat(VAR.navidadR) : VAR.navidadR.concat(VAR.navidad);
  const VR = { temporada: nav ? NV : null, cocina: VAR.cocina }, vsel = { temporada: nav ? NV[0][0] : '', cocina: 'ck-antojo' };
  if (o.promo) { VR.promo = o.promo.t === 'cant' ? VAR.promoC : VAR.promo; vsel.promo = VR.promo[0][0]; }
  const RB = RUB[o.rubro]; if (RB) Object.keys(RB).forEach((k) => { VR[k] = [VAR[o.rubro].find((x) => x[0] === RB[k]), ['', 'Clásico']]; vsel[k] = RB[k]; });
  let est = o.promo ? 'promo' : o.tema ? 'temporada' : o.cocina ? 'cocina' : 'moderno', dest = o.dest === 'wa' ? 'wa' : 'ig', conP = o.precio > 0 ? 'si' : 'no';
  const old = document.getElementById('igdlg'); if (old) old.remove();
  const d = document.createElement('div'); d.id = 'igdlg';
  d.style.cssText = 'position:fixed;inset:0;z-index:95;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center';
  const seg = (attr, obj, sel) => '<div style="display:flex;gap:6px;background:var(--card,#f4f3f0);padding:5px;border-radius:14px;margin-top:8px;overflow-x:auto;scrollbar-width:none">' + Object.keys(obj).map((k) => '<button type="button" data-' + attr + '="' + k + '" aria-pressed="' + (k === sel) + '" style="flex:1 0 auto;border:0;border-radius:10px;padding:10px 6px;font:inherit;font-weight:700;font-size:' + (Object.keys(obj).length > 4 ? 13.5 : 15) + 'px;white-space:nowrap;cursor:pointer;' + (k === sel ? 'background:var(--btn,#1D3FAF);color:var(--btnink,#fff)' : 'background:transparent;color:var(--ink,#111)') + '">' + (typeof obj[k] === 'string' ? obj[k] : obj[k].t) + '</button>').join('') + '</div>';
  d.innerHTML = '<div style="background:var(--bg,#fff);color:var(--ink,#111);width:100%;max-width:520px;max-height:94vh;overflow:auto;border-radius:22px 22px 0 0;padding:18px 16px calc(18px + env(safe-area-inset-bottom,0px))">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font-size:19px" id="igtit"></b><button type="button" class="x" data-igx="1" style="font-size:15px;font-weight:700;text-decoration:underline">Cerrar</button></div>' +
    seg('igd', DEST, dest) +
    '<div id="igest">' + seg('ige', ES, est) + '</div><div id="igvar" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:10px"></div><div id="igfmt">' + seg('igf', FMT, 'post') + '</div>' +
    (o.precio > 0 ? seg('igp', PRE, conP) : o.promo ? '' : '<div class="k" style="margin-top:8px">Este producto no tiene precio cargado: se publica con <b>Consultá precio</b>.</div>') +
    '<div style="display:flex;justify-content:center;background:var(--card,#f4f3f0);border-radius:16px;padding:10px;margin-top:10px"><canvas id="igcv" style="width:auto;max-width:100%;max-height:48vh;border-radius:10px;box-shadow:0 4px 18px rgba(0,0,0,.2)"></canvas></div>' +
    '<label for="igtx" style="margin-top:14px" id="igtl">Texto de la publicación</label><textarea id="igtx" rows="7" style="width:100%;font:inherit;font-size:15px;line-height:1.4"></textarea>' +
    '<button type="button" class="go" id="igsh" style="margin-top:12px"></button>' +
    '<div class="row" style="gap:8px"><button type="button" class="go alt" id="igdl" style="margin:0">Descargar imagen</button><button type="button" class="go alt" id="igcp" style="margin:0">Copiar texto</button></div>' +
    (o.historia ? '<button type="button" class="go alt" id="ighs" style="margin-top:8px">📲 Subir a las historias del catálogo (24 h)</button>' : '') +
    '<div class="k" id="igmsg" style="margin-top:10px;font-weight:600"></div>' +
    '<div class="k" style="margin-top:6px" id="igayu"></div></div>';
  document.body.appendChild(d);
  const $ = (id) => d.querySelector('#' + id), cv = $('igcv'), tx = $('igtx'), msg = (t) => { $('igmsg').textContent = t; };
  // Lo que se dibuja y escribe: el producto con el destino y el precio elegidos.
  const ver = () => Object.assign({}, o, { precio: conP === 'si' ? o.precio : 0, consultar: conP !== 'si', wa: dest === 'wa' });
  let auto = textoInsta(ver(), est, vsel[est]); tx.value = auto;
  let fmt = 'post', img = null, file = null, gen = 0;
  const F = () => (dest === 'wa' ? 'story' : fmt);
  const nombreArch = (o.nombre || 'producto').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40) || 'producto';
  const arch = () => nombreArch + (dest === 'wa' ? '-estado' : fmt === 'story' ? '-historia' : '') + '.jpg';
  // El archivo se prepara antes del toque: el menú de compartir solo se abre si se llama enseguida al tocar.
  const render = () => {
    dibujar(cv, ver(), img, F(), est, vsel[est] || ''); file = null; const g = ++gen; miniaturas();
    try { cv.toBlob((b) => { if (g === gen && b) file = new File([b], arch(), { type: 'image/jpeg' }); }, 'image/jpeg', 0.93); } catch (e) { file = null; }
  };
  // Grilla de diseños (Navidad / Cocina): miniaturas chicas dibujadas igual que la imagen final.
  const miniaturas = () => {
    const box = $('igvar'), l = VR[est]; if (!box) return; box.hidden = !l; if (!l) { box.innerHTML = ''; return; }
    box.style.gridTemplateColumns = 'repeat(' + (l.length > 4 ? 3 : 2) + ',minmax(0,1fr))';
    if (box.dataset.k !== est + F()) { box.dataset.k = est + F(); box.innerHTML = l.map((v) => '<button type="button" data-igv="' + v[0] + '" style="border:0;background:var(--card,#f4f3f0);border-radius:14px;padding:6px 6px 8px;cursor:pointer;font:inherit;color:inherit;outline:3px solid transparent;outline-offset:-3px"><canvas style="width:100%;display:block;border-radius:9px"></canvas><span style="display:block;font-weight:700;font-size:13.5px;margin-top:6px">' + esc(v[1]) + '</span></button>').join(''); }
    box.querySelectorAll('[data-igv]').forEach((b) => { b.style.outlineColor = b.dataset.igv === vsel[est] ? 'var(--btn,#1D3FAF)' : 'transparent'; dibujar(b.querySelector('canvas'), ver(), img, F(), est, b.dataset.igv, F() === 'story' ? 0.26 : 0.3); });
  };
  const textoNuevo = () => { const nu = textoInsta(ver(), est, vsel[est]); if (tx.value === auto) tx.value = nu; auto = nu; };
  const destino = () => {
    $('igtit').textContent = TIT[dest]; $('igayu').innerHTML = AYU[dest];
    $('igsh').textContent = dest === 'wa' ? 'Compartir en mi estado' : 'Compartir en redes';
    $('igtl').textContent = dest === 'wa' ? 'Texto del estado' : 'Texto de la publicación';
    $('igfmt').hidden = dest === 'wa'; tx.rows = dest === 'wa' ? 4 : 7;
  };
  const copiar = () => { const t = tx.value; try { if (navigator.clipboard) return navigator.clipboard.writeText(t).then(() => true, () => false); } catch (e) { /* sin portapapeles */ } return Promise.resolve(false); };
  const descargar = () => {
    try { const a = document.createElement('a'); a.href = cv.toDataURL('image/jpeg', 0.93); a.download = arch(); document.body.appendChild(a); a.click(); a.remove(); return true; } catch (e) { return false; }
  };
  const marcar = (attr, val) => d.querySelectorAll('[data-' + attr + ']').forEach((b) => { const on = b.dataset[attr] === val; b.setAttribute('aria-pressed', on); b.style.background = on ? 'var(--btn,#1D3FAF)' : 'transparent'; b.style.color = on ? 'var(--btnink,#fff)' : 'var(--ink,#111)'; });
  d.addEventListener('click', (e) => {
    if (e.target === d || e.target.closest('[data-igx]')) { d.remove(); return; }
    const v = e.target.closest('[data-igv]'); if (v) { vsel[est] = v.dataset.igv; render(); textoNuevo(); cv.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const f = e.target.closest('[data-igf]'); if (f) { fmt = f.dataset.igf; marcar('igf', fmt); render(); return; }
    const t = e.target.closest('[data-igd]'); if (t) { dest = t.dataset.igd; marcar('igd', dest); destino(); render(); textoNuevo(); msg(''); return; }
    const pr = e.target.closest('[data-igp]'); if (pr) { conP = pr.dataset.igp; marcar('igp', conP); render(); textoNuevo(); return; }
    // el texto se adapta al estilo, salvo que la persona ya lo haya cambiado
    const s = e.target.closest('[data-ige]'); if (s) { est = s.dataset.ige; marcar('ige', est); render(); textoNuevo(); }
  });
  const dondeSubir = () => (dest === 'wa' ? 'Subila a tu estado desde WhatsApp.' : 'Subila desde Instagram, Facebook o la red que uses.');
  if (o.historia) $('ighs').onclick = () => { d.remove(); o.historia(); };
  $('igcp').onclick = () => { copiar().then((ok) => msg(ok ? 'Texto copiado ✓' : 'No pude copiar: seleccioná el texto y copialo a mano.')); };
  $('igdl').onclick = () => { const ok = descargar(); copiar().then((c) => msg(ok ? 'Imagen descargada' + (c ? ' y texto copiado' : '') + '. ' + dondeSubir() : 'No pude descargar la imagen.')); };
  $('igsh').onclick = () => {
    const pc = copiar();
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      // WhatsApp toma el texto como descripción del estado; Instagram lo ignora (por eso se copia).
      const dat = dest === 'wa' && tx.value.trim() && navigator.canShare({ files: [file], text: tx.value }) ? { files: [file], text: tx.value } : { files: [file] };
      navigator.share(dat).then(() => msg(dest === 'wa' ? 'Listo ✓ Si el texto no quedó, mantené apretado y tocá Pegar.' : 'Listo. Si no pegaste el texto: mantené apretado y tocá Pegar.'), (e) => { if (e && e.name !== 'AbortError') msg('No se pudo compartir. Probá con Descargar imagen.'); });
      pc.then((ok) => { if (!ok && dest !== 'wa') msg('No pude copiar el texto: copialo antes con el botón Copiar texto.'); });
      return;
    }
    // Compu o navegador sin compartir archivos: se descarga la imagen.
    const ok = descargar(); pc.then((c) => msg(ok ? 'En este dispositivo no se puede compartir directo: descargué la imagen' + (c ? ' y copié el texto' : '') + '. ' + dondeSubir() : 'No pude preparar la imagen.'));
  };
  destino(); render();
  Promise.all([fuentes(), loadImg(o.logo).then((l) => { o._lg = l; })]).then(render);
  if (o.fotos && o.fotos.length) Promise.all(o.fotos.slice(0, 4).map(loadImg)).then((l) => { o._imgs = l.filter(Boolean); if (!img && o._imgs.length) img = o._imgs[0]; render(); });
  loadImg(o.foto).then((i) => { if (i) { img = i; render(); } return o.fotoHD ? o.fotoHD() : ''; })
    .then((hd) => (hd ? loadImg(hd) : null)).then((i) => { if (i && document.body.contains(d)) { img = i; render(); } }).catch(() => {});
  return d;
}
