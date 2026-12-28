// Web Push ohne Zusatzdienst: VAPID (RFC 8292) und Verschlüsselung aes128gcm (RFC 8291).
import { VULKANE } from './config.js';
import { optionen, melden } from './optionen.js';
const enc = new TextEncoder(), sub = crypto.subtle;
export const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
export const unb64 = s => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const hkdf = async (salt, ikm, info, n) => new Uint8Array(await sub.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await sub.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));

export async function verschluessle(text, p256dh, auth) {
  const ua = unb64(p256dh), eph = await sub.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = new Uint8Array(await sub.exportKey('raw', eph.publicKey));
  const uaKey = await sub.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const geheim = new Uint8Array(await sub.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(unb64(auth), geheim, cat(enc.encode('WebPush: info\0'), ua, pub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await sub.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await sub.encrypt({ name: 'AES-GCM', iv: nonce }, key, cat(enc.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, pub.length]), pub, ct);
}

export async function vapid(endpoint, env, jetzt = Date.now()) {
  const t = o => b64(enc.encode(JSON.stringify(o)));
  const kopf = t({ typ: 'JWT', alg: 'ES256' }) + '.' + t({ aud: new URL(endpoint).origin, exp: Math.floor(jetzt / 1000) + 43200, sub: env.VAPID_SUBJECT });
  const k = await sub.importKey('jwk', JSON.parse(env.VAPID_PRIVATE), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return `vapid t=${kopf}.${b64(await sub.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, enc.encode(kopf)))}, k=${env.VAPID_PUBLIC}`;
}

async function sende(env, s, daten) {
  const r = await fetch(s.endpoint, { method: 'POST', headers: { authorization: await vapid(s.endpoint, env), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '21600', urgency: 'high' }, body: await verschluessle(JSON.stringify(daten), s.p256dh, s.auth) });
  if (r.status === 404 || r.status === 410) await env.DB.prepare('DELETE FROM subs WHERE endpoint=?').bind(s.endpoint).run();
  return r.status;
}

/** Schickt ein Ereignis an alle Geräte, deren Einstellungen es zulassen. Gibt die Zahl der Zustellungen zurück. */
export async function melde(env, e, vorher = null) {
  if (!env.VAPID_PRIVATE) return 0;
  const { results } = await env.DB.prepare('SELECT * FROM subs').all(); let n = 0;
  for (const s of results) if (melden(liesOpts(s), e, vorher, Date.now())) {
    const st = await sende(env, s, { titel: e.vulkan ? `${VULKANE[e.vulkan].name}: ${e.title}` : e.title, text: e.text, id: e.id }).catch(x => x.message);
    if (st >= 200 && st < 300) n++; else console.error('Push fehlgeschlagen', st);
  }
  return n;
}
const liesOpts = s => optionen(s.opts && JSON.parse(s.opts), s.vulkane.split(','));
/** Niedrigste von einem Gerät gewünschte Schwelle, höchstens aber der Standard. */
export async function schwelle(env, vulkan, art, standard) {
  const { results } = await env.DB.prepare('SELECT vulkane, opts FROM subs').all();
  return Math.min(standard, ...results.map(s => liesOpts(s).vulkane[vulkan]).filter(v => v.an && v[art] > 0).map(v => v[art]));
}

const erlaubt = h => /(^|\.)push\.apple\.com$|^fcm\.googleapis\.com$|(^|\.)push\.services\.mozilla\.com$|(^|\.)notify\.windows\.com$/.test(h);
export async function abonnieren(env, d) {
  const u = new URL(d.abo.endpoint), o = optionen(d.opts, d.vulkane), v = Object.keys(o.vulkane).filter(x => o.vulkane[x].an);
  if (u.protocol !== 'https:' || !erlaubt(u.hostname)) return { fehler: 'Unbekannter Push-Dienst' };
  await env.DB.prepare('INSERT OR REPLACE INTO subs (endpoint, p256dh, auth, vulkane, created, opts) VALUES (?,?,?,?,?,?)').bind(u.href, d.abo.keys.p256dh, d.abo.keys.auth, v.join(','), Date.now(), JSON.stringify(o)).run();
  return { ok: true };
}
export async function gespeichert(env, d) {
  const s = d.endpoint && await env.DB.prepare('SELECT vulkane, opts FROM subs WHERE endpoint=?').bind(d.endpoint).first();
  return { aktiv: !!s, opts: s ? liesOpts(s) : optionen(null) };
}
export async function abmelden(env, d) { await env.DB.prepare('DELETE FROM subs WHERE endpoint=?').bind(d.endpoint).run(); return { ok: true }; }
export async function testen(env, d) {
  const s = await env.DB.prepare('SELECT * FROM subs WHERE endpoint=?').bind(d.endpoint).first();
  if (!s) return { fehler: 'Dieses Gerät ist nicht angemeldet' };
  const st = await sende(env, s, { titel: 'Seismos', text: 'Push funktioniert. Du wirst bei stärkeren Aktivitäten benachrichtigt.' });
  return st >= 200 && st < 300 ? { ok: true } : { fehler: 'Push-Dienst antwortete mit ' + st };
}
