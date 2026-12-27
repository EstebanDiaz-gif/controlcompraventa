# Fase 4.2: tarjeta de Gestión para conectar la cuenta del marketplace (feria.js) en Chrome, con Firebase simulado
# (stub/) y el servidor del marketplace interceptado. Uso: python3 -m http.server 8090 (raíz) y este archivo.
import json, os, sys
from playwright.sync_api import sync_playwright
AQUI = os.path.dirname(os.path.abspath(__file__))
res = []
def ok(c, m): res.append(bool(c)); print(('OK   ' if c else 'FALLA') + ' ' + m)
def servir(c): return lambda r: r.fulfill(status=200, content_type='text/javascript', body=c)
HARNESS = """<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<link rel=stylesheet href="/app.css" onerror="this.remove()"><style>body{font-family:system-ui;margin:0;padding:12px;background:#f3f1ea}.card{background:#fff;border-radius:18px;padding:16px}
.k{color:#555;font-size:14px}.go{display:block;width:100%;padding:14px;border:0;border-radius:14px;background:#1b3f8f;color:#fff;font-weight:700;font-size:16px}.go.alt{background:#e8ecf7;color:#1b3f8f}
input,select{width:100%;box-sizing:border-box;padding:12px;font-size:16px;border:1px solid #ccc;border-radius:12px}label{display:block;margin-top:10px;font-weight:600}:root{--line:#eef0f5}</style>
<div id=s-team></div><script type=module>
import {feriaCard,feriaWire} from '/feria.js';
const ctx = () => ({ db: {}, sid: 's1', admin: true, pub: { enabled: true, slug: 'urbana' }, biz: 'ropa', redibujar: pintar, fail: (e) => { window.__FALLA = String(e); } });
function pintar(){ document.getElementById('s-team').innerHTML = feriaCard(ctx()); }
window.alert = (m) => { (window.__ALERTAS = window.__ALERTAS || []).push(m); }; window.confirm = () => true;
pintar(); feriaWire(document.getElementById('s-team'), ctx); window.__listo = true;
</script>"""
def abrir(pw, db, api, ancho=390):
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg = b.new_page(viewport={'width': ancho, 'height': 860})
    for nom in ['firebase-app', 'firebase-auth', 'firebase-firestore']:
        pg.route('**/firebasejs/10.12.2/' + nom + '.js', servir(open(os.path.join(AQUI, 'stub', nom + '.js')).read()))
    pg.route('http://localhost:8090/__harness.html', lambda r: r.fulfill(status=200, content_type='text/html', body=HARNESS))
    pedidos = []
    def vinculo(route):
        req = route.request; accion = req.url.rsplit('/', 1)[1]; pedidos.append((accion, req.headers.get('authorization'), req.post_data))
        estado, cuerpo = api(accion, json.loads(req.post_data or '{}'))
        route.fulfill(status=estado, content_type='application/json', body=json.dumps(cuerpo), headers={'access-control-allow-origin': '*'})
    pg.route('https://feria-pekeron.pages.dev/api/vinculo/*', vinculo)
    pg.route(lambda u: not u.startswith('http://localhost') and '/firebasejs/' not in u and 'feria-pekeron.pages.dev' not in u, lambda r: r.abort())
    pg.add_init_script('window.__DB=' + json.dumps(db) + ';window.__USER={uid:"a1",email:"admin@tienda.com"};')
    pg.goto('http://localhost:8090/__harness.html', wait_until='domcontentloaded'); pg.wait_for_timeout(1200)
    return b, pg, pedidos

