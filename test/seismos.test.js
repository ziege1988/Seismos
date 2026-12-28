import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeMseed, tremorRms } from '../src/mseed.js';
import { parseUplift } from '../src/pdf.js';
import * as Q from '../src/quellen.js';
import { schwaerme, auffaellig, waehleBilder } from '../src/regeln.js';
import { bebenAnalyse, bebenOrte, gesamtAnalyse, warnungen } from '../src/analyse.js';
import { optionen, melden, ruhezeit } from '../src/optionen.js';
import { ausfaelle } from '../src/ausfall.js';
import { aufgabe } from '../src/cron.js';
import { verschluessle, vapid, b64, unb64 } from '../src/push.js';

const lade = n => { const b = readFileSync(new URL(n, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };

test('miniSEED: fünf Minuten Stromboli-Signal', () => {
  const d = decodeMseed(lade('stre.mseed'));
  assert.equal(d.rate, 100); assert.ok(d.samples.length >= 30000);
  // Jeder Sprung bliebe bei Dekodierfehlern um Größenordnungen höher.
  let m = 0; for (let i = 1; i < d.samples.length; i++) m = Math.max(m, Math.abs(d.samples[i] - d.samples[i - 1]));
  assert.ok(m < 20000, 'Sprung ' + m);
  const r = tremorRms(d, 1199520000); assert.ok(r > 0.1 && r < 100);
});
test('Tremor: Sinus mit bekannter Amplitude', () => {
  const samples = Float64Array.from({ length: 30000 }, (_, i) => 1000 * Math.sin(2 * Math.PI * 2 * i / 100));
  assert.ok(Math.abs(tremorRms({ rate: 100, samples }, 1e9) - 1000 / Math.SQRT2 / 1e3) < 0.03);
});
test('Fotoauswahl: Ausbruch fällt auf, Wolken nicht', () => {
  const M = 18e4, g = new Map([13300, 13400, 17312, 13500, 13450, 14800, 15600, 15900, 15700, 15200].map((b, i) => [i * M, b]));
  const a = auffaellig(g); assert.equal(waehleBilder(a)[0].t, 2 * M); assert.ok(a.every(x => x.t === 2 * M || x.score < 1500));
  assert.equal(auffaellig(g, true).length, 10);
});
test('GOSSIP: beide Zeitformate, Ausschnitt, leere Magnitude', () => {
  const c = 'halbe,zeile\n56075,2026-12-22 21:31:56.009,40.8,14.1,0.15,3.2,0.3,flegrei,earthquake,Rivisto\n1,2024/12/27 17:39:31,,,,,,flegrei,earthquake,Bollettino\n';
  const r = Q.leseGossip(c, true);
  assert.equal(r.length, 2); assert.equal(r[0].t, Date.UTC(2026, 11, 22, 21, 31, 56, 9)); assert.equal(r[0].mag, 3.2); assert.equal(r[1].mag, null);
});
test('FDSN und Kameraadresse', () => {
  const r = Q.leseFdsn('#x\n48415612|2026-12-26T13:21:40.540000|37.743|14.887|6.1|A||||ML|1.4|--|Bronte|earthquake\n');
  assert.deepEqual([r[0].t, r[0].mag], [Date.UTC(2026, 11, 26, 13, 21, 40, 540), 1.4]);
  assert.match(Q.kameraUrl('Sct', Date.UTC(2026, 11, 27, 19, 56)), /Sct\/20261227\/1900\/Sct0398\.jpg$/);
});
test('Bulletin: letzte Rate zählt', () => {
  assert.deepEqual(parseUplift('di circa 10-12 ±1 mm/mese. Poi circa 15±1 mm/mese. sollevamento totale registrato è di circa 34 cm da gennaio 2025'), { rate: 15, err: 1, total: 34 });
  assert.equal(parseUplift('nichts'), null);
});
test('Schwarm: einmal melden, dann Pause', () => {
  const q = Array.from({ length: 40 }, (_, i) => ({ t: 1.7e12 + i * 6e4 }));
  assert.equal(schwaerme('flegrei', q).length, 1); assert.equal(schwaerme('flegrei', q.slice(0, 14)).length, 0);
  assert.equal(schwaerme('flegrei', q, 1.7e12).length, 0);
});
test('Galerie hält Abstand', () => {
  const b = waehleBilder([{ t: 0, score: 9 }, { t: 6e5, score: 8 }, { t: 36e5, score: 5 }]);
  assert.deepEqual(b.map(x => x.score), [9, 5]);
});
test('Analyse ohne Beben', () => assert.equal(bebenAnalyse('vesuv', 24, [], 2, 1).titel, 'Keine Beben'));
test('Zeitplan: jede Aufgabe kommt vor', () => {
  const s = new Set(Array.from({ length: 1440 }, (_, i) => aufgabe(i * 6e4)));
  assert.deepEqual([...s].sort(), ['aufnahmen', 'beben-etna', 'beben-flegrei', 'beben-laach', 'beben-stromboli', 'beben-vesuv', 'forschung', 'hebung', 'kamera-etna', 'kamera-stromboli', 'tremor-etna', 'tremor-stromboli', 'vona', 'waerme-N20', 'waerme-N21']);
});
test('Push: Empfänger kann entschlüsseln, Signatur stimmt', async () => {
  const s = crypto.subtle, enc = new TextEncoder(), ua = await s.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = new Uint8Array(await s.exportKey('raw', ua.publicKey)), auth = crypto.getRandomValues(new Uint8Array(16));
  const m = await verschluessle('Glück auf', b64(pub), b64(auth)), salt = m.slice(0, 16), as = m.slice(21, 86);
  const H = async (salt, ikm, info, n) => new Uint8Array(await s.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await s.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
  const z = await s.deriveBits({ name: 'ECDH', public: await s.importKey('raw', as, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, ua.privateKey, 256);
  const ikm = await H(auth, z, Buffer.concat([enc.encode('WebPush: info\0'), pub, as]), 32);
  const k = await s.importKey('raw', await H(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
  const t = new Uint8Array(await s.decrypt({ name: 'AES-GCM', iv: await H(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12) }, k, m.slice(86)));
  assert.equal(new TextDecoder().decode(t.slice(0, -1)), 'Glück auf'); assert.equal(t.at(-1), 2);
  const v = await s.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const h = await vapid('https://web.push.apple.com/x', { VAPID_PRIVATE: JSON.stringify(await s.exportKey('jwk', v.privateKey)), VAPID_PUBLIC: 'P', VAPID_SUBJECT: 'https://example.org' });
  const [a, b, c] = /t=([^,]+),/.exec(h)[1].split('.');
  assert.ok(await s.verify({ name: 'ECDSA', hash: 'SHA-256' }, v.publicKey, unb64(c), enc.encode(a + '.' + b)));
});
test('Warnmeldungen: akut vor erhöht, Grün warnt nicht', () => {
  const j = 1.8e12, leer = { ereignisse: [], vona: { color: 'GREEN', t: j }, hebung: [], faktor: 1 };
  assert.deepEqual(warnungen('etna', leer, j), []);
  const w = warnungen('stromboli', { ...leer, vona: { color: 'ORANGE', t: j, url: 'x' }, ereignisse: [{ id: 'a', kind: 'beben', t: j - 1000, mag: 3.4 }, { id: 'b', kind: 'beben', t: j - 2000, mag: 3.1 }] }, j);
  assert.deepEqual(w.map(x => x.stufe), [2, 1]); assert.match(w[0].titel, /3,4/); assert.match(w[0].text, /1 weiteres/);
});

test('miniSEED: gemitteltes Lesen gibt praktisch denselben Tremorwert', () => {
  const a = decodeMseed(lade('stre.mseed')), b = decodeMseed(lade('stre.mseed'), 4);
  assert.equal(b.rate, 25); assert.equal(b.samples.length, Math.floor(a.samples.length / 4));
  assert.ok(Math.abs(b.samples[10] - (a.samples[40] + a.samples[41] + a.samples[42] + a.samples[43]) / 4) < 1e-6);
  assert.ok(Math.abs(tremorRms(b, 1e9) / tremorRms(a, 1e9) - 1) < 0.05);
});
test('Push-Einstellungen: alte Auswahl bleibt, Unsinn wird ersetzt', () => {
  const o = optionen(null, ['etna']);
  assert.equal(o.vulkane.etna.an, true); assert.equal(o.vulkane.vesuv.an, false); assert.equal(o.vulkane.vesuv.beben, 2.5); assert.equal(o.ruhe.an, false);
  const p = optionen({ vulkane: { etna: { an: true, beben: -5, tremor: 'x' } }, ruhe: { an: true, von: 99, bis: 6 } });
  assert.deepEqual(p.vulkane.etna, { an: true, beben: 3, tremor: 3 }); assert.deepEqual(p.ruhe, { an: true, von: 22, bis: 6 });
});
test('Push: Schwelle, Nachstufung, Nachtruhe', () => {
  const tags = Date.UTC(2026, 11, 28, 12), nachts = Date.UTC(2026, 11, 28, 1), o = optionen({ vulkane: { flegrei: { beben: 3.5 } }, ruhe: { an: true } });
  const b = (wert, vulkan = 'flegrei') => ({ kind: 'beben', vulkan, wert });
  assert.equal(melden(o, b(3.4), null, tags), false); assert.equal(melden(o, b(3.5), null, tags), true);
  assert.equal(melden(o, b(3.6), 3.5, tags), false); assert.equal(melden(o, b(3.6), 3.2, tags), true);
  assert.equal(melden(o, b(3.9), null, nachts), false); assert.equal(melden(o, b(4), null, nachts), true); assert.equal(melden(o, b(3, 'vesuv'), null, nachts), true);
  assert.equal(melden(o, { kind: 'vona', vulkan: 'etna', farbe: 'RED' }, null, nachts), true); assert.equal(melden(o, { kind: 'vona', vulkan: 'etna', farbe: 'ORANGE' }, null, nachts), false);
  assert.equal(melden(o, { kind: 'ausfall' }, null, tags), true); assert.equal(melden(optionen({ ausfall: false }), { kind: 'ausfall' }, null, tags), false);
  assert.equal(ruhezeit(o, Date.UTC(2026, 11, 28, 21)), true); assert.equal(ruhezeit(o, Date.UTC(2026, 11, 28, 6)), false); // 22 und 7 Uhr Ortszeit
});
test('Datenausfall: veraltet, gestört, frisch, nie gelaufen', () => {
  const j = 1e12, S = 36e5, r = ausfaelle({ 'beben-etna': { t: j - 4 * S, ok: true }, 'beben-vesuv': { t: j, ok: false, gut: j - 5 * S }, 'beben-flegrei': { t: j - 6e4, ok: true }, 'tremor-etna': { t: j, ok: false, gut: null } }, j);
  assert.deepEqual(r.map(x => x.job).sort(), ['beben-etna', 'beben-vesuv']);
  const w = warnungen('etna', { ereignisse: [], hebung: [], faktor: 0, ausfall: r.slice(0, 1) }, j); assert.equal(w[0].stufe, 0); assert.match(w[0].titel, /nicht aktuell/);
});
test('Bebenorte und Gesamthebung', () => {
  const q = Array.from({ length: 24 }, (_, i) => ({ t: i, mag: 1, depth: i < 12 ? 3 : 1.5, lat: 40.827, lon: 14.139 + .05 })), o = bebenOrte('flegrei', q);
  assert.match(o.tiefe.neben, /flacher/); assert.match(o.karte.haupt, /östlich von der Solfatara/); assert.equal(bebenOrte('etna', []).karte.kurz, 'Keine Einschätzung');
  const T = 864e5, g = gesamtAnalyse([{ t: 0, total: 30 }, { t: 90 * T, total: 34.5 }]); assert.match(g.neben, /4,5 cm/); assert.equal(gesamtAnalyse([{ t: 0 }]), null);
});
test('Kölner Liste: Umkreis, Sprengungen, vorgegebene Tiefe', () => {
  const z = (i, s) => `EventArray[${i}]="${s}";      \nEventfile[${i}]="x";\n`;
  const r = Q.leseKoeln(z(0, '26.12.2026 06:47:30.0 50.348  7.460   3.0  0.2 Q  OCHTENDUNG') + z(1, '26.12.2026 00:17:14.6 50.142  7.408  11.1  0.2 Q  MACKEN') + z(2, '19.11.2026 02:03:04.5 50.350  7.450  10.0F-0.1 Q  OCHTENDUNG') + z(3, '19.11.2026 02:03:04.5 50.350  7.450   0.0F 1.2 S  SPRENGUNG') + 'EventArray[4]="01.01.20', 'laach');
  assert.equal(r.length, 2); assert.deepEqual([r[0].t, r[0].depth, r[0].mag], [Date.UTC(2026, 11, 26, 6, 47, 30), 3, 0.2]); assert.deepEqual([r[1].depth, r[1].mag], [null, -0.1]);
});

test('Studiensuche ordnet Titel ein und prüft alle drei Monate', async () => {
  const F = await import('../src/forschung.js');
  assert.equal(F.einordnen('etna', 'Seismic tomography of Mount Etna'), 'messung');
  assert.equal(F.einordnen('vesuv', 'Magma storage depths beneath Vesuvius'), 'kammer');
  assert.equal(F.einordnen('flegrei', 'Deep-Slab Earthquakes Illuminate the Crust Beneath Campi Flegrei'), 'kammer');
  assert.equal(F.einordnen('etna', 'Supplemental Material: Magma reservoir of Etna'), null);
  assert.equal(F.einordnen('vesuv', 'Roman villas near Vesuvius'), null);
  assert.equal(F.einordnen('stromboli', 'Magma reservoir beneath Strombolian volcanoes'), null);
  assert.equal(melden(optionen(null), { kind: 'forschung' }, null, Date.UTC(2026, 11, 28, 11)), true);
  assert.equal(melden(optionen(null), { kind: 'forschung' }, null, Date.UTC(2026, 11, 28, 23)), false);
  assert.equal(new Date(F.inDreiMonaten(Date.UTC(2026, 10, 30))).toISOString().slice(0, 10), '2027-02-28');
  assert.deepEqual(F.leseCrossref({ message: { items: [{ DOI: '10.1/A', title: ['Plumbing system of <i>Etna</i>'], created: { 'date-time': '2026-12-01T00:00:00Z' } }, { DOI: '10.1/b' }] } }, 'etna'), [{ id: '10.1/a', titel: 'Plumbing system of Etna', quelle: 'Vorabveröffentlichung', t: Date.UTC(2026, 11, 1), art: 'kammer' }]);
  const g = globalThis.fetch, db = new (await import('node:sqlite')).DatabaseSync(':memory:');
  const DB = { prepare: q => { const mit = a => ({ first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }), run: async () => db.prepare(q).run(...a) }); return { ...mit([]), bind: (...a) => mit(a) }; }, batch: l => Promise.all(l.map(x => x.run())) };
  db.exec('CREATE TABLE state (k TEXT PRIMARY KEY, v TEXT); CREATE TABLE forschung (id TEXT PRIMARY KEY, vulkan TEXT, art TEXT, titel TEXT, quelle TEXT, t INTEGER, runde INTEGER)');
  let aus = true, rufe = 0; const t0 = Date.UTC(2026, 11, 28);
  globalThis.fetch = async u => { rufe++; if (aus) return new Response('', { status: 503 }); return Response.json(String(u).includes('crossref') ? { message: { items: [{ DOI: '10.1/x', title: ['Magma reservoir of Etna'], created: {} }] } } : { hits: { hits: [] } }); };
  try {
    await assert.rejects(F.forschung({ DB }, t0, 0)); aus = false; // Ausfall: derselbe Vulkan kommt beim nächsten Aufruf erneut dran
    await F.forschung({ DB }, t0 + 1, 0);
    const s = await F.stand({ DB }); assert.equal(s.funde.length, 1); assert.equal(s.funde[0].vulkan, 'etna'); assert.equal(new Date(s.naechste).toISOString().slice(0, 10), '2027-03-28');
    const n = rufe; await F.forschung({ DB }, t0 + 30 * 864e5); assert.equal(rufe, n);
    await F.forschung({ DB }, s.naechste, 0);
    assert.equal((await F.stand({ DB })).funde.length, 0); // Bekanntes wird nicht erneut gemeldet
  } finally { globalThis.fetch = g; }
});

test('Nur die Tablet-Seite ist einbettbar und meldet sich ohne Cookie an', async () => {
  const { readFileSync } = await import('node:fs'), Z = await import('../src/zugang.js');
  const kopf = { 'content-security-policy': /Content-Security-Policy: (.*)/.exec(readFileSync(new URL('../public/_headers', import.meta.url), 'utf8'))[1] };
  const quelltext = readFileSync(new URL('../src/worker.js', import.meta.url), 'utf8'), kopfTablet = new Function('return ' + /kopfTablet = (.*);\n/.exec(quelltext)[1])();
  assert.match(kopf['content-security-policy'], /frame-ancestors 'none'/);
  assert.match(kopfTablet(kopf)['content-security-policy'], /img-src 'self' blob: .*frame-ancestors http: https:;/);
  const env = { ACCESS_CODE: 'geheim', DB: { prepare: () => ({ bind: () => ({ first: async () => null }) }) } };
  const an = b => Z.login(new Request('https://x/api/login', { method: 'POST', body: JSON.stringify(b) }), env);
  const handy = await an({ code: 'geheim', tafel: false }); assert.match(handy.headers.get('set-cookie'), /HttpOnly; SameSite=Strict; Secure/); assert.deepEqual(await handy.json(), { ok: true });
  const tablet = await an({ code: 'geheim', tafel: true }); assert.equal(tablet.headers.get('set-cookie'), null);
  const { zugang } = await tablet.json(), mit = a => Z.pruefeZugang(new Request('https://x/api/stand', { headers: a }), env);
  assert.equal(await mit({ authorization: 'Bearer ' + zugang }), null);
  assert.equal((await mit({ authorization: 'Bearer ' + zugang.replace(/^./, c => (c === '0' ? '1' : '0')) })).status, 401);
  assert.equal((await mit({})).status, 401);
});
