# Prueba de verificar-resumen.html con Firebase simulado (stub/). Uso igual que catalogo_resumen.py.
import json, os, sys
from playwright.sync_api import sync_playwright
AQUI = os.path.dirname(os.path.abspath(__file__))
D = json.load(open(sys.argv[1] if len(sys.argv) > 1 else '/tmp/cat-datos.json'))
res = []
def ok(c, m): res.append(bool(c)); print(('OK   ' if c else 'FALLA') + ' ' + m)
def servir(c): return lambda r: r.fulfill(status=200, content_type='text/javascript', body=c)
def correr(pw, db):
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg = b.new_page()
    for nom in ['firebase-app', 'firebase-auth', 'firebase-firestore']:
        pg.route('**/firebasejs/10.12.2/' + nom + '.js', servir(open(os.path.join(AQUI, 'stub', nom + '.js')).read()))
    pg.route(lambda u: not u.startswith('http://localhost') and '/firebasejs/' not in u, lambda r: r.abort())
    pg.add_init_script('window.__DB=' + json.dumps(db) + ';window.__USER={uid:"own",email:"dueño@pekeron"};')
    pg.goto('http://localhost:8090/verificar-resumen.html', wait_until='domcontentloaded'); pg.wait_for_timeout(1500)
    pg.click('#ir'); pg.wait_for_timeout(1500)
    t = pg.inner_text('body'); b.close(); return t
with sync_playwright() as pw:
    db = dict(D['db']); db['stores/t1'] = {'owner': 'x'}
    t = correr(pw, db)
    ok('Falta el resumen' in t, 'sin resumen: lo marca como faltante')
    ok('7 fichas con costo' in t or 'fichas públicas con costo' in t, 'detecta costos en el stock público de la tienda de prueba')
    db.update(D['resumen'])
    for k in list(db):
        if k.startswith('stores/t1/stock/'): db[k] = {x: v for x, v in db[k].items() if x != 'c'}
    db['stores/t1/public/cat'] = dict(db['stores/t1/public/cat'], on=True, ih='')
    t = correr(pw, db)
    ok('ningún costo' in t, 'sin costos: lo informa')
print('%d/%d' % (sum(res), len(res))); sys.exit(0 if all(res) else 1)
