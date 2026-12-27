import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeMseed, tremorRms } from '../src/mseed.js';
import { parseUplift } from '../src/pdf.js';
import * as Q from '../src/quellen.js';
import { schwaerme, auffaellig, waehleBilder } from '../src/regeln.js';
import { bebenAnalyse, warnungen } from '../src/analyse.js';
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
  assert.deepEqual([...s].sort(), ['aufnahmen', 'beben-etna', 'beben-flegrei', 'beben-stromboli', 'beben-vesuv', 'hebung', 'kamera-etna', 'kamera-stromboli', 'tremor-etna', 'tremor-stromboli', 'vona', 'waerme-N20', 'waerme-N21']);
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
