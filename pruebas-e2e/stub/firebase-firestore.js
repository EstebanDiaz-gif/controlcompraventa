// Firestore en memoria para probar el catálogo sin red. window.__DB = { 'ruta/doc': datos }, window.__LECTURAS = [rutas].
const DB = () => window.__DB || (window.__DB = {});
const L = () => window.__LECTURAS || (window.__LECTURAS = []);
const DEN = () => window.__DENEGAR || [];
const den = (ruta) => DEN().some((p) => ruta.startsWith(p));
const join = (a) => a.filter((x) => typeof x === 'string').join('/');
export const getFirestore = () => ({});
export const doc = (db, ...p) => ({ t: 'doc', ruta: join(p), id: p[p.length - 1] });
export const collection = (db, ...p) => ({ t: 'col', ruta: join(p) });
export const where = (f, op, v) => ({ f, op, v });
export const query = (c, ...w) => ({ t: 'col', ruta: c.ruta, w });
const snapDoc = (ruta) => { const v = DB()[ruta]; return { id: ruta.split('/').pop(), exists: () => v !== undefined, data: () => (v === undefined ? undefined : JSON.parse(JSON.stringify(v))) }; };
export async function getDoc(r) { L().push(r.ruta); if (den(r.ruta)) throw Object.assign(new Error('denegado'), { code: 'permission-denied' }); return snapDoc(r.ruta); }
export async function getDocs(q) {
  L().push(q.ruta + '/*'); if (den(q.ruta)) throw Object.assign(new Error('denegado'), { code: 'permission-denied' });
  const pre = q.ruta + '/';
  const docs = Object.keys(DB()).filter((k) => k.startsWith(pre) && !k.slice(pre.length).includes('/')).map(snapDoc)
    .filter((s) => (q.w || []).every((w) => (w.op === '==' ? s.data()[w.f] === w.v : true)));
  return { docs, size: docs.length, empty: !docs.length, forEach: (fn) => docs.forEach(fn) };
}
export function onSnapshot(r, cb, err) { (r.t === 'doc' ? getDoc(r) : getDocs(r)).then(cb, err || (() => {})); return () => {}; }
export async function setDoc(r, d, o) { const W = window.__DENEGAR_ESCRITURA || []; if (W.some((p) => r.ruta.startsWith(p))) throw Object.assign(new Error('denegado'), { code: 'permission-denied' });
  DB()[r.ruta] = o && o.merge ? Object.assign({}, DB()[r.ruta], d) : JSON.parse(JSON.stringify(d)); (window.__ESCRITURAS || (window.__ESCRITURAS = [])).push(r.ruta); }
export async function updateDoc(r, d) { DB()[r.ruta] = Object.assign({}, DB()[r.ruta], d); }
export async function deleteDoc(r) { delete DB()[r.ruta]; }
export const writeBatch = () => ({ set() {}, update() {}, delete() {}, commit: async () => {} });
export const increment = (n) => n; export const deleteField = () => null; export const serverTimestamp = () => Date.now();
export const arrayUnion = (...a) => a; export const runTransaction = async (db, fn) => fn({ get: getDoc, set() {}, update() {} });
