// Acceso de administrador a Firestore desde el servidor de pagos, con una cuenta de servicio de Firebase
// (secreto FB_SA = el JSON que descarga Firebase). Solo lo usa el servidor para extender el abono de una tienda
// cuando Mercado Pago confirma un cobro; nunca sale del servidor.

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uStr = (s) => b64u(new TextEncoder().encode(s));
let MEM = null;

async function firmar(sa, claims) {
  const pem = String(sa.private_key || '').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const data = b64uStr(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64uStr(JSON.stringify(claims));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(data));
  return data + '.' + b64u(sig);
}
export async function adminToken(env) {
  if (MEM && MEM.exp - Date.now() > 300000) return MEM.t;
  if (!env.FB_SA) throw new Error('Falta la cuenta de servicio de Firebase (FB_SA).');
  const sa = typeof env.FB_SA === 'string' ? JSON.parse(env.FB_SA) : env.FB_SA;
  const now = Math.floor(Date.now() / 1000);
  const jwt = await firmar(sa, { iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + jwt });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new Error('google token ' + r.status);
  MEM = { t: d.access_token, exp: Date.now() + (d.expires_in || 3600) * 1000 };
  return MEM.t;
}
export function _reset() { MEM = null; }

// ---------- conversión de valores ----------
// Un número envuelto como { __ts: ms } se guarda como fecha de Firestore (Timestamp).
export const TS = (ms) => ({ __ts: ms });
export function toFs(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFs) } };
  if (v && typeof v === 'object' && '__ts' in v) return { timestampValue: new Date(v.__ts).toISOString() };
  const fields = {}; for (const k in v) if (v[k] !== undefined) fields[k] = toFs(v[k]);
  return { mapValue: { fields } };
}
export function fromFs(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return Date.parse(v.timestampValue);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFs);
  if ('mapValue' in v) { const o = {}, f = v.mapValue.fields || {}; for (const k in f) o[k] = fromFs(f[k]); return o; }
  return null;
}

const base = (env) => 'https://firestore.googleapis.com/v1/projects/' + env.FB_PROJECT + '/databases/(default)/documents';
export async function aGet(env, path) {
  const r = await fetch(base(env) + '/' + path, { headers: { Authorization: 'Bearer ' + await adminToken(env) } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('fs get ' + r.status);
  const d = await r.json(); return fromFs({ mapValue: { fields: d.fields || {} } });
}
// Reemplaza el documento entero (lo crea si no existe).
export async function aSet(env, path, obj) {
  const r = await fetch(base(env) + '/' + path, { method: 'PATCH', headers: { Authorization: 'Bearer ' + await adminToken(env), 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: toFs(obj).mapValue.fields }) });
  if (!r.ok) throw new Error('fs set ' + r.status);
}
// Ids de las tiendas cuyo campo `campo` es igual a `valor` (ej. sucursales: main == sid).
export async function aWhere(env, coleccion, campo, valor) {
  const r = await fetch(base(env) + ':runQuery', { method: 'POST', headers: { Authorization: 'Bearer ' + await adminToken(env), 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coleccion }], where: { fieldFilter: { field: { fieldPath: campo }, op: 'EQUAL', value: toFs(valor) } }, select: { fields: [{ fieldPath: campo }] } } }) });
  if (!r.ok) throw new Error('fs query ' + r.status);
  const d = await r.json();
  return (Array.isArray(d) ? d : []).filter((x) => x.document).map((x) => x.document.name.split('/').pop());
}

