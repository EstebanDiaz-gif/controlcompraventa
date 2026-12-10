// ver.pekeronapp.com: puente a las vistas previas del servidor de pagos (pekeron-pagos).
// Solo deja pasar las páginas de vista previa (/v), sus fotos (/v/img) y el logo; todo lo demás va a pekeronapp.com.
const PAGOS = 'https://pekeron-pagos.jediaz159.workers.dev';
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (!/^\/(v|v\/img|mail\/logo)$/.test(u.pathname)) return Response.redirect('https://pekeronapp.com/', 302);
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('', { status: 405 });
    const r = new Request(req.url, { method: 'GET', headers: req.headers });
    const res = env.PAGOS ? await env.PAGOS.fetch(r) : await fetch(PAGOS + u.pathname + u.search, { headers: req.headers });
    return req.method === 'HEAD' ? new Response(null, { status: res.status, headers: res.headers }) : res;
  }
};