BASE = {'feria/s1': {'slug': 'urbana', 'prov': 'Tucumán', 'loc': 'Yerba Buena', 'cat': 'ropa', 'at': 1}}
INFO = {'sid': 's1', 'slug': 'urbana', 'vendedor': {'nombre': 'Lucía Vende', 'email': 'lu•••@correo.com'}, 'uid': 'uidLucia', 'fg': 'NONCE1234567890A', 'vence': 9e12}
with sync_playwright() as pw:
    # Conectar: código → revisar cuenta → confirmar
    def api_ok(accion, b):
        if accion == 'ver': return (200, INFO) if b.get('codigo') == 'ABCD-EFGH' else (404, {'error': 'El código no es válido o ya venció. Pedile uno nuevo al vendedor.'})
        if accion == 'confirmar': return 200, {'ok': True}
        return 200, {'ok': True}
    b, pg, ped = abrir(pw, dict(BASE), api_ok)
    t = pg.inner_text('#s-team')
    ok('Cuenta del marketplace' in t and 'Conectar cuenta' in t, 'la tarjeta ofrece conectar la cuenta (tienda en el marketplace)')
    pg.click('[data-feria="vini"]'); pg.wait_for_timeout(200)
    pg.fill('#fer_cod', 'abc'); pg.click('[data-feria="vver"]'); pg.wait_for_timeout(200)
    ok('8 letras y números' in pg.inner_text('#s-team'), 'valida el largo del código sin llamar al servidor')
    ok(not ped, 'no llamó al servidor con un código incompleto')
    pg.fill('#fer_cod', 'ZZZZ-ZZZZ'); pg.click('[data-feria="vver"]'); pg.wait_for_timeout(500)
    ok('no es válido o ya venció' in pg.inner_text('#s-team'), 'muestra el error del servidor (código inválido)')
    pg.fill('#fer_cod', 'ABCD-EFGH'); pg.click('[data-feria="vver"]'); pg.wait_for_timeout(500)
    t = pg.inner_text('#s-team')
    ok('Lucía Vende' in t and 'lu•••@correo.com' in t and 'Sí, conectar' in t, 'muestra a qué cuenta se conecta antes de confirmar')
    ok(ped[-1][1] == 'Bearer token-a1', 'manda el token de Gestión del administrador')
    pg.screenshot(path='/tmp/gestion-vinculo-revisar.png', full_page=True)
    pg.click('[data-feria="vconf"]'); pg.wait_for_timeout(600)
    d = pg.evaluate("window.__DB['feria/s1']")
    ok(d.get('fu') == 'uidLucia' and d.get('fg') == 'NONCE1234567890A' and d.get('loc') == 'Yerba Buena', 'guarda la autorización (fu/fg) sin perder zona ni categoría')
    ok([p[0] for p in ped][-1] == 'confirmar', 'después de guardar, pide la confirmación al servidor')
    ok('Desconectar cuenta' in pg.inner_text('#s-team'), 'queda conectada')
    pg.screenshot(path='/tmp/gestion-vinculo-conectada.png', full_page=True)
    # Guardar zona/categoría no desconecta
    pg.fill('#fer_loc', 'Tafí Viejo'); pg.click('[data-feria="save"]'); pg.wait_for_timeout(500)
    d = pg.evaluate("window.__DB['feria/s1']")
    ok(d.get('fu') == 'uidLucia' and d.get('loc') == 'Tafí Viejo', 'al guardar zona/categoría se conserva la conexión')
    # Desconectar
    pg.click('[data-feria="vdesc"]'); pg.wait_for_timeout(600)
    d = pg.evaluate("window.__DB['feria/s1']")
    ok('fu' not in d and 'fg' not in d and d.get('loc') == 'Tafí Viejo', 'desconectar quita la autorización y conserva lo demás')
    ok('desvincular-gestion' in [p[0] for p in ped], 'avisa al servidor para cortar el vínculo en el momento')
    b.close()
    # Si el servidor rechaza la confirmación, se quita la autorización recién guardada
    def api_rechaza(accion, b):
        if accion == 'ver': return 200, INFO
        return 409, {'error': 'Ese código ya se usó.'}
    b, pg, ped = abrir(pw, dict(BASE), api_rechaza)
    pg.click('[data-feria="vini"]'); pg.fill('#fer_cod', 'ABCD-EFGH'); pg.click('[data-feria="vver"]'); pg.wait_for_timeout(500)
    pg.click('[data-feria="vconf"]'); pg.wait_for_timeout(700)
    d = pg.evaluate("window.__DB['feria/s1']")
    ok('fu' not in d and 'Ese código ya se usó' in pg.inner_text('#s-team'), 'si el servidor rechaza, se revierte la autorización y se explica')
    b.close()
    # Empleado: las reglas rechazan guardar la autorización
    b, pg, ped = abrir(pw, dict(BASE), lambda a, x: (200, INFO))
    pg.evaluate("window.__DENEGAR_ESCRITURA=['feria/']")
    pg.click('[data-feria="vini"]'); pg.fill('#fer_cod', 'ABCD-EFGH'); pg.click('[data-feria="vver"]'); pg.wait_for_timeout(500)
    pg.click('[data-feria="vconf"]'); pg.wait_for_timeout(600)
    ok('Solo un administrador' in pg.inner_text('#s-team') and 'confirmar' not in [p[0] for p in ped], 'sin permiso de administrador no confirma')
    b.close()
print('%d/%d' % (sum(res), len(res))); sys.exit(0 if all(res) else 1)
