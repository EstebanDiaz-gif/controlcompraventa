# Prueba del catálogo web de Gestión con el resumen (fase 4.1), sin red: Firebase se reemplaza por stub/.
# Uso: python3 -m http.server 8090 (desde la raíz del repo) y luego: python3 pruebas-e2e/catalogo_resumen.py
import json, os, sys
from playwright.sync_api import sync_playwright
AQUI = os.path.dirname(os.path.abspath(__file__))
D = json.load(open(sys.argv[1] if len(sys.argv) > 1 else '/tmp/cat-datos.json'))
URL = 'http://localhost:8090/catalogo.html?t=t1'
res = []
def ok(c, m): res.append((bool(c), m)); print(('OK   ' if c else 'FALLA') + ' ' + m)

def servir(cuerpo):
    return lambda r: r.fulfill(status=200, content_type='text/javascript', body=cuerpo)

def abrir(pw, db, denegar):
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 390, 'height': 844})
    for nom in ['firebase-app', 'firebase-auth', 'firebase-firestore']:
        cuerpo = open(os.path.join(AQUI, 'stub', nom + '.js')).read()
        pg.route('**/firebasejs/10.12.2/' + nom + '.js', servir(cuerpo))
    pg.route(lambda u: not u.startswith('http://localhost') and '/firebasejs/' not in u, lambda r: r.abort())
    pg.add_init_script('window.__DB=' + json.dumps(db) + ';window.__DENEGAR=' + json.dumps(denegar) + ';window.__LECTURAS=[];')
    pg.goto(URL, wait_until='domcontentloaded'); pg.wait_for_timeout(3000)
    return b, pg

with sync_playwright() as pw:
    base = dict(D['db']); con = dict(base); con.update(D['resumen'])
    # A: con resumen → nunca lee el stock
    b, pg = abrir(pw, con, [])
    t = pg.inner_text('body'); L = pg.evaluate('window.__LECTURAS')
    ok(not any(x.startswith('stores/t1/stock') for x in L), 'A: con resumen no lee el stock (' + ', '.join(L) + ')')
    for n in ['Zapatilla Run', 'Remera Lisa', 'Buzo Canguro', 'Gorra Solo Local']: ok(n in t, 'A: muestra ' + n)
    ok('Producto Oculto' not in t, 'A: no muestra el oculto')
    ok('Últimas unidades' in t, 'A: "Últimas unidades" en la remera')
    ok(pg.evaluate("document.querySelectorAll('img[src^=\"data:image/jpeg\"]').length") >= 3, 'A: cargan las fotos del bloque cat_i')
    ok(('30.000' not in t) and ('4.000' not in t), 'A: no aparece ningún costo')
    pg.screenshot(path='/tmp/cat-A.png'); textoA = t; b.close()
    # B: sin resumen (antes de migrar) → lee el stock como hoy y muestra lo mismo
    b, pg = abrir(pw, base, [])
    t = pg.inner_text('body'); L = pg.evaluate('window.__LECTURAS')
    ok(any(x.startswith('stores/t1/stock') for x in L), 'B: sin resumen sigue leyendo el stock (catálogos existentes)')
    for n in ['Zapatilla Run', 'Remera Lisa', 'Buzo Canguro']: ok(n in t, 'B: muestra ' + n)
    b.close()
    # C: resumen + stock cerrado (reglas del paso B) → funciona igual
    b, pg = abrir(pw, con, ['stores/t1/stock'])
    t = pg.inner_text('body')
    ok('Zapatilla Run' in t and 'Buzo Canguro' in t, 'C: con el stock cerrado el catálogo funciona con el resumen')
    pg.screenshot(path='/tmp/cat-C.png'); b.close()
    # D: sin resumen + stock cerrado → aviso, sin romperse
    b, pg = abrir(pw, base, ['stores/t1/stock'])
    t = pg.inner_text('body')
    ok('se está preparando' in t, 'D: sin resumen y con el stock cerrado muestra "se está preparando"')
    b.close()
    # E: recargo nocturno de main (noc.cat) sobre precios del resumen: 32.000 + 10 % = 35.200
    db = dict(con); db['stores/t1/public/info'] = dict(db['stores/t1/public/info'], noc={'p': 10, 'man': 'on', 'cat': True})
    b, pg = abrir(pw, db, ['stores/t1/stock'])
    t = pg.inner_text('body')
    ok('35.200' in t and '32.000' not in t, 'E: recargo nocturno aplicado a los precios del resumen')
    b.close()
print('\n%d/%d' % (sum(1 for c, _ in res if c), len(res)))
sys.exit(0 if all(c for c, _ in res) else 1)
