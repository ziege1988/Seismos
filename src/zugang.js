// Privater Zugang über einen Code (Secret ACCESS_CODE).
const enc = new TextEncoder();
const antwort = (d, s, h = {}) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });

async function hmac(key, text) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const gleich = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const marke = async env => hex(await hmac(env.ACCESS_CODE, 'seismos-sitzung-1'));

/** Gibt null zurück, wenn der Zugang erlaubt ist, sonst die Fehlerantwort. */
export async function pruefeZugang(req, env) {
  if (!env.ACCESS_CODE) return antwort({ fehler: 'Zugangscode ist noch nicht eingerichtet' }, 503);
  const c = /(?:^|;\s*)seismos=([0-9a-f]+)/.exec(req.headers.get('cookie') || '') || /^Bearer ([0-9a-f]+)$/.exec(req.headers.get('authorization') || ''); // Cookie am Handy, Kopfzeile auf dem Tablet
  return c && gleich(c[1], await marke(env)) ? null : antwort({ fehler: 'Anmeldung nötig' }, 401);
}

export async function login(req, env) {
  if (!env.ACCESS_CODE) return antwort({ fehler: 'Zugangscode ist noch nicht eingerichtet' }, 503);
  const k = 'login:' + Math.floor(Date.now() / 9e5); // höchstens 20 Fehlversuche je Viertelstunde
  const n = +(await env.DB.prepare('SELECT v FROM state WHERE k=?').bind(k).first())?.v || 0;
  if (n >= 20) return antwort({ fehler: 'Zu viele Versuche. Bitte in 15 Minuten erneut.' }, 429);
  const { code, tafel } = await req.json().catch(() => ({}));
  const ok = gleich(hex(await hmac('v', String(code ?? '').trim())), hex(await hmac('v', env.ACCESS_CODE)));
  if (!ok) {
    await env.DB.batch([env.DB.prepare("DELETE FROM state WHERE k LIKE 'login:%' AND k<>?").bind(k), env.DB.prepare("INSERT INTO state VALUES (?, '1') ON CONFLICT(k) DO UPDATE SET v=CAST(v AS INTEGER)+1").bind(k)]);
    return antwort({ fehler: 'Der Code stimmt nicht.' }, 401);
  }
  if (tafel === true) return antwort({ ok: true, zugang: await marke(env) }, 200); // eingebettet kämen Cookies nicht an
  const sicher = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return antwort({ ok: true }, 200, { 'set-cookie': `seismos=${await marke(env)}; Path=/; Max-Age=34560000; HttpOnly; SameSite=Strict${sicher}` });
}