// Cambia solo algunos campos (los que valen null se borran).
export async function aMerge(env, path, obj) {
  const keys = Object.keys(obj), fields = {};
  keys.forEach((k) => { if (obj[k] !== null && obj[k] !== undefined) fields[k] = toFs(obj[k]); });
  const q = keys.map((k) => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
  const r = await fetch(base(env) + '/' + path + '?' + q, { method: 'PATCH', headers: { Authorization: 'Bearer ' + await adminToken(env), 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
  if (!r.ok) throw new Error('fs merge ' + r.status);
}
// Crea o reemplaza varios documentos de una vez (hasta 500 por llamada): [{ path, obj }].
export async function aCommit(env, docs) {
  const raiz = 'projects/' + env.FB_PROJECT + '/databases/(default)/documents/';
  for (let i = 0; i < docs.length; i += 450) {
    const writes = docs.slice(i, i + 450).map((d) => ({ update: { name: raiz + d.path, fields: toFs(d.obj).mapValue.fields } }));
    const r = await fetch(base(env) + ':commit', { method: 'POST', headers: { Authorization: 'Bearer ' + await adminToken(env), 'Content-Type': 'application/json' }, body: JSON.stringify({ writes }) });
    if (!r.ok) throw new Error('fs commit ' + r.status);
  }
}
// Suma `n` al campo `campo` del documento (lo crea si no existe) y devuelve el valor nuevo. `extra`: otros campos a guardar.
export async function aIncr(env, path, campo, n, extra) {
  const raiz = 'projects/' + env.FB_PROJECT + '/databases/(default)/documents/', e = extra || {};
  const w = { update: { name: raiz + path, fields: toFs(e).mapValue.fields }, updateMask: { fieldPaths: Object.keys(e) }, updateTransforms: [{ fieldPath: campo, increment: { integerValue: String(n) } }] };
  const r = await fetch(base(env) + ':commit', { method: 'POST', headers: { Authorization: 'Bearer ' + await adminToken(env), 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: [w] }) });
  if (!r.ok) throw new Error('fs incr ' + r.status);
  const d = await r.json(), t = ((d.writeResults || [])[0] || {}).transformResults || [];
  return +((t[0] || {}).integerValue || 0);
}
// Consulta con filtros de igualdad dentro de `parent` (ej. 'stores/abc' para sus members). Devuelve [{ id, path, x }].
export async function aQuery(env, parent, coleccion, filtros, todas) {
  const where = filtros && filtros.length ? (filtros.length === 1 ? { fieldFilter: { field: { fieldPath: filtros[0][0] }, op: 'EQUAL', value: toFs(filtros[0][1]) } }
    : { compositeFilter: { op: 'AND', filters: filtros.map(([f, v]) => ({ fieldFilter: { field: { fieldPath: f }, op: 'EQUAL', value: toFs(v) } })) } }) : undefined;
  const r = await fetch(base(env) + (parent ? '/' + parent : '') + ':runQuery', { method: 'POST', headers: { Authorization: 'Bearer ' + await adminToken(env), 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coleccion, allDescendants: !!todas }], ...(where ? { where } : {}) } }) });
  if (!r.ok) throw new Error('fs query ' + r.status);
  const d = await r.json();
  return (Array.isArray(d) ? d : []).filter((x) => x.document).map((x) => { const p = x.document.name.split('/documents/')[1] || x.document.name; return { id: p.split('/').pop(), path: p, x: fromFs({ mapValue: { fields: x.document.fields || {} } }) }; });
}

// Tiendas "huérfanas": el documento principal se borró pero sus datos (subcolecciones) siguen guardados.
export async function aFaltantes(env, coleccion) {
  const out = []; let tok = '';
  for (let i = 0; i < 20; i++) {
    const r = await fetch(base(env) + '/' + coleccion + '?showMissing=true&pageSize=300&mask.fieldPaths=name' + (tok ? '&pageToken=' + encodeURIComponent(tok) : ''), { headers: { Authorization: 'Bearer ' + await adminToken(env) } });
    if (!r.ok) throw new Error('fs list ' + r.status);
    const d = await r.json();
    (d.documents || []).forEach((x) => { if (!x.createTime) out.push(x.name.split('/').pop()); });
    if (!d.nextPageToken) break; tok = d.nextPageToken;
  }
  return out;
}
